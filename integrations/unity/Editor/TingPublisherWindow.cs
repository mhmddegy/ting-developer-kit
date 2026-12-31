using System;
using System.Collections.Generic;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using UnityEditor;
using static Ting.Publisher.Editor.TingLanguage;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace Ting.Publisher.Editor
{
    /// <summary>
    /// Unity Editor window (Tools -> Ting.gg -> Publisher) supporting manual 1-click Build & Upload,
    /// Upload Existing Folder, EditorPrefs-backed token management, progress tracking, and logs.
    /// </summary>
    public sealed class TingPublisherWindow : EditorWindow
    {
        private TingPublisherSettings _settings;
        private string _tokenInput = string.Empty;
        private static readonly string[] Platforms = { "windows-x64", "linux-x64" };

        private bool _isUploading = false;
        private float _progressFraction = 0f;
        private string _progressStage = "";
        private string _progressDetail = "";
        private CancellationTokenSource _cts;

        private readonly List<string> _logs = new List<string>();
        private Vector2 _scrollPos;
        private Vector2 _logScrollPos;

        [MenuItem("Tools/Ting.gg/Publisher", false, 100)]
        public static void OpenWindow()
        {
            var win = GetWindow<TingPublisherWindow>("Ting.gg Publisher");
            win.minSize = new Vector2(550f, 560f);
            win.Show();
        }

        public static void StartExternalUpload(string buildDirectory, string executableRelativePath, string releaseName)
        {
            var win = GetWindow<TingPublisherWindow>("Ting.gg Publisher");
            win.Show();
            win.BeginUploadExistingFolder(buildDirectory, executableRelativePath, releaseName, true);
        }

        private void OnEnable()
        {
            _settings = TingPublisherSettings.LoadOrCreate();
            _settings.apiOrigin = TingPublisherSettings.DefaultApiOrigin;
            _tokenInput = _settings.GetToken();
        }

        private void OnDisable()
        {
            if (_cts != null)
            {
                _cts.Cancel();
                _cts.Dispose();
                _cts = null;
            }
        }

        private void OnGUI()
        {
            if (_settings == null)
            {
                _settings = TingPublisherSettings.LoadOrCreate();
            }

            _scrollPos = EditorGUILayout.BeginScrollView(_scrollPos);

            GUI.enabled = !_isUploading;
            EditorGUILayout.LabelField("Ting.gg Publisher", EditorStyles.boldLabel);
            LanguagePicker();
            EditorGUI.BeginChangeCheck();
            _settings.apiOrigin = TingPublisherSettings.DefaultApiOrigin;
            _settings.gameId = EditorGUILayout.TextField(T("Game"), _settings.gameId);
            _settings.channel = (TingChannel)EditorGUILayout.EnumPopup(T("Channel"), _settings.channel);
            int selection = EditorGUILayout.Popup(T("Platform"), Array.IndexOf(Platforms, _settings.platform), Platforms);
            if (selection >= 0) _settings.platform = Platforms[selection];
            EditorGUILayout.HelpBox(T("MacSoon"), MessageType.Info);
            if (EditorGUI.EndChangeCheck())
            {
                _tokenInput = _settings.GetToken();
                EditorUtility.SetDirty(_settings);
            }
            EditorGUILayout.HelpBox(T("Private"), MessageType.Info);
            string nextToken = EditorGUILayout.PasswordField(T("Token"), _tokenInput);
            if (nextToken != _tokenInput)
            {
                _tokenInput = nextToken;
                _settings.SetToken(nextToken);
            }
            EditorGUI.BeginChangeCheck();
            _settings.releaseNameTemplate = EditorGUILayout.TextField(T("Release Name Template"), _settings.releaseNameTemplate);
            EditorGUILayout.BeginHorizontal();
            _settings.versionMajor = EditorGUILayout.IntField(T("Version (M.m.p)"), _settings.versionMajor);
            _settings.versionMinor = EditorGUILayout.IntField(_settings.versionMinor, GUILayout.Width(60));
            _settings.versionPatch = EditorGUILayout.IntField(_settings.versionPatch, GUILayout.Width(60));
            EditorGUILayout.EndHorizontal();
            EditorGUILayout.LabelField(T("Preview Release Name"), _settings.FormatReleaseName());

            EditorGUILayout.LabelField(T("Release Notes (0-2000 chars)"));
            EditorGUILayout.LabelField(T("Metadata"));
            _settings.releaseNotes = EditorGUILayout.TextArea(_settings.releaseNotes ?? string.Empty, GUILayout.MinHeight(64));

            EditorGUILayout.Space(8);
            EditorGUILayout.LabelField(T("Build & Automation"), EditorStyles.boldLabel);
            EditorGUILayout.BeginHorizontal();
            _settings.lastBuildDirectory = EditorGUILayout.TextField(T("Build Folder"), _settings.lastBuildDirectory);
            if (GUILayout.Button(T("Browse"), GUILayout.MinWidth(70)))
            {
                string picked = EditorUtility.OpenFolderPanel(T("Build Folder"), _settings.lastBuildDirectory, string.Empty);
                if (!string.IsNullOrEmpty(picked))
                {
                    _settings.lastBuildDirectory = picked;
                }
            }
            EditorGUILayout.EndHorizontal();

            _settings.executableRelativePath = EditorGUILayout.TextField(T("Executable (Relative)"), _settings.executableRelativePath);
            _settings.workingDirectory = EditorGUILayout.TextField(T("Working Directory"), _settings.workingDirectory);
            _settings.autoUploadOnBuild = EditorGUILayout.Toggle(T("Auto-Upload on Build"), _settings.autoUploadOnBuild);
            _settings.autoIncrementPatch = EditorGUILayout.Toggle(T("Auto-Increment Patch"), _settings.autoIncrementPatch);
            _settings.excludeUnityDebugFolders = EditorGUILayout.Toggle(T("Skip Unity Debug Folders"), _settings.excludeUnityDebugFolders);

            if (EditorGUI.EndChangeCheck())
            {
                if (!_settings.autoUploadOnBuild) _settings.Approved = false;
                _settings.ClearPending();
                EditorUtility.SetDirty(_settings);
            }

            if (_settings.autoUploadOnBuild)
            {
                EditorGUILayout.HelpBox(T("Automatic"), MessageType.Info);
                if (_settings.channel == TingChannel.Stable) EditorGUILayout.HelpBox(T("Live"), MessageType.Warning);
                bool approved = EditorGUILayout.ToggleLeft(T("Approve") + " · " + _settings.ChannelString, _settings.Approved);
                if (approved != _settings.Approved) _settings.Approved = approved;
            }
            EditorGUILayout.Space(10);
            GUI.enabled = !_isUploading;
            EditorGUILayout.BeginHorizontal();
            if (GUILayout.Button(T("Build & Upload (1-Click)"), GUILayout.Height(32)))
            {
                RunOneClickBuildAndUpload();
            }
            if (GUILayout.Button(T("Upload Existing Folder"), GUILayout.Height(32)))
            {
                BeginUploadExistingFolder(_settings.lastBuildDirectory, _settings.executableRelativePath, _settings.PendingName());
            }
            EditorGUILayout.EndHorizontal();
            GUI.enabled = true;

            if (_isUploading)
            {
                EditorGUILayout.Space(4);
                if (GUILayout.Button(T("Cancel Upload"), GUILayout.Height(24)))
                {
                    if (_cts != null)
                    {
                        _cts.Cancel();
                    }
                }
            }

            EditorGUILayout.Space(8);
            Rect progressRect = EditorGUILayout.GetControlRect(false, 20);
            EditorGUI.ProgressBar(progressRect, Mathf.Clamp01(_progressFraction), string.Format("{0} ({1:P0})", _progressStage, _progressFraction));
            EditorGUILayout.LabelField(T("Status"), _progressDetail);

            EditorGUILayout.Space(8);
            EditorGUILayout.BeginHorizontal();
            EditorGUILayout.LabelField(T("Publish Log"), EditorStyles.boldLabel);
            if (GUILayout.Button(T("Clear"), GUILayout.MinWidth(60)))
            {
                _logs.Clear();
            }
            EditorGUILayout.EndHorizontal();

            _logScrollPos = EditorGUILayout.BeginScrollView(_logScrollPos, EditorStyles.helpBox, GUILayout.MinHeight(140));
            for (int i = 0; i < _logs.Count; i++)
            {
                EditorGUILayout.LabelField(_logs[i], EditorStyles.wordWrappedMiniLabel);
            }
            EditorGUILayout.EndScrollView();

            EditorGUILayout.EndScrollView();
            EditorGUIUtility.labelWidth = 0;
        }

        private void RunOneClickBuildAndUpload()
        {
            string targetDir = _settings.lastBuildDirectory;
            if (string.IsNullOrWhiteSpace(targetDir))
            {
                targetDir = EditorUtility.OpenFolderPanel(T("Build Folder"), string.Empty, string.Empty);
                if (string.IsNullOrEmpty(targetDir))
                {
                    return;
                }
                _settings.lastBuildDirectory = targetDir;
                EditorUtility.SetDirty(_settings);
                AssetDatabase.SaveAssets();
            }

            if (!Directory.Exists(targetDir))
            {
                Directory.CreateDirectory(targetDir);
            }

            BuildTarget activeTarget = EditorUserBuildSettings.activeBuildTarget;
            if (!TingPostBuildHook.Matches(activeTarget, _settings.platform) ||
                Directory.GetFileSystemEntries(targetDir).Length != 0 ||
                (_settings.autoUploadOnBuild && !_settings.Approved))
            {
                AppendLog(T("Check"));
                return;
            }
            string productName = SanitizeFileName(Application.productName);
            string ext = activeTarget == BuildTarget.StandaloneOSX ? ".app" : (activeTarget == BuildTarget.StandaloneLinux64 ? ".x86_64" : ".exe");
            string outputPath = Path.Combine(targetDir, productName + ext);

            List<string> scenes = new List<string>();
            foreach (EditorBuildSettingsScene scene in EditorBuildSettings.scenes)
            {
                if (scene.enabled)
                {
                    scenes.Add(scene.path);
                }
            }
            if (scenes.Count == 0)
            {
                AppendLog(T("Scenes"));
                EditorUtility.DisplayDialog("Ting.gg Publisher", T("Scenes"), "OK");
                return;
            }

            var options = new BuildPlayerOptions
            {
                scenes = scenes.ToArray(),
                locationPathName = outputPath,
                target = activeTarget,
                options = BuildOptions.None
            };

            AppendLog(T("Build & Upload (1-Click)"));
            if (_settings.autoUploadOnBuild)
            {
                TingPostBuildHook.BuildAndPublish(options);
                return;
            }
            BuildReport report = BuildPipeline.BuildPlayer(options);
            if (report.summary.result != BuildResult.Succeeded)
            {
                AppendLog(T("Error"));
                return;
            }

            string buildFolder;
            string detectedExe;
            TingPostBuildHook.ResolveBuildPaths(report.summary.outputPath, activeTarget, out buildFolder, out detectedExe);
            if (string.IsNullOrEmpty(detectedExe)) { AppendLog(T("Check")); return; }
            _settings.executableRelativePath = detectedExe;
            BeginUploadExistingFolder(buildFolder, detectedExe, _settings.PendingName());
        }

        private async void BeginUploadExistingFolder(string buildDirectory, string executableRelativePath, string releaseName, bool automatic = false)
        {
            if ((_settings.platform ?? "").StartsWith("macos-", StringComparison.Ordinal)) { AppendLog(T("MacSoon")); return; }
            if (_isUploading)
            {
                AppendLog(T("Uploading"));
                return;
            }

            if (!automatic && !EditorUtility.DisplayDialog("Ting.gg Publisher",
                (_settings.channel == TingChannel.Stable ? T("Live") + "\n" : "") + T("Confirm") +
                "\n" + _settings.gameId + " · " + _settings.ChannelString + " · " + _settings.platform +
                "\n" + buildDirectory + "\n" + executableRelativePath + "\n" + releaseName, T("Publishing"), T("Cancel Upload"))) return;
            _isUploading = true;
            _progressFraction = 0f;
            _progressStage = T("Starting");
            _progressDetail = T("Starting");
            _cts = new CancellationTokenSource(TimeSpan.FromHours(24));
            Repaint();

            try
            {
                string token = _settings.GetToken();
                var client = new TingApiClient(_settings.apiOrigin, token);
                string game = _settings.gameId, channel = _settings.ChannelString, platform = _settings.platform;
                string working = _settings.workingDirectory, notes = _settings.releaseNotes;
                bool exclude = _settings.excludeUnityDebugFolders;
                var ct = _cts.Token;
                IProgress<TingPublishProgress> progress = new Progress<TingPublishProgress>(p =>
                {
                    if (!_isUploading || ct.IsCancellationRequested) return;
                    string stage = T(p.Stage.StartsWith("Uploading ") ? "Uploading" : p.Stage);
                    if (stage != _progressStage) AppendLog(stage);
                    _progressStage = stage;
                    _progressDetail = stage;
                    _progressFraction = p.Fraction;
                    Repaint();
                });
                IProgress<string> recovery = new Progress<string>(line =>
                {
                    if (line.StartsWith("draft ", StringComparison.Ordinal)) AppendLog(T("Draft") + line.Substring(5));
                });
                var result = await Task.Run(() => client.PublishBuildAsync(game, channel, buildDirectory,
                    executableRelativePath, working, releaseName, notes, exclude, progress.Report, recovery.Report, ct, platform));
                _settings.Published();
                _progressStage = T("Published");
                _progressDetail = result.ReleaseId;
                _progressFraction = 1.0f;
                AppendLog(_progressStage + " " + result.ReleaseId);
            }
            catch (Exception ex)
            {
                _progressStage = T("Error");
                _progressDetail = TingLanguage.Error(ex);
                AppendLog(_progressDetail);
            }
            finally
            {
                _isUploading = false;
                if (_cts != null)
                {
                    _cts.Dispose();
                    _cts = null;
                }
                Repaint();
            }
        }

        private void AppendLog(string message)
        {
            string entry = string.Format("[{0:HH:mm:ss}] {1}", DateTime.Now, message);
            _logs.Add(entry);
            if (_logs.Count > 250)
            {
                _logs.RemoveAt(0);
            }
        }

        private static string SanitizeFileName(string name)
        {
            if (string.IsNullOrWhiteSpace(name))
            {
                return "Game";
            }
            foreach (char invalid in Path.GetInvalidFileNameChars())
            {
                name = name.Replace(invalid, '_');
            }
            return name.Trim();
        }
    }
}

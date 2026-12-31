using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using UnityEditor;
using UnityEditor.Build;
using UnityEditor.Build.Reporting;
using UnityEngine;

namespace Ting.Publisher.Editor
{
    /// <summary>
    /// Automatically detects completed Unity Player builds, extracts the build directory
    /// and executable relative path from BuildReport.summary.outputPath, and triggers
    /// automatic Publisher v1 sync when autoUploadOnBuild is enabled.
    /// </summary>
    public sealed class TingPostBuildHook : IPreprocessBuildWithReport, IPostprocessBuildWithReport
    {
        public int callbackOrder
        {
            get { return 1000; }
        }

        private static bool _managedBuild;
        private static string _approvedOutput, _approvedSettings;

        // BuildReport.result can still be Unknown inside the postprocessor.
        // Batch jobs use this entry point so -quit waits for a terminal result.
        public static BuildReport BuildAndPublish(BuildPlayerOptions options)
        {
            var settings = TingPublisherSettings.LoadOrCreate();
            if (_managedBuild || !settings.autoUploadOnBuild || !Matches(options.target, settings.platform))
                throw new BuildFailedException(TingLanguage.T("Check"));
            _managedBuild = true;
            try
            {
                var report = BuildPipeline.BuildPlayer(options);
                PublishCompletedBuild(report, _approvedOutput, _approvedSettings);
                return report;
            }
            finally
            {
                _managedBuild = false;
                _approvedOutput = _approvedSettings = null;
            }
        }

        public void OnPreprocessBuild(BuildReport report)
        {
            _approvedOutput = _approvedSettings = null;
            if (report == null || !IsDesktopStandaloneTarget(report.summary.platform)) return;
            var settings = TingPublisherSettings.FindExisting();
            if (settings == null || !settings.autoUploadOnBuild) return;
            string output = Path.GetFullPath(report.summary.outputPath);
            string folder = Path.GetDirectoryName(output);
            if (Application.isBatchMode && !_managedBuild)
                throw new BuildFailedException(TingLanguage.T("Batch") + " TingPostBuildHook.BuildAndPublish");
            if ((report.summary.options & BuildOptions.Development) != 0 ||
                !settings.Approved || !settings.excludeUnityDebugFolders ||
                Path.GetFullPath(settings.lastBuildDirectory).TrimEnd('/', '\\') != folder ||
                !Matches(report.summary.platform, settings.platform) ||
                string.IsNullOrWhiteSpace(settings.GetToken()) ||
                (Directory.Exists(folder) && Directory.GetFileSystemEntries(folder).Length != 0))
            {
                if (_managedBuild) throw new BuildFailedException(TingLanguage.T("Automatic"));
                Debug.LogWarning(TingLanguage.T("Automatic"));
                return;
            }
            _approvedOutput = output;
            _approvedSettings = JsonUtility.ToJson(settings);
        }

        public void OnPostprocessBuild(BuildReport report)
        {
            if (_managedBuild || report == null || _approvedOutput == null) return;
            string output = _approvedOutput, snapshot = _approvedSettings;
            _approvedOutput = _approvedSettings = null;
            EditorApplication.delayCall += () => PublishCompletedBuild(report, output, snapshot);
        }

        private static void PublishCompletedBuild(BuildReport report, string output, string snapshot)
        {
            var settings = TingPublisherSettings.FindExisting();
            if (report == null || report.summary.result != BuildResult.Succeeded || output == null ||
                output != Path.GetFullPath(report.summary.outputPath) || !File.Exists(output) ||
                settings == null || !settings.Approved || JsonUtility.ToJson(settings) != snapshot ||
                string.IsNullOrWhiteSpace(settings.GetToken()))
            {
                if (Application.isBatchMode) throw new BuildFailedException(TingLanguage.T("Check"));
                Debug.LogWarning(TingLanguage.T("Check"));
                return;
            }
            string folder = Path.GetDirectoryName(output);
            string exe = Path.GetFileName(output);
            string name = settings.PendingName();
            if (Application.isBatchMode)
                UploadBuildBlocking(settings, settings.GetToken(), folder, exe, name);
            else
                TingPublisherWindow.StartExternalUpload(folder, exe, name);
        }

        public static void ResolveBuildPaths(string outputPath, BuildTarget target, out string buildFolder, out string executableRelativePath)
        {
            buildFolder = string.Empty;
            executableRelativePath = string.Empty;

            if (string.IsNullOrWhiteSpace(outputPath))
            {
                return;
            }

            string fullOutput = Path.GetFullPath(outputPath);

            if (target == BuildTarget.StandaloneOSX || fullOutput.EndsWith(".app", StringComparison.OrdinalIgnoreCase))
            {
                buildFolder = Path.GetDirectoryName(fullOutput) ?? string.Empty;
                string appName = Path.GetFileName(fullOutput);
                string macOsDir = Path.Combine(fullOutput, "Contents", "MacOS");
                if (Directory.Exists(macOsDir))
                {
                    string[] binaries = Directory.GetFiles(macOsDir);
                    if (binaries.Length == 1)
                    {
                        executableRelativePath = appName + "/Contents/MacOS/" + Path.GetFileName(binaries[0]);
                    }
                }
                return;
            }

            if (File.Exists(fullOutput))
            {
                buildFolder = Path.GetDirectoryName(fullOutput) ?? string.Empty;
                executableRelativePath = Path.GetFileName(fullOutput);
                return;
            }

            if (Directory.Exists(fullOutput))
            {
                buildFolder = fullOutput;
            }
            else
            {
                buildFolder = Path.GetDirectoryName(fullOutput) ?? string.Empty;
                executableRelativePath = Path.GetFileName(fullOutput);
            }
        }

        private static bool IsDesktopStandaloneTarget(BuildTarget target)
        {
            return target == BuildTarget.StandaloneWindows64
                || target == BuildTarget.StandaloneLinux64;
        }

        public static bool Matches(BuildTarget target, string platform)
        {
            return (target == BuildTarget.StandaloneWindows64 && platform == "windows-x64") ||
                   (target == BuildTarget.StandaloneLinux64 && platform == "linux-x64");
        }

        private static void UploadBuildBlocking(TingPublisherSettings settings, string token,
            string buildFolder, string executable, string name)
        {
            // Snapshot Unity-owned state on the editor thread. The networking task
            // never depends on editor frames or an editor synchronization context.
            string game = settings.gameId, channel = settings.ChannelString, platform = settings.platform;
            string working = settings.workingDirectory, notes = settings.releaseNotes;
            bool exclude = settings.excludeUnityDebugFolders;
            try
            {
                var client = new TingApiClient(settings.apiOrigin, token);
                using (var timeout = new CancellationTokenSource(TimeSpan.FromHours(24)))
                {
                    var result = Task.Run(() => client.PublishBuildAsync(game, channel, buildFolder, executable,
                        working, name, notes, exclude, null, null, timeout.Token, platform)).GetAwaiter().GetResult();
                    Debug.Log(TingLanguage.T("Published") + " " + result.ReleaseId);
                }
                settings.Published();
            }
            catch (Exception ex)
            {
                throw new BuildFailedException(TingLanguage.Error(ex));
            }
        }
    }
}

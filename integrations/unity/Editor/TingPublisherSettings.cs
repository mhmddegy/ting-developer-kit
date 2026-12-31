using System;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using UnityEditor;
using UnityEngine;

namespace Ting.Publisher.Editor
{
    public enum TingChannel
    {
        Test = 0,
        Stable = 1
    }

    /// <summary>
    /// Non-secret project configuration for the Ting.gg Publisher UPM package.
    /// Scoped publisher tokens (ting_pub_...) are NEVER stored in this ScriptableObject;
    /// they live strictly in user-local EditorPrefs outside version control.
    /// </summary>
    public sealed class TingPublisherSettings : ScriptableObject
    {
        public const string DefaultAssetPath = "Assets/Editor/TingPublisherSettings.asset";
        public const string DefaultApiOrigin = "https://ting.gg";

        [HideInInspector]
        public string apiOrigin = DefaultApiOrigin;

        public string platform = "windows-x64";

        public string gameId = string.Empty;

        public TingChannel channel = TingChannel.Test;

        public string executableRelativePath = string.Empty;

        public string workingDirectory = ".";

        public string lastBuildDirectory = string.Empty;

        public string releaseNameTemplate = "v{version}";

        [TextArea(3, 8)]
        public string releaseNotes = string.Empty;

        [Min(0)]
        public int versionMajor = 0;

        [Min(0)]
        public int versionMinor = 1;

        [Min(0)]
        public int versionPatch = 0;

        public bool autoUploadOnBuild = false;

        public bool autoIncrementPatch = true;

        public bool excludeUnityDebugFolders = true;

        public string ChannelString
        {
            get { return channel == TingChannel.Stable ? "stable" : "test"; }
        }

        public string SemanticVersion
        {
            get { return string.Format("{0}.{1}.{2}", Math.Max(0, versionMajor), Math.Max(0, versionMinor), Math.Max(0, versionPatch)); }
        }

        public string FormatReleaseName()
        {
            string template = string.IsNullOrWhiteSpace(releaseNameTemplate) ? "v{version}" : releaseNameTemplate.Trim();
            string formatted = template
                .Replace("{version}", SemanticVersion)
                .Replace("{channel}", ChannelString)
                .Replace("{date}", DateTime.UtcNow.ToString("yyyy-MM-dd"));
            return formatted;
        }

        public string BumpPatchVersion()
        {
            versionPatch = Math.Max(0, versionPatch) + 1;
            EditorUtility.SetDirty(this);
            AssetDatabase.SaveAssets();
            return SemanticVersion;
        }

        private string GetTokenPrefKey()
        {
            // Scope EditorPrefs key per Unity project path hash so multiple projects don't collide,
            // while remaining strictly outside Assets/ and ProjectSettings/ (never committed to VCS).
            string projectRoot = Path.GetFullPath(Path.Combine(Application.dataPath, "..")) + "\n" + apiOrigin + "\n" + (gameId ?? "").Trim().ToLowerInvariant() + "\n" + ChannelString + "\n" + platform;
            using (var sha = SHA256.Create())
            {
                byte[] hash = sha.ComputeHash(Encoding.UTF8.GetBytes(projectRoot));
                var sb = new StringBuilder(16);
                for (int i = 0; i < 8; i++)
                {
                    sb.Append(hash[i].ToString("x2"));
                }
                return "gg.ting.publisher.token." + sb.ToString();
            }
        }

        /// <summary>
        /// Reads the scoped publisher token from user-local EditorPrefs (outside VCS).
        /// </summary>
        public string GetToken()
        {
            return EditorPrefs.GetString(GetTokenPrefKey(), string.Empty);
        }

        /// <summary>
        /// Persists the scoped publisher token strictly in user-local EditorPrefs (outside VCS).
        /// </summary>
        public void SetToken(string token)
        {
            Approved = false;
            string key = GetTokenPrefKey();
            if (string.IsNullOrWhiteSpace(token))
            {
                EditorPrefs.DeleteKey(key);
                return;
            }
            EditorPrefs.SetString(key, token.Trim());
        }

        public bool Approved
        {
            get => EditorPrefs.GetString(GetTokenPrefKey() + ".folder", "") == lastBuildDirectory && !string.IsNullOrWhiteSpace(lastBuildDirectory);
            set => EditorPrefs.SetString(GetTokenPrefKey() + ".folder", value ? lastBuildDirectory : "");
        }

        public string PendingName()
        {
            string key = GetTokenPrefKey() + ".pending";
            string name = EditorPrefs.GetString(key, "");
            if (name.Length == 0)
            {
                name = FormatReleaseName();
                EditorPrefs.SetString(key, name);
            }
            return name;
        }

        public void ClearPending() => EditorPrefs.DeleteKey(GetTokenPrefKey() + ".pending");

        public void Published()
        {
            ClearPending();
            if (autoIncrementPatch) BumpPatchVersion();
        }

        internal static TingPublisherSettings FindExisting()
        {
            string[] guids = AssetDatabase.FindAssets("t:TingPublisherSettings");
            if (guids != null && guids.Length > 0)
            {
                string existingPath = AssetDatabase.GUIDToAssetPath(guids[0]);
                var existing = AssetDatabase.LoadAssetAtPath<TingPublisherSettings>(existingPath);
                return existing;
            }
            return null;
        }

        public static TingPublisherSettings LoadOrCreate()
        {
            var existing = FindExisting();
            if (existing != null) return existing;
            string folder = Path.GetDirectoryName(DefaultAssetPath);
            if (!string.IsNullOrEmpty(folder) && !Directory.Exists(folder))
            {
                Directory.CreateDirectory(folder);
            }

            var created = CreateInstance<TingPublisherSettings>();
            AssetDatabase.CreateAsset(created, DefaultAssetPath);
            AssetDatabase.SaveAssets();
            return created;
        }
    }
}

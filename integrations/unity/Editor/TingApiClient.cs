using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;


namespace Ting.Publisher.Editor
{
    public sealed class TingBuildFileEntry
    {
        public string Path;
        public long Size;
        public string Sha256;
    }

    public sealed class TingBuildInventory
    {
        public string Executable;
        public string WorkingDirectory;
        public long TotalBytes;
        public List<TingBuildFileEntry> Files = new List<TingBuildFileEntry>();
    }

    public sealed class TingPublishProgress
    {
        public string Stage;
        public string Detail;
        public float Fraction;
    }

    public sealed class TingPublishResult
    {
        public string DraftId;
        public string ReleaseId;
        public int TotalFiles;
        public int UploadedFiles;
        public int ReusedFiles;
        public long TotalBytes;
    }

    /// <summary>
    /// Async C# client for the Ting.gg Publisher v1 REST API using HttpClient and SHA256.
    /// Enforces HTTPS by default, keeps bearer tokens off signed storage URLs, and supports delta reuse,
    /// chunked multipart staging, deterministic UUIDv4 requestIds, progress reporting, and cancellation.
    /// </summary>
    public sealed class TingApiClient
    {
        public const int ChunkSizeBytes = 8 * 1024 * 1024;
        private const int PollIntervalMs = 2000;
        private const int MaxPollAttempts = 1800;

        private readonly Uri _origin;
        private readonly string _token;
        private readonly bool _allowLoopback;

        public TingApiClient(string apiOrigin, string publisherToken, bool allowLoopbackForTesting = false)
        {
            _allowLoopback = allowLoopbackForTesting;
            _origin = ValidateOrigin(apiOrigin, allowLoopbackForTesting);
            _token = ValidateToken(publisherToken);
        }

        public static Uri ValidateOrigin(string rawOrigin, bool allowLoopbackForTesting)
        {
            if (string.IsNullOrWhiteSpace(rawOrigin))
            {
                throw new ArgumentException("API origin must not be empty.");
            }

            Uri uri;
            if (!Uri.TryCreate(rawOrigin.Trim(), UriKind.Absolute, out uri))
            {
                throw new ArgumentException("API origin is not a valid URL.");
            }

            if (!string.IsNullOrEmpty(uri.UserInfo) || !string.IsNullOrEmpty(uri.Query) || !string.IsNullOrEmpty(uri.Fragment))
            {
                throw new ArgumentException("API origin must not include credentials, query strings, or fragments.");
            }

            if (!string.IsNullOrEmpty(uri.AbsolutePath) && uri.AbsolutePath != "/")
            {
                throw new ArgumentException("API origin must be a base origin without a path.");
            }

            if (string.Equals(uri.Scheme, "https", StringComparison.OrdinalIgnoreCase))
            {
                if (uri.GetLeftPart(UriPartial.Authority) != "https://ting.gg") throw new ArgumentException("Origin");
                return new Uri(uri.GetLeftPart(UriPartial.Authority), UriKind.Absolute);
            }

            if (allowLoopbackForTesting && string.Equals(uri.Scheme, "http", StringComparison.OrdinalIgnoreCase))
            {
                if (IsLoopbackHost(uri.Host))
                {
                    return new Uri(uri.GetLeftPart(UriPartial.Authority), UriKind.Absolute);
                }
                throw new InvalidOperationException("Loopback testing mode only permits http:// on localhost or 127.0.0.1.");
            }

            throw new InvalidOperationException("Ting.gg Publisher v1 requires HTTPS. Refusing non-HTTPS API origin.");
        }

        private static bool IsLoopbackHost(string host)
        {
            if (string.Equals(host, "localhost", StringComparison.OrdinalIgnoreCase))
            {
                return true;
            }
            IPAddress ip;
            return IPAddress.TryParse(host, out ip) && IPAddress.IsLoopback(ip);
        }

        private static string ValidateToken(string token)
        {
            if (string.IsNullOrWhiteSpace(token))
            {
                throw new ArgumentException("Publisher token is required. Configure it in Tools -> Ting.gg -> Publisher.");
            }
            string trimmed = token.Trim();
            if (trimmed.Length != 52 || !trimmed.StartsWith("ting_pub_", StringComparison.Ordinal))
            {
                throw new ArgumentException("Publisher token must start with 'ting_pub_'.");
            }
            for (int i = 0; i < trimmed.Length; i++)
            {
                if (trimmed[i] > 127 || !(char.IsLetterOrDigit(trimmed[i]) || trimmed[i] == '_' || trimmed[i] == '-'))
                {
                    throw new ArgumentException("Publisher token contains invalid characters.");
                }
            }
            return trimmed;
        }

        private void ValidateSignedStorageUrl(string rawUrl)
        {
            Uri uri;
            if (!Uri.TryCreate(rawUrl, UriKind.Absolute, out uri))
            {
                throw new InvalidOperationException("Server returned an invalid storage upload URL.");
            }
            if (!string.IsNullOrEmpty(uri.UserInfo) || !string.IsNullOrEmpty(uri.Fragment)) throw new FormatException();
            if (_origin.Scheme == "http" && !IsLoopbackHost(uri.Host)) throw new FormatException();
            if (string.Equals(uri.Scheme, "https", StringComparison.OrdinalIgnoreCase))
            {
                return;
            }
            if (_allowLoopback && string.Equals(uri.Scheme, "http", StringComparison.OrdinalIgnoreCase) && IsLoopbackHost(uri.Host))
            {
                return;
            }
            throw new InvalidOperationException("Refusing non-HTTPS storage part upload URL.");
        }

        public static string DeriveDeterministicUuidV4(string seed)
        {
            using (var sha = SHA256.Create())
            {
                byte[] digest = sha.ComputeHash(Encoding.UTF8.GetBytes(seed));
                byte[] bytes = new byte[16];
                Array.Copy(digest, 0, bytes, 0, 16);
                bytes[6] = (byte)((bytes[6] & 0x0F) | 0x40);
                bytes[8] = (byte)((bytes[8] & 0x3F) | 0x80);
                var sb = new StringBuilder(36);
                for (int i = 0; i < 16; i++)
                {
                    if (i == 4 || i == 6 || i == 8 || i == 10)
                    {
                        sb.Append('-');
                    }
                    sb.Append(bytes[i].ToString("x2", CultureInfo.InvariantCulture));
                }
                return sb.ToString();
            }
        }

        public static async Task<TingBuildInventory> ScanBuildFolderAsync(
            string rootDirectory,
            string executableRelativePath,
            string workingDirectory,
            bool excludeUnityDebugFolders,
            Action<TingPublishProgress> onProgress,
            CancellationToken cancellationToken)
        {
            if (string.IsNullOrWhiteSpace(rootDirectory) || !Directory.Exists(rootDirectory))
            {
                throw new DirectoryNotFoundException("Build directory does not exist: " + rootDirectory);
            }

            string fullRoot = Path.GetFullPath(rootDirectory);

            return await Task.Run(() =>
            {
                var filePaths = new List<string>();
                for (var dir = new DirectoryInfo(fullRoot); dir != null; dir = dir.Parent)
                {
                    CheckPrivateName(dir.Name);
                    if ((dir.Attributes & FileAttributes.ReparsePoint) != 0) throw new InvalidDataException();
                }
                if (Path.GetPathRoot(fullRoot) == fullRoot) throw new InvalidDataException();
                var names = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                CollectFilesRecursive(fullRoot, fullRoot, excludeUnityDebugFolders, filePaths, cancellationToken, names);
                // Default delivery URL with two UUIDs. The row already includes the quotes.
                const int DeliveryUrlBytes = 113;
                long bytes = 0, budget = 512;
                foreach (string path in filePaths)
                {
                    long size = new FileInfo(path).Length;
                    if (size > 150000000000L - bytes) throw new InvalidDataException();
                    bytes += size;
                    budget += "{\"path\":\"\",\"size\":,\"sha256\":\"\",\"url\":\"\"}".Length +
                        GetNormalizedRelativePath(fullRoot,path).Length + size.ToString(CultureInfo.InvariantCulture).Length + 64 + DeliveryUrlBytes + 1;
                    if (4 * ((budget + 2) / 3) + 1024 >= 4194304) throw new InvalidDataException();
                }
                if (filePaths.Count == 0)
                {
                    throw new InvalidOperationException("Build directory contains no publishable files.");
                }

                filePaths.Sort(StringComparer.Ordinal);
                var inventory = new TingBuildInventory();
                var buffer = new byte[64 * 1024];

                for (int i = 0; i < filePaths.Count; i++)
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    string fullPath = filePaths[i];
                    string relPath = GetNormalizedRelativePath(fullRoot, fullPath);
                    if (relPath.Length < 1 || relPath.Length > 240)
                    {
                        throw new InvalidOperationException("Relative file path exceeds 240 characters: " + relPath);
                    }

                    string shaHex;
                    long fileSize;
                    using (var fs = new FileStream(fullPath, FileMode.Open, FileAccess.Read, FileShare.Read, 64 * 1024, FileOptions.SequentialScan))
                    using (var sha = SHA256.Create())
                    {
                        fileSize = fs.Length;
                        int read;
                        while ((read = fs.Read(buffer, 0, buffer.Length)) > 0)
                        {
                            cancellationToken.ThrowIfCancellationRequested();
                            sha.TransformBlock(buffer, 0, read, null, 0);
                        }
                        sha.TransformFinalBlock(Array.Empty<byte>(), 0, 0);
                        shaHex = BytesToLowerHex(sha.Hash);
                    }

                    inventory.Files.Add(new TingBuildFileEntry
                    {
                        Path = relPath,
                        Size = fileSize,
                        Sha256 = shaHex
                    });
                    inventory.TotalBytes += fileSize;

                    if (onProgress != null && (i % 10 == 0 || i == filePaths.Count - 1))
                    {
                        onProgress(new TingPublishProgress
                        {
                            Stage = "Scanning",
                            Detail = string.Format("Hashed {0}/{1}: {2}", i + 1, filePaths.Count, relPath),
                            Fraction = 0.15f * ((i + 1f) / filePaths.Count)
                        });
                    }
                }

                inventory.Files.Sort((a, b) => string.CompareOrdinal(a.Path, b.Path));
                inventory.Executable = ResolveExecutable(inventory.Files, executableRelativePath);
                inventory.WorkingDirectory = ResolveWorkingDirectory(inventory.Files, workingDirectory);
                return inventory;
            }, cancellationToken);
        }

        private static readonly HashSet<string> PrivateNames = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            ".env", ".git", ".hg", ".svn", ".npmrc", ".pypirc", ".netrc", ".ssh", ".aws",
            "id_rsa", "id_ed25519", "id_ecdsa", "project.godot", "export_presets.cfg", "ProjectSettings", "EditorPerProjectUserSettings.ini"
        };

        private static void CheckPrivateName(string name)
        {
            if (PrivateNames.Contains(name) || name.StartsWith(".env.", StringComparison.OrdinalIgnoreCase) ||
                name.EndsWith(".pfx", StringComparison.OrdinalIgnoreCase) || name.EndsWith(".p12", StringComparison.OrdinalIgnoreCase) ||
                name.EndsWith(".key", StringComparison.OrdinalIgnoreCase) || name.EndsWith(".uproject", StringComparison.OrdinalIgnoreCase))
                throw new InvalidDataException("PRIVATE_FILE");
        }

        private static void CheckPath(string root, string path, HashSet<string> names)
        {
            string name = Path.GetFileName(path);
            CheckPrivateName(name);
            string stem = name.Split('.')[0].TrimEnd(' ').ToUpperInvariant();
            if (!names.Add(path) || names.Count > 10000 || name.EndsWith(".") || name.EndsWith(" ") ||
                name.Equals(".ting-unpack-incomplete", StringComparison.OrdinalIgnoreCase) ||
                GetNormalizedRelativePath(root,path).Length > 240 ||
                System.Text.RegularExpressions.Regex.IsMatch(stem, @"^(CON|PRN|AUX|NUL|CONIN\$|CONOUT\$|COM[1-9]|LPT[1-9])$"))
                throw new InvalidDataException();
            foreach (char c in name)
                if (c < 32 || c > 126 || "<>:\"|?*\\".IndexOf(c) >= 0) throw new InvalidDataException();
        }

        private static void CollectFilesRecursive(
            string root,
            string currentDir,
            bool excludeUnityDebugFolders,
            List<string> results,
            CancellationToken cancellationToken, HashSet<string> names)
        {
            cancellationToken.ThrowIfCancellationRequested();

            foreach (string file in Directory.GetFiles(currentDir))
            {
                CheckPath(root, file, names);
                var attrs = File.GetAttributes(file);
                if ((attrs & FileAttributes.ReparsePoint) != 0)
                {
                    throw new InvalidDataException();
                }
                if (excludeUnityDebugFolders && file.EndsWith(".pdb", StringComparison.OrdinalIgnoreCase)) continue;
                results.Add(file);
            }

            foreach (string dir in Directory.GetDirectories(currentDir))
            {
                CheckPath(root, dir, names);
                var attrs = File.GetAttributes(dir);
                if ((attrs & FileAttributes.ReparsePoint) != 0)
                {
                    throw new InvalidDataException();
                }
                string name = Path.GetFileName(dir);
                if (excludeUnityDebugFolders &&
                    (name.EndsWith("_BackUpThisFolder_ButDontShipItWithYourBuild", StringComparison.OrdinalIgnoreCase) ||
                     name.EndsWith("_BurstDebugInformation_DoNotShip", StringComparison.OrdinalIgnoreCase)))
                {
                    continue;
                }
                CollectFilesRecursive(root, dir, excludeUnityDebugFolders, results, cancellationToken, names);
            }
        }

        private static string GetNormalizedRelativePath(string root, string fullPath)
        {
            string normalizedRoot = root.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar) + Path.DirectorySeparatorChar;
            string rel = fullPath.StartsWith(normalizedRoot, StringComparison.OrdinalIgnoreCase)
                ? fullPath.Substring(normalizedRoot.Length)
                : fullPath;
            return rel.Replace('\\', '/').TrimStart('/');
        }

        private static string ResolveExecutable(List<TingBuildFileEntry> files, string configuredExecutable)
        {
            if (!string.IsNullOrWhiteSpace(configuredExecutable))
            {
                string norm = configuredExecutable.Trim().Replace('\\', '/');
                for (int i = 0; i < files.Count; i++)
                {
                    if (string.Equals(files[i].Path, norm, StringComparison.OrdinalIgnoreCase))
                    {
                        return files[i].Path;
                    }
                }
                throw new FileNotFoundException("Configured executable was not found in build folder: " + norm);
            }

            string candidate = null;
            foreach (var file in files)
            {
                string p = file.Path;
                if ((p.IndexOf('/') < 0 && !p.StartsWith("UnityCrashHandler",StringComparison.OrdinalIgnoreCase) &&
                    (p.EndsWith(".exe",StringComparison.OrdinalIgnoreCase) || p.EndsWith(".x86_64",StringComparison.Ordinal))) ||
                    p.Contains(".app/Contents/MacOS/"))
                {
                    if (candidate != null) throw new InvalidDataException();
                    candidate = p;
                }
            }
            if (candidate != null) return candidate;
            throw new InvalidOperationException("Could not auto-detect game executable inside build folder. Set Executable Relative Path explicitly.");
        }

        private static string ResolveWorkingDirectory(List<TingBuildFileEntry> files, string configuredWorkingDir)
        {
            string raw = string.IsNullOrWhiteSpace(configuredWorkingDir) ? "." : configuredWorkingDir.Trim().Replace('\\', '/');
            if (string.IsNullOrEmpty(raw) || raw == ".")
            {
                return ".";
            }

            string prefix = raw + "/";
            for (int i = 0; i < files.Count; i++)
            {
                if (files[i].Path.StartsWith(prefix, StringComparison.OrdinalIgnoreCase))
                {
                    int idx = files[i].Path.IndexOf('/', 0);
                    if (idx > 0)
                    {
                        return raw;
                    }
                }
            }

            throw new DirectoryNotFoundException("Working directory does not exist in build inventory: " + raw);
        }

        public async Task<TingPublishResult> PublishBuildAsync(
            string gameId,
            string channel,
            string buildDirectory,
            string executableRelativePath,
            string workingDirectory,
            string releaseName,
            string releaseNotes,
            bool excludeUnityDebugFolders,
            Action<TingPublishProgress> onProgress,
            Action<string> onLog,
            CancellationToken cancellationToken,
            string targetPlatform = null)
        {
            Guid parsedGame;
            if (!Guid.TryParseExact(gameId == null ? string.Empty : gameId.Trim(), "D", out parsedGame))
            {
                throw new ArgumentException("Game ID must be a valid UUID.");
            }
            string normalizedGame = parsedGame.ToString("D");

            string normalizedChannel = (channel ?? string.Empty).Trim().ToLowerInvariant();
            if (normalizedChannel != "test" && normalizedChannel != "stable")
            {
                throw new ArgumentException("Channel must be 'test' or 'stable'.");
            }

            string normalizedName = NormalizeReleaseName(releaseName);
            string normalizedNotes = NormalizeReleaseNotes(releaseNotes);
            if (_origin.Scheme == "http" && normalizedChannel != "test") throw new ArgumentException();
            TingBuildInventory inventory = await ScanBuildFolderAsync(
                buildDirectory,
                executableRelativePath,
                workingDirectory,
                excludeUnityDebugFolders,
                onProgress,
                cancellationToken);

            string normalizedPlatform = NormalizeTargetPlatform(targetPlatform, inventory.Executable);
            string exe = inventory.Executable;
            if ((normalizedPlatform == "windows-x64") != exe.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) ||
                normalizedPlatform.StartsWith("macos-") != exe.Contains(".app/Contents/MacOS/"))
                throw new InvalidDataException();

            VerifyArchitecture(Path.Combine(buildDirectory, exe), normalizedPlatform);

            string draftRequestId = DeriveDraftRequestId(normalizedGame, normalizedChannel, normalizedPlatform, inventory, normalizedName, normalizedNotes);

            // Step 2: Create or idempotently reuse release draft
            Report(onProgress, "Creating draft", "POST /api/v1/publisher/drafts", 0.18f);
            string draftPayload = BuildCreateDraftJson(normalizedGame, normalizedChannel, normalizedPlatform, draftRequestId, normalizedName, normalizedNotes, inventory);
            JsonNode draftResp = await ApiPostJsonAsync("/api/v1/publisher/drafts", draftPayload, true, cancellationToken);
            string draftId = draftResp.GetString("id");
            string draftStatus = draftResp.GetString("status");
            if (!Guid.TryParseExact(draftId, "D", out _))
            {
                throw new InvalidOperationException("Draft creation response did not return an id.");
            }
            if (draftStatus != "open" && draftStatus != "sealed" && draftStatus != "published")
                throw new InvalidOperationException("Draft unavailable.");
            Log(onLog, "draft " + draftId);

            int uploadedCount = 0;
            int reusedCount = 0;

            // Step 3: Attach each file; upload missing files via multipart cloud staging + promotion
            if (draftStatus == "open")
            {
                string fullRoot = Path.GetFullPath(buildDirectory);
                for (int i = 0; i < inventory.Files.Count; i++)
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    TingBuildFileEntry entry = inventory.Files[i];
                    float baseFraction = 0.20f + 0.70f * ((float)i / inventory.Files.Count);
                    Report(onProgress, "Syncing files", string.Format("Checking {0}/{1}: {2}", i + 1, inventory.Files.Count, entry.Path), baseFraction);

                    string attachStatus = await AttachDraftFileAsync(draftId, normalizedGame, normalizedChannel, entry.Path, cancellationToken);
                    if (attachStatus == "attached" || attachStatus == "empty")
                    {
                        reusedCount++;
                        continue;
                    }
                    if (attachStatus != "missing")
                    {
                        throw new InvalidOperationException("Unexpected attach status '" + attachStatus + "' for " + entry.Path);
                    }

                    string fullFilePath = Path.Combine(fullRoot, entry.Path.Replace('/', Path.DirectorySeparatorChar));

                    string uploadRequestId = DeriveDeterministicUuidV4("ting-unity-upload-v1\0" + draftRequestId + "\0" + normalizedGame + "\0" + normalizedChannel + "\0" + entry.Sha256);
                    string uploadId = await StageAndMeasureUploadAsync(
                        normalizedGame,
                        normalizedChannel,
                        uploadRequestId,
                        fullFilePath,
                        entry,
                        fraction =>
                        {
                            float stepSpan = 0.70f / inventory.Files.Count;
                            Report(onProgress, "Uploading " + entry.Path, string.Format("{0}/{1}: {2:P0}", i + 1, inventory.Files.Count, fraction), baseFraction + stepSpan * fraction * 0.8f);
                        },
                        onLog,
                        cancellationToken);

                    string promotionRequestId = DeriveDeterministicUuidV4("ting-unity-promotion-v1\0" + draftRequestId + "\0" + normalizedGame + "\0" + normalizedChannel + "\0" + entry.Sha256);
                    await PromoteUploadAsync(normalizedGame, normalizedChannel, uploadId, promotionRequestId, onLog, cancellationToken);

                    string postAttach = await AttachDraftFileAsync(draftId, normalizedGame, normalizedChannel, entry.Path, cancellationToken);
                    if (postAttach != "attached")
                    {
                        throw new InvalidOperationException("Failed to attach promoted object for " + entry.Path + " (status=" + postAttach + ")");
                    }
                    uploadedCount++;
                }

                // Step 4: Seal draft
                Report(onProgress, "Sealing draft", "POST /api/v1/publisher/drafts/" + draftId + " (seal)", 0.92f);
                string sealPayload = BuildActionJson(normalizedGame, normalizedChannel, "seal", null, 0);
                JsonNode sealResp = await ApiPostJsonAsync("/api/v1/publisher/drafts/" + draftId, sealPayload, true, cancellationToken);
                if (sealResp.GetString("status") != "sealed")
                {
                    throw new InvalidOperationException("Failed to seal draft; status=" + sealResp.GetString("status"));
                }

            }

            // Step 5: Publish draft
            Report(onProgress, "Publishing", "POST /api/v1/publisher/drafts/" + draftId + " (publish)", 0.96f);
            string publishPayload = BuildActionJson(normalizedGame, normalizedChannel, "publish", null, 0);
            JsonNode publishResp = await ApiPostJsonAsync("/api/v1/publisher/drafts/" + draftId, publishPayload, true, cancellationToken);
            if (publishResp.GetString("status") != "published")
            {
                throw new InvalidOperationException("Publish returned unexpected status: " + publishResp.GetString("status"));
            }

            string releaseId = publishResp.GetString("releaseId");
            if (!Guid.TryParseExact(releaseId, "D", out _)) throw new FormatException();
            Report(onProgress, "Published", "Release ID: " + releaseId, 1.0f);
            Log(onLog, string.Format("Published successfully! Release ID: {0} (uploaded={1}, reused={2})", releaseId, uploadedCount, reusedCount));

            return new TingPublishResult
            {
                DraftId = draftId,
                ReleaseId = releaseId,
                TotalFiles = inventory.Files.Count,
                UploadedFiles = uploadedCount,
                ReusedFiles = reusedCount,
                TotalBytes = inventory.TotalBytes
            };
        }

        private async Task<string> AttachDraftFileAsync(string draftId, string gameId, string channel, string relativePath, CancellationToken ct)
        {
            string body = BuildActionJson(gameId, channel, "attach", relativePath, 0);
            JsonNode resp = await ApiPostJsonAsync("/api/v1/publisher/drafts/" + draftId, body, true, ct);
            return resp.GetString("status");
        }

        private async Task<string> StageAndMeasureUploadAsync(
            string gameId,
            string channel,
            string requestId,
            string fullFilePath,
            TingBuildFileEntry entry,
            Action<float> onFileProgress,
            Action<string> onLog,
            CancellationToken ct)
        {
            // 3a. Create or resume upload intent
            string createBody = string.Format(
                CultureInfo.InvariantCulture,
                "{{\"game\":{0},\"channel\":{1},\"requestId\":{2},\"bytes\":{3},\"sha256\":{4}}}",
                JsonString(gameId),
                JsonString(channel),
                JsonString(requestId),
                entry.Size,
                JsonString(entry.Sha256));

            JsonNode createResp = await ApiPostJsonAsync("/api/v1/publisher/uploads", createBody, true, ct);
            string uploadId = createResp.GetString("id");
            if (!Guid.TryParseExact(uploadId, "D", out _))
            {
                throw new InvalidOperationException("Upload intent creation did not return an id.");
            }

            JsonNode status = await GetUploadStatusAsync(uploadId, gameId, channel, ct);
            string state = status.GetString("state");

            // 3b. Start multipart upload if pending
            if (state == "pending")
            {
                string startBody = BuildActionJson(gameId, channel, "start", null, 0);
                JsonNode startResp = await ApiPostJsonAsync("/api/v1/publisher/uploads/" + uploadId, startBody, false, ct);
                state = startResp.GetString("status");
            }

            if (state == "open")
            {
                long partBytes = status.GetLong("partBytes", 0);
                long partCount = status.GetLong("partCount", 0);
                long mib = 1024 * 1024;
                long expectedPlan = Math.Max(ChunkSizeBytes, ((entry.Size + 10000 * mib - 1) / (10000 * mib)) * mib);
                if (partBytes != expectedPlan || partCount < 1 || partCount > 10000 ||
                    partCount != (entry.Size + partBytes - 1) / partBytes) throw new FormatException();
                if ((File.GetAttributes(fullFilePath) & FileAttributes.ReparsePoint) != 0) throw new InvalidDataException();

                // 3c. Split file into server-planned multipart parts, grant & PUT raw bytes to signed storage URL
                using (var fs = new FileStream(fullFilePath, FileMode.Open, FileAccess.Read, FileShare.Read, 64 * 1024, FileOptions.SequentialScan))
                {
                    if (fs.Length != entry.Size) throw new InvalidDataException();
                    using (var sha = SHA256.Create())
                    {
                        byte[] buf = new byte[65536];
                        int n;
                        while ((n = await fs.ReadAsync(buf,0,buf.Length,ct)) > 0) sha.TransformBlock(buf,0,n,null,0);
                        sha.TransformFinalBlock(Array.Empty<byte>(),0,0);
                        if (BytesToLowerHex(sha.Hash) != entry.Sha256) throw new InvalidDataException();
                    }
                    for (long part = 1; part <= partCount; part++)
                    {
                        ct.ThrowIfCancellationRequested();

                        // A grant does not count as confirmation of stored bytes.
                        for (int wait = 0; ; wait++)
                        {
                            if (wait >= MaxPollAttempts) throw new TimeoutException();
                            status = await GetUploadStatusAsync(uploadId, gameId, channel, ct);
                            long max = status.GetLong("maxActiveGrants", 0);
                            if (max < 1 || max > 256 || status.GetArray("activeGrantFences") == null ||
                                status.GetString("state") != "open") throw new FormatException();
                            if (!IsPartBlockedByFence(status, part, (int)max)) break;
                            await DelayAsync(PollIntervalMs, ct);
                        }
                        string grantBody = BuildActionJson(gameId, channel, "grant", null, part);
                        JsonNode grantResp = await ApiPostJsonAsync("/api/v1/publisher/uploads/" + uploadId, grantBody, false, ct);
                        if (grantResp.GetString("status") != "issued")
                        {
                            throw new InvalidOperationException("Part grant failed for part " + part + " with status=" + grantResp.GetString("status"));
                        }

                        string signedUrl = grantResp.GetString("url");
                        long expectedBytes = grantResp.GetLong("expectedBytes", 0);
                        if (grantResp.GetLong("partNumber",0) != part ||
                            expectedBytes != Math.Min(partBytes, entry.Size - (part-1)*partBytes)) throw new FormatException();
                        ValidateSignedStorageUrl(signedUrl);

                        long offset = (part - 1) * partBytes;
                        fs.Seek(offset, SeekOrigin.Begin);
                        byte[] partData = new byte[expectedBytes];
                        int totalRead = 0;
                        while (totalRead < partData.Length)
                        {
                            int n = await fs.ReadAsync(partData, totalRead, partData.Length - totalRead, ct);
                            if (n <= 0)
                            {
                                throw new EndOfStreamException("Unexpected EOF reading " + entry.Path);
                            }
                            totalRead += n;
                        }

                        await PutR2PartAsync(signedUrl, partData, ct);

                        if (onFileProgress != null)
                        {
                            onFileProgress((float)part / partCount);
                        }
                    }
                }
            }

            // 3d. Poll & retry complete (during part-grant fence busy window) and trigger measure until state == "measured"
            bool measureRequested = false, reconciled = false;
            for (int attempt = 0; attempt < MaxPollAttempts; attempt++)
            {
                ct.ThrowIfCancellationRequested();
                status = await GetUploadStatusAsync(uploadId, gameId, channel, ct);
                state = status.GetString("state");

                JsonNode job = status.GetObject("measurementJob");
                if (job != null && job.GetString("state") == "failed")
                {
                    throw new InvalidOperationException("Upload measurement failed for " + entry.Path);
                }

                if (state == "completion_unknown" && !reconciled)
                {
                    reconciled = true;
                    await ApiPostJsonAsync("/api/v1/publisher/uploads/" + uploadId, BuildActionJson(gameId, channel, "reconcile", null, 0), false, ct);
                    continue;
                }
                if (state == "measured")
                {
                    return uploadId;
                }

                if (state == "open")
                {
                    if (status.GetArrayLength("activeGrantFences") > 0)
                    {
                        await DelayAsync(PollIntervalMs, ct);
                        continue;
                    }
                    string completeBody = BuildActionJson(gameId, channel, "complete", null, 0);
                    JsonNode completeResp = await ApiPostJsonAsync("/api/v1/publisher/uploads/" + uploadId, completeBody, false, ct);
                    string completeStatus = completeResp.GetString("status");
                    if (completeStatus != "busy" && completeStatus != "open" && completeStatus != "inspecting" && completeStatus != "completing" && completeStatus != "staged" && completeStatus != "measured" && completeStatus != "completion_unknown")
                    {
                        throw new InvalidOperationException("Upload complete returned unexpected status '" + completeStatus + "' for " + entry.Path);
                    }
                }
                else if (state == "staged" && !measureRequested)
                {
                    string measureBody = BuildActionJson(gameId, channel, "measure", null, 0);
                    await ApiPostJsonAsync("/api/v1/publisher/uploads/" + uploadId, measureBody, false, ct);
                    measureRequested = true;
                }
                else if (state != "staged" && state != "inspecting" && state != "completing" && state != "measuring" && state != "reconciling")
                {
                    throw new InvalidOperationException("Upload entered non-terminal failure state '" + state + "' for " + entry.Path);
                }

                await DelayAsync(PollIntervalMs, ct);
            }

            throw new TimeoutException("Timed out waiting for upload measurement: " + entry.Path);
        }

        private async Task PromoteUploadAsync(
            string gameId,
            string channel,
            string sourceUploadId,
            string requestId,
            Action<string> onLog,
            CancellationToken ct)
        {
            string createBody = string.Format(
                CultureInfo.InvariantCulture,
                "{{\"game\":{0},\"channel\":{1},\"sourceId\":{2},\"requestId\":{3}}}",
                JsonString(gameId),
                JsonString(channel),
                JsonString(sourceUploadId),
                JsonString(requestId));

            JsonNode promoResp = await ApiPostJsonAsync("/api/v1/publisher/promotions", createBody, true, ct);
            string promotionId = promoResp.GetString("id");
            if (!Guid.TryParseExact(promotionId, "D", out _))
            {
                throw new InvalidOperationException("Promotion creation did not return an id.");
            }

            int previousReady = -1;
            bool reconciled = false;
            for (int attempt = 0; attempt < MaxPollAttempts; attempt++)
            {
                ct.ThrowIfCancellationRequested();
                JsonNode status = await GetPromotionStatusAsync(promotionId, gameId, channel, ct);
                string state = status.GetString("state");
                string sourceState = status.GetString("sourceState");

                JsonNode job = status.GetObject("measurementJob");
                if (job != null && job.GetString("state") == "failed")
                {
                    throw new InvalidOperationException("Promotion measurement job failed for promotion " + promotionId);
                }

                if (state == "pending")
                {
                    await ApiPostJsonAsync("/api/v1/publisher/promotions/" + promotionId, BuildActionJson(gameId, channel, "start", null, 0), false, ct);
                    continue;
                }
                if (state == "completion_unknown" && !reconciled)
                {
                    reconciled = true;
                    await ApiPostJsonAsync("/api/v1/publisher/promotions/" + promotionId, BuildActionJson(gameId, channel, "reconcile", null, 0), false, ct);
                    continue;
                }
                if (state == "copying")
                {
                    long partCount = status.GetLong("partCount", 0);
                    var ready = status.GetArray("readyParts");
                    if (partCount < 1 || partCount > 10000 || ready == null) throw new FormatException();
                    var readySet = new HashSet<long>();
                    foreach (JsonNode part in ready)
                    {
                        long number = part.Integer;
                        if (number < 1 || number > partCount || !readySet.Add(number)) throw new FormatException();
                    }
                    if (ready.Count > previousReady) { previousReady = ready.Count; attempt = 0; }
                    if (ready.Count < partCount)
                    {
                        long nextPart = 1;
                        for (long p = 1; p <= partCount; p++)
                        {
                            if (!readySet.Contains(p))
                            {
                                nextPart = p;
                                break;
                            }
                        }
                        string copyBody = BuildPromotionCopyJson(gameId, channel, nextPart);
                        JsonNode copyResp = await ApiPostJsonAsync("/api/v1/publisher/promotions/" + promotionId, copyBody, false, ct);
                        string copyStatus = copyResp.GetString("status");
                        if (copyStatus != "ready" && copyStatus != "busy")
                        {
                            throw new InvalidOperationException("Promotion copy part " + nextPart + " returned " + copyStatus);
                        }
                        if (copyStatus == "busy") await DelayAsync(PollIntervalMs, ct);
                        continue;
                    }
                    await ApiPostJsonAsync("/api/v1/publisher/promotions/" + promotionId, BuildActionJson(gameId, channel, "complete", null, 0), false, ct);
                    continue;
                }
                if (state == "copied")
                {
                    if (job == null || (job.GetString("state") != "pending" && job.GetString("state") != "running"))
                    {
                        await ApiPostJsonAsync("/api/v1/publisher/promotions/" + promotionId, BuildActionJson(gameId, channel, "measure", null, 0), false, ct);
                    }
                }
                else if (state == "measured")
                {
                    if (sourceState == "cleaned")
                    {
                        Log(onLog, "    promoted -> " + promotionId);
                        return;
                    }
                    if (sourceState == "measured")
                    {
                        await ApiPostJsonAsync("/api/v1/publisher/promotions/" + promotionId, BuildActionJson(gameId, channel, "finalize", null, 0), false, ct);
                        continue;
                    }
                    if (sourceState != "cleaning")
                    {
                        throw new InvalidOperationException("Promotion source cleanup entered unexpected state: " + sourceState);
                    }
                }
                else if (state != "creating" && state != "inspecting" && state != "completing" && state != "measuring" && state != "reconciling")
                {
                    throw new InvalidOperationException("Promotion entered unexpected state: " + state);
                }

                await DelayAsync(PollIntervalMs, ct);
            }

            throw new TimeoutException("Timed out waiting for promotion " + promotionId);
        }

        private static bool IsPartBlockedByFence(JsonNode uploadStatus, long part, int maxActiveGrants)
        {
            List<JsonNode> fences = uploadStatus.GetArray("activeGrantFences");
            if (fences == null) throw new FormatException();
            if (fences.Count >= maxActiveGrants)
            {
                return true;
            }
            for (int i = 0; i < fences.Count; i++)
            {
                if (fences[i].GetLong("partNumber", -1) == part)
                {
                    return true;
                }
            }
            return false;
        }

        private async Task<JsonNode> GetUploadStatusAsync(string uploadId, string gameId, string channel, CancellationToken ct)
        {
            string path = string.Format(
                CultureInfo.InvariantCulture,
                "/api/v1/publisher/uploads/{0}?game={1}&channel={2}",
                Uri.EscapeDataString(uploadId),
                Uri.EscapeDataString(gameId),
                Uri.EscapeDataString(channel));
            return await ApiGetJsonAsync(path, ct);
        }

        private async Task<JsonNode> GetPromotionStatusAsync(string promotionId, string gameId, string channel, CancellationToken ct)
        {
            string path = string.Format(
                CultureInfo.InvariantCulture,
                "/api/v1/publisher/promotions/{0}?game={1}&channel={2}",
                Uri.EscapeDataString(promotionId),
                Uri.EscapeDataString(gameId),
                Uri.EscapeDataString(channel));
            return await ApiGetJsonAsync(path, ct);
        }

        private async Task<JsonNode> ApiGetJsonAsync(string pathAndQuery, CancellationToken ct)
        {
            return await SendApiRequestWithRateLimitAsync("GET", pathAndQuery, null, true, ct);
        }

        private async Task<JsonNode> ApiPostJsonAsync(string pathAndQuery, string jsonBody, bool retrySafeOnRateLimit, CancellationToken ct)
        {
            return await SendApiRequestWithRateLimitAsync("POST", pathAndQuery, jsonBody, retrySafeOnRateLimit, ct);
        }

        private async Task<JsonNode> SendApiRequestWithRateLimitAsync(
            string method,
            string pathAndQuery,
            string jsonBody,
            bool retrySafeOnRateLimit,
            CancellationToken ct)
        {
            Uri target = new Uri(_origin, pathAndQuery);
            if (!string.Equals(target.Scheme, _origin.Scheme, StringComparison.OrdinalIgnoreCase) ||
                !string.Equals(target.Authority, _origin.Authority, StringComparison.OrdinalIgnoreCase))
            {
                throw new InvalidOperationException("Refused cross-origin API request.");
            }

            for (int attempt = 0; attempt < 3; attempt++)
            {
                ct.ThrowIfCancellationRequested();

                await PaceAsync(ct);
                var response = await SendPublisherHttpAsync(target.AbsoluteUri, method, jsonBody, ct).ConfigureAwait(false);
                if (response.StatusCode == 429 && retrySafeOnRateLimit && attempt < 2)
                {
                    int waitSeconds = 5;
                    int parsed;
                    if (int.TryParse(response.RetryAfter, NumberStyles.Integer, CultureInfo.InvariantCulture, out parsed) && parsed >= 1 && parsed <= 60)
                    {
                        waitSeconds = parsed;
                    }
                    await DelayAsync(waitSeconds * 1000, ct).ConfigureAwait(false);
                    continue;
                }
                if (response.StatusCode != 200 && response.StatusCode != 202 && response.StatusCode != 204)
                {
                    throw new HttpRequestException("HTTP " + response.StatusCode);
                }
                if (string.IsNullOrWhiteSpace(response.Body))
                {
                    return JsonNode.EmptyObject();
                }
                return JsonNode.Parse(response.Body);

            }

            throw new InvalidOperationException("Exceeded rate-limit retries for " + pathAndQuery);
        }

        private async Task PutR2PartAsync(string signedUrl, byte[] partBytes, CancellationToken ct)
        {
            ct.ThrowIfCancellationRequested();

            using (var reqMsg = new HttpRequestMessage(HttpMethod.Put, signedUrl))
            {
                reqMsg.Content = new ByteArrayContent(partBytes);
                reqMsg.Content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
                using (var resp = await PublisherHttpClient.SendAsync(reqMsg, ct).ConfigureAwait(false))
                {
                    int code = (int)resp.StatusCode;
                    if (code != 200 && code != 204)
                    {
                        throw new InvalidOperationException(string.Format(
                            CultureInfo.InvariantCulture,
                            "Cloud storage PUT failed (HTTP {0})",
                            code));
                    }
                }
            }

        }

        private static readonly HttpClient PublisherHttpClient = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseCookies = false })
        {
            Timeout = TimeSpan.FromMinutes(5), MaxResponseContentBufferSize = 4194304
        };

        private readonly Queue<long> _requestTimes = new Queue<long>();
        private readonly System.Diagnostics.Stopwatch _clock = System.Diagnostics.Stopwatch.StartNew();
        private async Task PaceAsync(CancellationToken ct)
        {
            while (_requestTimes.Count >= 110)
            {
                long remaining = 61000 - (_clock.ElapsedMilliseconds - _requestTimes.Peek());
                if (remaining > 0) await Task.Delay((int)remaining, ct);
                _requestTimes.Dequeue();
            }
            _requestTimes.Enqueue(_clock.ElapsedMilliseconds);
        }

        private sealed class PublisherHttpResponse
        {
            public int StatusCode;
            public string Body;
            public string RetryAfter;
        }

        private async Task<PublisherHttpResponse> SendPublisherHttpAsync(string url, string method, string jsonBody, CancellationToken ct)
        {
            using (var reqMsg = new HttpRequestMessage(new HttpMethod(method), url))
            {
                reqMsg.Headers.Authorization = new AuthenticationHeaderValue("Bearer", _token);
                reqMsg.Headers.Accept.Add(new MediaTypeWithQualityHeaderValue("application/json"));
                if (jsonBody != null)
                {
                    reqMsg.Content = new StringContent(jsonBody, Encoding.UTF8, "application/json");
                }
                using (var resp = await PublisherHttpClient.SendAsync(reqMsg, ct).ConfigureAwait(false))
                {
                    string body = resp.Content != null ? await resp.Content.ReadAsStringAsync().ConfigureAwait(false) : string.Empty;
                    string retryAfter = null;
                    IEnumerable<string> ra;
                    if (resp.Headers.TryGetValues("Retry-After", out ra))
                    {
                        foreach (string v in ra) { retryAfter = v; break; }
                    }
                    return new PublisherHttpResponse
                    {
                        StatusCode = (int)resp.StatusCode,
                        Body = body,
                        RetryAfter = retryAfter
                    };
                }
            }
        }

        private static Task DelayAsync(int milliseconds, CancellationToken ct)
        {
            return Task.Delay(milliseconds, ct);
        }

        public static string NormalizeTargetPlatform(string rawPlatform, string executableRelativePath)
        {
            string trimmed = (rawPlatform ?? string.Empty).Trim().ToLowerInvariant();
            if (trimmed == "macos-arm64" || trimmed == "macos-x64") throw new ArgumentException("PLATFORM_COMING_SOON");
            if (trimmed == "windows-x64" || trimmed == "linux-x64")
            {
                return trimmed;
            }
            if (!string.IsNullOrEmpty(trimmed))
            {
                throw new ArgumentException("Target platform must be windows-x64 or linux-x64.");
            }
            string exe = (executableRelativePath ?? string.Empty).ToLowerInvariant();
            if (exe.Contains(".app/contents/macos/"))
            {
                throw new ArgumentException("PLATFORM_COMING_SOON");
            }
            if (exe.EndsWith(".x86_64", StringComparison.Ordinal))
            {
                return "linux-x64";
            }
            return "windows-x64";
        }

        // Reject mismatched editor targets before submitting a production draft.
        // Universal Mach-O bundles may serve either supported Mac architecture.
        public static void VerifyArchitecture(string executable, string platform)
        {
            using (var reader = new BinaryReader(File.OpenRead(executable)))
            {
                var magic = reader.ReadUInt32();
                if (platform == "windows-x64" && (magic & 0xffff) == 0x5a4d)
                {
                    reader.BaseStream.Position = 0x3c;
                    var offset = reader.ReadUInt32();
                    if (offset < 64 || offset > 65536 - 6 || offset > reader.BaseStream.Length - 6) throw new InvalidDataException();
                    reader.BaseStream.Position = offset;
                    if (reader.ReadUInt32() == 0x4550 && reader.ReadUInt16() == 0x8664) return;
                }
                else if (platform == "linux-x64" && (magic & 0xffff) == 0x2123)
                {
                    reader.BaseStream.Position = 2;
                    byte[] line = reader.ReadBytes(254);
                    int end = Array.IndexOf(line, (byte)'\n');
                    if (end < 0 && line.Length == 254) throw new InvalidDataException();
                    var interpreter = Encoding.ASCII.GetString(line, 0, end < 0 ? line.Length : end).TrimStart(' ', '\t');
                    if (interpreter.Length > 1 && interpreter[0] == '/' && interpreter.IndexOfAny(new[] { '\r', '\0' }) < 0) return;
                }
                else if (platform == "linux-x64" && magic == 0x464c457f && reader.ReadByte() == 2 && reader.ReadByte() == 1)
                {
                    reader.BaseStream.Position = 18;
                    if (reader.ReadUInt16() == 62) return;
                }
                else if (platform == "macos-arm64" || platform == "macos-x64")
                {
                    int cpu = platform == "macos-arm64" ? 0x0100000c : 0x01000007;
                    if (magic == 0xfeedfacf && reader.ReadInt32() == cpu) return;
                    if (magic == 0xbebafeca || magic == 0xbfbafeca)
                    {
                        int count = IPAddress.NetworkToHostOrder(reader.ReadInt32());
                        if (count < 1 || count > 64) throw new InvalidDataException();
                        for (int i = 0; i < count; i++)
                        {
                            reader.BaseStream.Position = 8 + i * (magic == 0xbebafeca ? 20 : 32);
                            if (IPAddress.NetworkToHostOrder(reader.ReadInt32()) == cpu) return;
                        }
                    }
                }
                throw new InvalidDataException();
            }
        }

        private static string DeriveDraftRequestId(string gameId, string channel, string platform, TingBuildInventory inventory, string releaseName, string releaseNotes)
        {
            var sb = new StringBuilder();
            sb.Append("ting-unity-draft-v1\0");
            sb.Append(gameId.ToLowerInvariant()).Append('\0');
            sb.Append(channel).Append('\0');
            sb.Append(platform).Append('\0');
            sb.Append(inventory.Executable).Append('\0');
            sb.Append(inventory.WorkingDirectory).Append('\0');
            sb.Append(releaseName ?? string.Empty).Append('\0');
            sb.Append(releaseNotes ?? string.Empty).Append('\0');
            for (int i = 0; i < inventory.Files.Count; i++)
            {
                sb.Append(inventory.Files[i].Path).Append('|')
                  .Append(inventory.Files[i].Size.ToString(CultureInfo.InvariantCulture)).Append('|')
                  .Append(inventory.Files[i].Sha256).Append('\n');
            }
            return DeriveDeterministicUuidV4(sb.ToString());
        }

        // ECMAScript trim after control removal matches the Publisher API.
        private static readonly char[] ReleaseWhitespace =
            " \n\u00a0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff".ToCharArray();

        private static string NormalizeReleaseName(string raw)
        {
            if (string.IsNullOrEmpty(raw))
            {
                return null;
            }
            var sb = new StringBuilder(raw.Length);
            for (int i = 0; i < raw.Length; i++)
            {
                char c = raw[i];
                if (c >= 32 && c != 127)
                {
                    sb.Append(c);
                }
            }
            string cleaned = sb.ToString().Trim(ReleaseWhitespace);
            if (cleaned.Length == 0 || cleaned.Length > 120)
            {
                throw new ArgumentOutOfRangeException(nameof(raw));
            }
            return cleaned;
        }

        private static string NormalizeReleaseNotes(string raw)
        {
            if (string.IsNullOrEmpty(raw))
            {
                return null;
            }
            string normalized = raw.Replace("\r\n", "\n");
            var sb = new StringBuilder(normalized.Length);
            for (int i = 0; i < normalized.Length; i++)
            {
                char c = normalized[i];
                if (c == '\n' || c >= 32 && c != 127)
                {
                    sb.Append(c);
                }
            }
            string cleaned = sb.ToString().Trim(ReleaseWhitespace);
            if (cleaned.Length == 0)
            {
                return null;
            }
            if (cleaned.Length > 2000)
            {
                throw new ArgumentOutOfRangeException(nameof(raw));
            }
            return cleaned;
        }

        private static string BuildCreateDraftJson(
            string gameId,
            string channel,
            string platform,
            string requestId,
            string releaseName,
            string releaseNotes,
            TingBuildInventory inventory)
        {
            var sb = new StringBuilder(1024 + inventory.Files.Count * 160);
            sb.Append("{\"game\":").Append(JsonString(gameId));
            sb.Append(",\"channel\":").Append(JsonString(channel));
            sb.Append(",\"platform\":").Append(JsonString(platform));
            sb.Append(",\"requestId\":").Append(JsonString(requestId));
            if (!string.IsNullOrEmpty(releaseName))
            {
                sb.Append(",\"releaseName\":").Append(JsonString(releaseName));
            }
            if (!string.IsNullOrEmpty(releaseNotes))
            {
                sb.Append(",\"releaseNotes\":").Append(JsonString(releaseNotes));
            }
            sb.Append(",\"inventory\":{\"version\":1");
            sb.Append(",\"executable\":").Append(JsonString(inventory.Executable));
            sb.Append(",\"workingDirectory\":").Append(JsonString(inventory.WorkingDirectory));
            sb.Append(",\"files\":[");
            for (int i = 0; i < inventory.Files.Count; i++)
            {
                if (i > 0)
                {
                    sb.Append(',');
                }
                TingBuildFileEntry f = inventory.Files[i];
                sb.Append("{\"path\":").Append(JsonString(f.Path));
                sb.Append(",\"size\":").Append(f.Size.ToString(CultureInfo.InvariantCulture));
                sb.Append(",\"sha256\":").Append(JsonString(f.Sha256)).Append('}');
            }
            sb.Append("]}}");
            return sb.ToString();
        }

        private static string BuildActionJson(string gameId, string channel, string action, string path, long part)
        {
            var sb = new StringBuilder(192);
            sb.Append("{\"game\":").Append(JsonString(gameId));
            sb.Append(",\"channel\":").Append(JsonString(channel));
            sb.Append(",\"action\":").Append(JsonString(action));
            if (!string.IsNullOrEmpty(path))
            {
                sb.Append(",\"path\":").Append(JsonString(path));
            }
            if (part > 0)
            {
                sb.Append(",\"part\":").Append(part.ToString(CultureInfo.InvariantCulture));
            }
            sb.Append('}');
            return sb.ToString();
        }

        private static string BuildPromotionCopyJson(string gameId, string channel, long part)
        {
            return string.Format(
                CultureInfo.InvariantCulture,
                "{{\"game\":{0},\"channel\":{1},\"action\":\"copy\",\"part\":{2}}}",
                JsonString(gameId),
                JsonString(channel),
                part);
        }

        private static string JsonString(string value)
        {
            if (value == null)
            {
                return "null";
            }
            var sb = new StringBuilder(value.Length + 2);
            sb.Append('"');
            for (int i = 0; i < value.Length; i++)
            {
                char c = value[i];
                switch (c)
                {
                    case '"': sb.Append("\\\""); break;
                    case '\\': sb.Append("\\\\"); break;
                    case '\b': sb.Append("\\b"); break;
                    case '\f': sb.Append("\\f"); break;
                    case '\n': sb.Append("\\n"); break;
                    case '\r': sb.Append("\\r"); break;
                    case '\t': sb.Append("\\t"); break;
                    default:
                        if (c < 0x20)
                        {
                            sb.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
                        }
                        else
                        {
                            sb.Append(c);
                        }
                        break;
                }
            }
            sb.Append('"');
            return sb.ToString();
        }

        private static string BytesToLowerHex(byte[] bytes)
        {
            var sb = new StringBuilder(bytes.Length * 2);
            for (int i = 0; i < bytes.Length; i++)
            {
                sb.Append(bytes[i].ToString("x2", CultureInfo.InvariantCulture));
            }
            return sb.ToString();
        }

        private static void Report(Action<TingPublishProgress> onProgress, string stage, string detail, float fraction)
        {
            if (onProgress != null)
            {
                onProgress(new TingPublishProgress { Stage = stage, Detail = detail, Fraction = fraction });
            }
        }

        private static void Log(Action<string> onLog, string line)
        {
            if (onLog != null)
            {
                onLog(line);
            }
        }

        /// <summary>
        /// Zero-dependency JSON parser for Unity 2020.3+ compatibility without requiring Newtonsoft.Json.
        /// </summary>
        private sealed class JsonNode
        {
            private Dictionary<string, JsonNode> _obj;
            private List<JsonNode> _arr;
            private string _str;
            private long? _num;
            public long Integer => _num ?? throw new FormatException();

            public static JsonNode EmptyObject()
            {
                return new JsonNode { _obj = new Dictionary<string, JsonNode>(StringComparer.Ordinal) };
            }

            public string GetString(string key)
            {
                JsonNode child;
                if (_obj != null && _obj.TryGetValue(key, out child) && child != null)
                {
                    return child._str;
                }
                return null;
            }

            public long GetLong(string key, long fallback)
            {
                JsonNode child;
                if (_obj != null && _obj.TryGetValue(key, out child) && child != null && child._num.HasValue)
                {
                    return child._num.Value;
                }
                return fallback;
            }

            public JsonNode GetObject(string key)
            {
                JsonNode child;
                if (_obj != null && _obj.TryGetValue(key, out child) && child != null && child._obj != null)
                {
                    return child;
                }
                return null;
            }

            public List<JsonNode> GetArray(string key)
            {
                JsonNode child;
                if (_obj != null && _obj.TryGetValue(key, out child) && child != null)
                {
                    return child._arr;
                }
                return null;
            }

            public int GetArrayLength(string key)
            {
                List<JsonNode> arr = GetArray(key);
                return arr != null ? arr.Count : 0;
            }

            public static JsonNode Parse(string json)
            {
                int index = 0;
                var value = ParseValue(json, ref index);
                SkipWs(json,ref index);
                if (index != json.Length || value._obj == null) throw new FormatException();
                return value;
            }

            private static void SkipWs(string s, ref int i)
            {
                while (i < s.Length && char.IsWhiteSpace(s[i]))
                {
                    i++;
                }
            }

            private static JsonNode ParseValue(string s, ref int i, int depth = 0)
            {
                if (depth > 32) throw new FormatException();
                SkipWs(s, ref i);
                if (i >= s.Length)
                {
                    throw new FormatException("Unexpected end of JSON.");
                }
                char c = s[i];
                if (c == '{') return ParseObject(s, ref i, depth);
                if (c == '[') return ParseArray(s, ref i, depth);
                if (c == '"') return new JsonNode { _str = ParseString(s, ref i) };
                if (c == 't') { i += 4; return new JsonNode { _str = "true" }; }
                if (c == 'f') { i += 5; return new JsonNode { _str = "false" }; }
                if (c == 'n') { i += 4; return new JsonNode(); }
                return ParseNumber(s, ref i);
            }

            private static JsonNode ParseObject(string s, ref int i, int depth)
            {
                i++; // '{'
                var map = new Dictionary<string, JsonNode>(StringComparer.Ordinal);
                SkipWs(s, ref i);
                if (i < s.Length && s[i] == '}')
                {
                    i++;
                    return new JsonNode { _obj = map };
                }
                while (i < s.Length)
                {
                    SkipWs(s, ref i);
                    string key = ParseString(s, ref i);
                    SkipWs(s, ref i);
                    if (i >= s.Length || s[i] != ':') throw new FormatException("Expected ':' in JSON object.");
                    i++;
                    map[key] = ParseValue(s, ref i, depth + 1);
                    SkipWs(s, ref i);
                    if (i < s.Length && s[i] == ',') { i++; continue; }
                    if (i < s.Length && s[i] == '}') { i++; return new JsonNode { _obj = map }; }
                    throw new FormatException("Expected ',' or '}' in JSON object.");
                }
                throw new FormatException("Unterminated JSON object.");
            }

            private static JsonNode ParseArray(string s, ref int i, int depth)
            {
                i++; // '['
                var list = new List<JsonNode>();
                SkipWs(s, ref i);
                if (i < s.Length && s[i] == ']')
                {
                    i++;
                    return new JsonNode { _arr = list };
                }
                while (i < s.Length)
                {
                    list.Add(ParseValue(s, ref i, depth + 1));
                    SkipWs(s, ref i);
                    if (i < s.Length && s[i] == ',') { i++; continue; }
                    if (i < s.Length && s[i] == ']') { i++; return new JsonNode { _arr = list }; }
                    throw new FormatException("Expected ',' or ']' in JSON array.");
                }
                throw new FormatException("Unterminated JSON array.");
            }

            private static string ParseString(string s, ref int i)
            {
                if (i >= s.Length || s[i] != '"') throw new FormatException("Expected '\"' in JSON.");
                i++;
                var sb = new StringBuilder();
                while (i < s.Length)
                {
                    char c = s[i++];
                    if (c == '"') return sb.ToString();
                    if (c == '\\')
                    {
                        if (i >= s.Length) throw new FormatException("Unterminated escape in JSON string.");
                        char esc = s[i++];
                        switch (esc)
                        {
                            case '"': sb.Append('"'); break;
                            case '\\': sb.Append('\\'); break;
                            case '/': sb.Append('/'); break;
                            case 'b': sb.Append('\b'); break;
                            case 'f': sb.Append('\f'); break;
                            case 'n': sb.Append('\n'); break;
                            case 'r': sb.Append('\r'); break;
                            case 't': sb.Append('\t'); break;
                            case 'u':
                                if (i + 4 > s.Length) throw new FormatException("Invalid unicode escape.");
                                int code = int.Parse(s.Substring(i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture);
                                sb.Append((char)code);
                                i += 4;
                                break;
                            default: sb.Append(esc); break;
                        }
                    }
                    else
                    {
                        sb.Append(c);
                    }
                }
                throw new FormatException("Unterminated JSON string.");
            }

            private static JsonNode ParseNumber(string s, ref int i)
            {
                int start = i;
                while (i < s.Length && (char.IsDigit(s[i]) || s[i] == '-' || s[i] == '+' || s[i] == '.' || s[i] == 'e' || s[i] == 'E'))
                {
                    i++;
                }
                if (i == start) throw new FormatException();
                string raw = s.Substring(start, i - start);
                long val;
                if (long.TryParse(raw, NumberStyles.Integer, CultureInfo.InvariantCulture, out val))
                {
                    return new JsonNode { _num = val, _str = raw };
                }
                return new JsonNode { _str = raw };
            }
        }
    }
}

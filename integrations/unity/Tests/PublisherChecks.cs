using System;
using System.IO;
using System.Threading;
using System.Threading.Tasks;
using Ting.Publisher.Editor;

namespace Ting.Publisher.Tests
{
    // Unity -batchmode -quit -executeMethod Ting.Publisher.Tests.PublisherChecks.Run
    // Also compiles alongside TingApiClient.cs with the standalone Mono compiler.
    public static class PublisherChecks
    {
        public static void Run()
        {
            Task.Run(Check).GetAwaiter().GetResult();
        }

        private static async Task Check()
        {
            string folder = Directory.CreateDirectory(Path.Combine(Path.GetTempPath(), Guid.NewGuid().ToString("N"))).FullName;
            try
            {
                if (TingApiClient.ValidateOrigin("https://ting.gg", false).Host != "ting.gg")
                    throw new Exception("Expected official origin.");
                await Reject(() => Task.FromResult(TingApiClient.ValidateOrigin("https://example.invalid", false)));
                var token = CancellationToken.None;
                File.WriteAllText(Path.Combine(folder, "Game.exe"), "fixture");
                Func<Task<TingBuildInventory>> scan = () => TingApiClient.ScanBuildFolderAsync(folder, "", ".", true, null, token);
                var inventory = await scan();
                if (inventory.Executable != "Game.exe" || inventory.Files.Count != 1)
                    throw new Exception("Wrong inventory.");
                foreach (var invalid in new[] { "Other.exe", ".env.local", ".npmrc", "private.KEY", ".git", ".aws", "id_rsa", "id_ed25519", "CONIN$.txt", "更新.dat", ".ting-unpack-incomplete" })
                {
                    var file = Path.Combine(folder, invalid);
                    File.WriteAllText(file, "fixture");
                    await Reject(scan);
                    File.Delete(file);
                }
                File.WriteAllText(Path.Combine(folder, ".assets"), "fixture");
                File.WriteAllText(Path.Combine(folder, "Game.PDB"), "fixture");
                if ((await scan()).Files.Count != 2) throw new Exception("Debug filter or dotfile failed.");
                string nested = Directory.CreateDirectory(Path.Combine(folder, "nested")).FullName;
                File.WriteAllText(Path.Combine(nested, "sign.p12"), "fixture");
                await Reject(scan);
                File.Delete(Path.Combine(nested, "sign.p12"));
                foreach (string platform in new[] { "windows-x64", "linux-x64" })
                    if (TingApiClient.NormalizeTargetPlatform(platform, "") != platform)
                        throw new Exception("Wrong target.");
                foreach (string mac in new[] { "macos-x64", "macos-arm64" })
                    await Reject(() => Task.Run(() => TingApiClient.NormalizeTargetPlatform(mac, "")));
                var filePath = Path.Combine(folder,"Game.exe");
                // Synthetic thin and universal Mac headers, and 64-bit Linux.
                File.WriteAllBytes(filePath, new byte[] { 0xcf, 0xfa, 0xed, 0xfe, 12, 0, 0, 1 });
                TingApiClient.VerifyArchitecture(filePath, "macos-arm64");
                await Reject(() => Task.Run(() => TingApiClient.VerifyArchitecture(filePath, "macos-x64")));
                File.WriteAllBytes(filePath, new byte[] { 0xca, 0xfe, 0xba, 0xbe, 0, 0, 0, 1, 1, 0, 0, 7 });
                TingApiClient.VerifyArchitecture(filePath, "macos-x64");
                byte[] elf = new byte[20];
                Array.Copy(new byte[] { 127, 69, 76, 70, 2, 1 }, elf, 6);
                elf[18] = 62;
                File.WriteAllBytes(filePath, elf);
                TingApiClient.VerifyArchitecture(filePath, "linux-x64");
                File.WriteAllText(filePath, "#!/bin/sh\n");
                TingApiClient.VerifyArchitecture(filePath, "linux-x64");
                File.WriteAllText(filePath, "#!bad\n");
                await Reject(() => Task.Run(() => TingApiClient.VerifyArchitecture(filePath, "linux-x64")));
                byte[] pe = new byte[128];
                pe[0] = 77;
                pe[1] = 90;
                pe[60] = 64;
                Array.Copy(new byte[] { 80, 69, 0, 0, 100, 134 }, 0, pe, 64, 6);
                File.WriteAllBytes(filePath, pe);
                TingApiClient.VerifyArchitecture(filePath, "windows-x64");
                pe[68] = 0x64;
                pe[69] = 0xaa;
                File.WriteAllBytes(filePath, pe);
                await Reject(() => Task.Run(() => TingApiClient.VerifyArchitecture(filePath, "windows-x64")));

                var cts = new CancellationTokenSource();
                cts.Cancel();
                try
                {
                    await TingApiClient.ScanBuildFolderAsync(folder, "", ".", true, null, cts.Token);
                    throw new Exception("Expected cancellation.");
                }
                catch (OperationCanceledException) { }
                Console.WriteLine("Ting Publisher offline checks passed.");
            }
            finally
            {
                Directory.Delete(folder, true);
            }
        }

        private static async Task Reject(Func<Task> run)
        {
            try { await run(); }
            catch (InvalidDataException) { return; }
            catch (ArgumentException) { return; }
            throw new Exception("Expected local rejection.");
        }
    }
}

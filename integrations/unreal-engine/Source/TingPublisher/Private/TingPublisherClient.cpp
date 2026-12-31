#include "TingPublisherClient.h"

#include "Async/Async.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformFileManager.h"
#include "Misc/Guid.h"
#include "Misc/ConfigCacheIni.h"
#include "Misc/Paths.h"
#include "Policies/CondensedJsonPrintPolicy.h"
#include "TingPublisherText.h"
#if PLATFORM_WINDOWS
#include "Windows/WindowsHWrapper.h"
#endif
THIRD_PARTY_INCLUDES_START
// The editor shared precompiled header declares a global UI namespace.
#pragma push_macro("UI")
#undef UI
#define UI TingOpenSSLUI
#include <openssl/evp.h>
#pragma pop_macro("UI")
#include <curl/curl.h>
THIRD_PARTY_INCLUDES_END
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"
#include "Serialization/JsonWriter.h"

#if PLATFORM_WINDOWS
#include "Windows/AllowWindowsPlatformTypes.h"
#include <fileapi.h>
#include "Windows/HideWindowsPlatformTypes.h"
#else
#include <sys/stat.h>
#endif

namespace
{
    constexpr int32 MaxPollAttempts = 1800;
    constexpr float PollDelaySeconds = 2.0f;

    // The editor's platform HTTP backends do not share a redirect switch. Set
    // policy on this request only, before handing it any credentials or bytes.
    struct FTingResponse
    {
        TArray<uint8> Bytes;
        int32 Limit = 0;
        int32 HeadersLeft = 65536;
        int32 RetrySeconds = 5;
        int32 Code = 0;

        static size_t Write(char* Data, size_t Size, size_t Count, void* Context)
        {
            auto& Out = *static_cast<FTingResponse*>(Context);
            if (Size != 1 || Count > static_cast<size_t>(Out.Limit - Out.Bytes.Num())) return 0;
            Out.Bytes.Append(reinterpret_cast<const uint8*>(Data), static_cast<int32>(Count));
            return Count;
        }

        static size_t Header(char* Data, size_t Size, size_t Count, void* Context)
        {
            auto& Out = *static_cast<FTingResponse*>(Context);
            if (Size != 1 || Count > static_cast<size_t>(Out.HeadersLeft)) return 0;
            Out.HeadersLeft -= static_cast<int32>(Count);
            if (Count > 12 && Count <= 32 && FCStringAnsi::Strnicmp(Data, "Retry-After:", 12) == 0)
            {
                int32 Seconds = 0;
                size_t Index = 12;
                while (Index < Count && (Data[Index] == ' ' || Data[Index] == '\t')) ++Index;
                while (Index < Count && Data[Index] >= '0' && Data[Index] <= '9')
                {
                    Seconds = FMath::Min(60, Seconds * 10 + (Data[Index++] - '0'));
                }
                if (Seconds > 0) Out.RetrySeconds = Seconds;
            }
            return Count;
        }

        static int Cancelled(void* Context, curl_off_t, curl_off_t, curl_off_t, curl_off_t)
        {
            return *static_cast<const FThreadSafeBool*>(Context) ? 1 : 0;
        }
    };

    void Transfer(const char* Url, const char* Verb, const char* ApiHeader, const char* CaFile,
        const TArray<uint8>& Payload, FThreadSafeBool& Stop, FTingResponse& Response)
    {
        if (Stop) return;
        CURL* Handle = curl_easy_init();
        if (!Handle) return;
        const bool bApi = ApiHeader != nullptr;
        Response.Limit = bApi ? 4194304 : 65536;
        curl_slist* Headers = curl_slist_append(nullptr, bApi ? "Content-Type: application/json" : "Content-Type: application/octet-stream");
        bool bReady = Headers != nullptr;
        if (bReady && bApi)
        {
            if (auto* Next = curl_slist_append(Headers, ApiHeader)) Headers = Next;
            else bReady = false;
        }
        auto Set = [&](CURLoption Option, auto Value)
        {
            if (bReady) bReady = curl_easy_setopt(Handle, Option, Value) == CURLE_OK;
        };
        Set(CURLOPT_URL, Url);
        Set(CURLOPT_CUSTOMREQUEST, Verb);
        Set(CURLOPT_HTTPHEADER, Headers);
        Set(CURLOPT_FOLLOWLOCATION, 0L);
        Set(CURLOPT_SSL_VERIFYPEER, 1L);
        Set(CURLOPT_SSL_VERIFYHOST, 2L);
        if (*CaFile) Set(CURLOPT_CAINFO, CaFile);
        Set(CURLOPT_NOSIGNAL, 1L);
        Set(CURLOPT_CONNECTTIMEOUT, 15L);
        Set(CURLOPT_TIMEOUT, bApi ? 45L : 300L);
        Set(CURLOPT_WRITEFUNCTION, &FTingResponse::Write);
        Set(CURLOPT_WRITEDATA, &Response);
        Set(CURLOPT_HEADERFUNCTION, &FTingResponse::Header);
        Set(CURLOPT_HEADERDATA, &Response);
        Set(CURLOPT_XFERINFOFUNCTION, &FTingResponse::Cancelled);
        Set(CURLOPT_XFERINFODATA, &Stop);
        Set(CURLOPT_NOPROGRESS, 0L);
        if (Payload.Num() || !bApi)
        {
            Set(CURLOPT_POSTFIELDSIZE_LARGE, static_cast<curl_off_t>(Payload.Num()));
            Set(CURLOPT_POSTFIELDS, Payload.Num() ? reinterpret_cast<const char*>(Payload.GetData()) : "");
        }
        long Status = 0;
        if (bReady && !Stop && curl_easy_perform(Handle) == CURLE_OK
            && curl_easy_getinfo(Handle, CURLINFO_RESPONSE_CODE, &Status) == CURLE_OK
            && (Status < 300 || Status >= 400))
        {
            Response.Code = static_cast<int32>(Status);
        }
        curl_easy_cleanup(Handle);
        curl_slist_free_all(Headers);
    }

    // Initialize the editor module's libcurl once on the game thread. Do not
    // change global HTTP, certificate or proxy settings for other projects.
    struct FTingCurlRuntime
    {
        bool bReady = curl_global_init(CURL_GLOBAL_DEFAULT) == CURLE_OK;
        ~FTingCurlRuntime() { if (bReady) curl_global_cleanup(); }
    };

    void SendBounded(const FString& Url, const FString& Method, const FString& Token,
        TArray<uint8>&& Body, TSharedRef<FThreadSafeBool, ESPMode::ThreadSafe> Stop,
        TFunction<void(const FTingResponse&)> Complete)
    {
        static const FTingCurlRuntime Runtime;
        const bool bApi = Method != TEXT("PUT");
        if (!Runtime.bReady || !Url.StartsWith(TEXT("https://")) || bApi == Token.IsEmpty()
            || (bApi && !Url.StartsWith(TEXT("https://ting.gg/api/"), ESearchCase::CaseSensitive)))
        {
            Complete(FTingResponse());
            return;
        }
        FString Ca = FPaths::ConvertRelativePathToFull(FPaths::EngineContentDir() / TEXT("Certificates/ThirdParty/cacert.pem"));
        if (!FPaths::FileExists(Ca)) Ca.Reset();
        const FString Auth = bApi ? TEXT("Authorization: Bearer ") + Token : FString();
        Async(EAsyncExecution::ThreadPool, [Url, Method, Auth, Ca, Stop, Payload = MoveTemp(Body), Complete = MoveTemp(Complete)]() mutable
        {
            FTingResponse Result;
            Transfer(TCHAR_TO_UTF8(*Url), TCHAR_TO_UTF8(*Method), Auth.IsEmpty() ? nullptr : TCHAR_TO_UTF8(*Auth),
                TCHAR_TO_UTF8(*Ca), Payload, Stop.Get(), Result);
            AsyncTask(ENamedThreads::GameThread, [Stop, Result = MoveTemp(Result), Complete = MoveTemp(Complete)]()
            {
                if (!*Stop) Complete(Result);
            });
        });
    }

    class FTingDigest
    {
        EVP_MD_CTX* Context = EVP_MD_CTX_new();
        bool bValid = Context && EVP_DigestInit_ex(Context, EVP_sha256(), nullptr) == 1;
    public:
        ~FTingDigest() { EVP_MD_CTX_free(Context); }
        void Update(const uint8* Data, uint32 Count)
        {
            bValid = bValid && EVP_DigestUpdate(Context, Data, Count) == 1;
        }
        bool Finalize(uint8* Out)
        {
            unsigned int Length = 0;
            return bValid && EVP_DigestFinal_ex(Context, Out, &Length) == 1 && Length == 32;
        }
    };

    bool ValidId(const FString& Id)
    {
        FGuid Value;
        return FGuid::ParseExact(Id, EGuidFormats::DigitsWithHyphens, Value) && Value.IsValid();
    }

    bool PortablePath(const FString& Path)
    {
        if (Path.IsEmpty() || Path.Len() > 240 || Path.StartsWith(TEXT(".ting-unpack-incomplete"))) return false;
        for (TCHAR Ch : Path)
        {
            if (Ch < 32 || Ch > 126 || FCString::Strchr(TEXT("<>:\"\\|?*"), Ch)) return false;
        }
        TArray<FString> Parts;
        Path.ParseIntoArray(Parts, TEXT("/"), false);
        for (const auto& Part : Parts)
        {
            if (Part.IsEmpty() || FTingPublisherClient::IsPrivateName(Part) || Part.EndsWith(TEXT(".")) || Part.EndsWith(TEXT(" "))) return false;
            int32 Dot;
            const FString Stem = (Part.FindChar(TEXT('.'), Dot) ? Part.Left(Dot) : Part).TrimEnd().ToUpper();
            if (Stem == TEXT("CON") || Stem == TEXT("PRN") || Stem == TEXT("AUX") || Stem == TEXT("NUL") ||
                Stem == TEXT("CONIN$") || Stem == TEXT("CONOUT$") ||
                (Stem.Len() == 4 && (Stem.StartsWith(TEXT("COM")) || Stem.StartsWith(TEXT("LPT"))) &&
                 Stem[3] >= '1' && Stem[3] <= '9')) return false;
        }
        return true;
    }

    bool RegularEntry(const FString& Path, bool bDirectory)
    {
#if PLATFORM_WINDOWS
        const DWORD Attrs = GetFileAttributesW(*Path);
        return Attrs != INVALID_FILE_ATTRIBUTES && !(Attrs & FILE_ATTRIBUTE_REPARSE_POINT)
            && ((Attrs & FILE_ATTRIBUTE_DIRECTORY) != 0) == bDirectory;
#else
        struct stat Info;
        return lstat(TCHAR_TO_UTF8(*Path), &Info) == 0 && (bDirectory ? S_ISDIR(Info.st_mode) : S_ISREG(Info.st_mode));
#endif
    }

    bool CheckParents(FString Directory)
    {
        while (!Directory.IsEmpty() && Directory.Len() > 1 && !Directory.EndsWith(TEXT(":")))
        {
            if (FTingPublisherClient::IsPrivateName(FPaths::GetCleanFilename(Directory)) || !RegularEntry(Directory, true)) return false;
            FString Parent = FPaths::GetPath(Directory);
            if (Parent == Directory) return false;
            Directory = Parent;
        }
        return true;
    }

    bool MatchesTarget(const FString& Platform, const FString& Path)
    {
        if (!PortablePath(Path)) return false;
        if (Platform == TEXT("windows-x64")) return Path.EndsWith(TEXT(".exe"));
        if (Platform == TEXT("macos-arm64") || Platform == TEXT("macos-x64")) return Path.Contains(TEXT(".app/Contents/MacOS/"), ESearchCase::CaseSensitive);
        return Platform == TEXT("linux-x64") && (Path.EndsWith(TEXT(".sh")) || Path.EndsWith(TEXT(".x86_64")) || FPaths::GetExtension(Path).IsEmpty());
    }

    // Check the selected desktop binary without loading it. Linux shell
    // launchers still require a human check of their packaged target.
    bool BinaryMatchesTarget(IFileHandle& Input, const FString& Platform)
    {
        uint8 Header[256];
        const int64 Size = Input.Size();
        const int32 Bytes = static_cast<int32>(FMath::Min<int64>(Size, 256));
        if (Bytes < 4 || !Input.Read(Header, Bytes)) return false;
        if (Platform == TEXT("linux-x64") && Header[0] == '#' && Header[1] == '!')
        {
            int32 First = 2;
            while (First < Bytes && (Header[First] == ' ' || Header[First] == '\t')) ++First;
            int32 End = First;
            while (End < Bytes && Header[End] != '\n')
            {
                if (Header[End] == 0 || Header[End] == '\r') return false;
                ++End;
            }
            return (End < Bytes || Bytes < 256) && End > First + 1 && Header[First] == '/';
        }
        if (Size < (Platform == TEXT("linux-x64") ? 20 : 64)) return false;
        auto Read32 = [](const uint8* Data, bool bBig)
        {
            uint32 Result = 0;
            for (int32 i = 0; i < 4; ++i) Result = (Result << 8) | Data[bBig ? i : 3 - i];
            return Result;
        };
        if (Platform == TEXT("windows-x64"))
        {
            const uint32 Offset = Read32(Header + 60, false);
            uint8 Signature[6];
            return Header[0] == 'M' && Header[1] == 'Z' && Offset >= 64 && Offset <= 65536 - 6 && Offset <= Size - 6
                && Input.Seek(Offset) && Input.Read(Signature, 6) && Read32(Signature, false) == 0x4550
                && Signature[4] == 0x64 && Signature[5] == 0x86;
        }
        if (Platform == TEXT("linux-x64"))
        {
            return Read32(Header, true) == 0x7f454c46 && Header[4] == 2 && Header[5] == 1
                && Header[18] == 62 && Header[19] == 0;
        }
        const uint32 Cpu = Platform == TEXT("macos-x64") ? 0x01000007u : 0x0100000cu;
        if (Read32(Header, false) == 0xfeedfacfu) return Read32(Header + 4, false) == Cpu;
        const uint32 Magic = Read32(Header, true);
        const uint32 Count = Read32(Header + 4, true);
        if ((Magic != 0xcafebabeu && Magic != 0xcafebabfu) || Count > 64) return false;
        const int64 Stride = Magic == 0xcafebabeu ? 20 : 32;
        for (uint32 i = 0; i < Count; ++i)
        {
            uint8 Entry[4];
            if (!Input.Seek(8 + Stride * i) || !Input.Read(Entry, 4)) return false;
            if (Read32(Entry, true) == Cpu) return true;
        }
        return false;
    }

    int32 Utf16Units(const FString& Value)
    {
        int32 Count = 0;
        for (TCHAR Ch : Value) Count += static_cast<uint32>(Ch) > 65535u ? 2 : 1;
        return Count;
    }

    // Check all entries and the signed manifest budget before reading file contents.
    bool CollectInventory(const FString& Root, TArray<FString>& Files, const FThreadSafeBool& Stop)
    {
        if (!CheckParents(Root)) return false;
        IPlatformFile& Disk = FPlatformFileManager::Get().GetPlatformFile();
        TArray<FString> Pending = { Root };
        TSet<FString> Seen;
        // Default delivery URL with two UUIDs. The row already includes the quotes.
        constexpr int64 DeliveryUrlBytes = 113;
        int64 Budget = 512;
        int64 Total = 0;
        while (Pending.Num())
        {
            const FString Dir = Pending.Pop();
            bool bValid = true;
            const bool bRead = Disk.IterateDirectory(*Dir, [&](const TCHAR* Name, bool bDir)
            {
                FString Path(Name);
                FPaths::NormalizeFilename(Path);
                const FString Rel = Path.Mid(Root.Len() + 1);
                const FString Key = Rel.ToLower();
                if (Stop || !Path.StartsWith(Root + TEXT("/"), ESearchCase::CaseSensitive) || !PortablePath(Rel)
                    || Seen.Contains(Key) || Seen.Num() >= 10000 || !RegularEntry(Path, bDir))
                {
                    bValid = false;
                    return false;
                }
                Seen.Add(Key);
                if (bDir) Pending.Add(Path);
                else
                {
                    const int64 Size = Disk.FileSize(Name);
                    if (Size < 0 || Size > 150000000000LL - Total) { bValid = false; return false; }
                    Total += Size;
                    Budget += FCString::Strlen(TEXT("{\"path\":\"\",\"size\":,\"sha256\":\"\",\"url\":\"\"}"))
                        + Rel.Len() + FString::Printf(TEXT("%lld"), Size).Len() + 64 + DeliveryUrlBytes + 1;
                    if (4 * ((Budget + 2) / 3) + 1024 >= 4194304) { bValid = false; return false; }
                    Files.Add(Path);
                }
                return true;
            });
            if (!bRead || !bValid) return false;
        }
        return Files.Num() > 0;
    }

    FString DigestToLowerHex(const uint8* Bytes, int32 Count)
    {
        return BytesToHex(Bytes, Count).ToLower();
    }

    FString ResolveWorkingDir(const TArray<FTingBuildFileEntry>& Files, const FString& ConfiguredWorkingDir)
    {
        FString Dir = ConfiguredWorkingDir.TrimStartAndEnd().Replace(TEXT("\\"), TEXT("/"));
        while (Dir.StartsWith(TEXT("/")))
        {
            Dir.RightChopInline(1);
        }
        while (Dir.EndsWith(TEXT("/")))
        {
            Dir.LeftChopInline(1);
        }
        if (Dir.IsEmpty() || Dir == TEXT("."))
        {
            return TEXT(".");
        }

        const FString Prefix = Dir + TEXT("/");
        for (const FTingBuildFileEntry& Entry : Files)
        {
            if (Entry.Path.StartsWith(Prefix, ESearchCase::CaseSensitive))
            {
                return Dir;
            }
        }
        return FString();
    }
}

FTingPublisherClient::~FTingPublisherClient()
{
    Cancel();
}

bool FTingPublisherClient::IsPrivateName(const FString& Name)
{
    const FString Lower = Name.ToLower();
    static const TSet<FString> Private = {
        TEXT(".env"), TEXT(".git"), TEXT(".hg"), TEXT(".svn"), TEXT(".npmrc"), TEXT(".pypirc"), TEXT(".netrc"), TEXT(".ssh"), TEXT(".aws"),
        TEXT("id_rsa"), TEXT("id_ed25519"), TEXT("id_ecdsa"), TEXT("project.godot"), TEXT("export_presets.cfg"),
        TEXT("editorperprojectusersettings.ini"), TEXT("projectsettings")
    };
    return Private.Contains(Lower) || Lower.StartsWith(TEXT(".env.")) || Lower.EndsWith(TEXT(".key")) ||
        Lower.EndsWith(TEXT(".pfx")) || Lower.EndsWith(TEXT(".p12")) || Lower.EndsWith(TEXT(".uproject"));
}

FString FTingPublisherClient::RecoveryKey(const FString& Game, const FString& Channel, const FString& Platform)
{
    if (!ValidId(Game) || (Channel != TEXT("test") && Channel != TEXT("stable"))
        || (Platform != TEXT("windows-x64") && Platform != TEXT("linux-x64"))) return FString();
    return FString::Printf(TEXT("LastDraft.%s.%s.%s"), *Game.ToLower(), *Channel, *Platform);
}

bool FTingPublisherClient::ValidateOrigin(const FString& RawOrigin, FString& OutNormalizedOrigin, FString& OutError)
{
    FString Trimmed = RawOrigin.TrimStartAndEnd();
    while (Trimmed.EndsWith(TEXT("/")))
    {
        Trimmed.LeftChopInline(1);
    }

    if (Trimmed.IsEmpty())
    {
        OutError = TEXT("API origin must not be empty.");
        return false;
    }

    const int32 SchemeSep = Trimmed.Find(TEXT("://"));
    if (SchemeSep == INDEX_NONE)
    {
        OutError = TEXT("API origin must include scheme (https://ting.gg).");
        return false;
    }

    const FString Scheme = Trimmed.Left(SchemeSep).ToLower();
    const FString Rest = Trimmed.Mid(SchemeSep + 3);
    if (Rest.IsEmpty() || Rest.Contains(TEXT("/")) || Rest.Contains(TEXT("?")) || Rest.Contains(TEXT("#")) || Rest.Contains(TEXT("@")))
    {
        OutError = TEXT("API origin must be a base origin without path, query, fragment, or userinfo.");
        return false;
    }

    if (Scheme == TEXT("https") && Rest == TEXT("ting.gg"))
    {
        OutNormalizedOrigin = TEXT("https://ting.gg");
        return true;
    }

    OutError = TEXT("Ting.gg Publisher v1 requires HTTPS. Refusing non-HTTPS origin.");
    return false;
}

bool FTingPublisherClient::ValidateToken(const FString& RawToken, FString& OutToken, FString& OutError)
{
    const FString Trimmed = RawToken.TrimStartAndEnd();
    if (Trimmed.IsEmpty())
    {
        OutError = TEXT("Publisher token is empty. Set it in Window -> Ting.gg Publisher (stored in EditorPerProjectUserSettings).");
        return false;
    }
    if (Trimmed.Len() != 52 || !Trimmed.StartsWith(TEXT("ting_pub_"), ESearchCase::CaseSensitive))
    {
        OutError = TEXT("Publisher token must start with 'ting_pub_'.");
        return false;
    }
    for (int32 i = 0; i < Trimmed.Len(); ++i)
    {
        if (Trimmed[i] > 127 || !(FChar::IsAlnum(Trimmed[i]) || Trimmed[i] == TEXT('_') || Trimmed[i] == TEXT('-')))
        {
            OutError = TEXT("Publisher token contains invalid whitespace or control characters.");
            return false;
        }
    }
    OutToken = Trimmed;
    return true;
}

bool FTingPublisherClient::IsValidSignedR2Url(const FString& RawUrl)
{
    if (!RawUrl.StartsWith(TEXT("https://"), ESearchCase::CaseSensitive) || RawUrl.Len() > 8192
        || RawUrl.Contains(TEXT("@")) || RawUrl.Contains(TEXT("#")) || RawUrl.Contains(TEXT("\\"))) return false;
    for (TCHAR Ch : RawUrl) if (Ch <= 32 || Ch >= 127) return false;
    return RawUrl.Find(TEXT("/"), ESearchCase::CaseSensitive, ESearchDir::FromStart, 8) > 8;
}

FString FTingPublisherClient::DeriveDeterministicUuidV4(const FString& Seed)
{
    FTCHARToUTF8 Utf8(*Seed);
    FTingDigest Sha;
    Sha.Update(reinterpret_cast<const uint8*>(Utf8.Get()), static_cast<uint32>(Utf8.Length()));
    uint8 Digest[32];
    if (!Sha.Finalize(Digest)) return FString();

    Digest[6] = static_cast<uint8>((Digest[6] & 0x0F) | 0x40);
    Digest[8] = static_cast<uint8>((Digest[8] & 0x3F) | 0x80);

    const FString Hex = DigestToLowerHex(Digest, 16);
    return FString::Printf(TEXT("%s-%s-%s-%s-%s"),
        *Hex.Mid(0, 8),
        *Hex.Mid(8, 4),
        *Hex.Mid(12, 4),
        *Hex.Mid(16, 4),
        *Hex.Mid(20, 12));
}

FString FTingPublisherClient::NormalizeReleaseName(const FString& Raw)
{
    FString Cleaned;
    Cleaned.Reserve(Raw.Len());
    for (TCHAR Ch : Raw)
    {
        if (Ch >= 0x20 && Ch != 0x7F)
        {
            Cleaned.AppendChar(Ch);
        }
    }
    Cleaned = Cleaned.TrimStartAndEnd();
    return Cleaned;
}

FString FTingPublisherClient::NormalizeReleaseNotes(const FString& Raw)
{
    FString Normalized = Raw.Replace(TEXT("\r\n"), TEXT("\n"));
    FString Cleaned;
    Cleaned.Reserve(Normalized.Len());
    for (TCHAR Ch : Normalized)
    {
        if (Ch == TEXT('\n') || (Ch >= 0x20 && Ch != 0x7F))
        {
            Cleaned.AppendChar(Ch);
        }
    }
    Cleaned = Cleaned.TrimStartAndEnd();
    return Cleaned;
}

void FTingPublisherClient::StartPublish(
    const FTingPublishParams& InParams,
    FTingOnProgress InOnProgress,
    FTingOnLog InOnLog,
    FTingOnComplete InOnComplete)
{
    if (bStarted)
    {
        return;
    }

    bStarted = true;
    Params = InParams;
    OnProgress = MoveTemp(InOnProgress);
    OnLog = MoveTemp(InOnLog);
    OnComplete = MoveTemp(InOnComplete);
    bCancelled = false;
    bRunning = true;
    CurrentFileIndex = 0;
    UploadedFiles = 0;
    ReusedFiles = 0;

    FString Error;
    if (!ValidateOrigin(Params.ApiOrigin, NormalizedOrigin, Error))
    {
        Fail(Error);
        return;
    }
    if (!ValidateToken(Params.PublisherToken, NormalizedToken, Error))
    {
        Fail(Error);
        return;
    }

    FGuid ParsedGame;
    if (!FGuid::ParseExact(Params.GameId.TrimStartAndEnd(), EGuidFormats::DigitsWithHyphens, ParsedGame) || !ParsedGame.IsValid())
    {
        Fail(TEXT("Game ID must be a valid UUID."));
        return;
    }
    Params.GameId = ParsedGame.ToString(EGuidFormats::DigitsWithHyphensLower);
    Params.Channel = Params.Channel.TrimStartAndEnd().ToLower();
    if (Params.Channel != TEXT("test") && Params.Channel != TEXT("stable"))
    {
        Fail(TEXT("Channel must be 'test' or 'stable'."));
        return;
    }

    Deadline = FPlatformTime::Seconds() + 86400.0;
    const FString Name = NormalizeReleaseName(Params.ReleaseName);
    if (Utf16Units(Name) > 120 || (!Params.ReleaseName.IsEmpty() && Name.IsEmpty()) || Utf16Units(NormalizeReleaseNotes(Params.ReleaseNotes)) > 2000)
    {
        Fail(TEXT("Metadata"));
        return;
    }
    if (Params.Platform.StartsWith(TEXT("macos-"))) { Fail(TEXT("MacSoon")); return; }
    FPaths::NormalizeDirectoryName(Params.BuildDirectory);
    if (FPaths::IsRelative(Params.BuildDirectory) || !MatchesTarget(Params.Platform, Params.ExecutableRelativePath)
        || (Params.WorkingDirectory != TEXT(".") && !PortablePath(Params.WorkingDirectory)))
    {
        Fail(TEXT("Inventory"));
        return;
    }
    TWeakPtr<FTingPublisherClient> WeakSelf = AsShared();
    Watchdog = FTSTicker::GetCoreTicker().AddTicker(FTickerDelegate::CreateLambda([WeakSelf](float)
    {
        auto Self = WeakSelf.Pin();
        if (!Self || !Self->bRunning) return false;
        if (FPlatformTime::Seconds() < Self->Deadline) return true;
        Self->Watchdog.Reset();
        Self->Cancel();
        return false;
    }), 1.0f);
    BeginScanAsync();
}

void FTingPublisherClient::Cancel()
{
    bCancelled = true;
    *ScanStopped = true;
    if (Watchdog.IsValid())
    {
        FTSTicker::GetCoreTicker().RemoveTicker(Watchdog);
        Watchdog.Reset();
    }
    if (TickerHandle.IsValid())
    {
        FTSTicker::GetCoreTicker().RemoveTicker(TickerHandle);
        TickerHandle.Reset();
    }
    if (bRunning) Fail(TEXT("Cancelled"));
}

void FTingPublisherClient::BeginScanAsync()
{
    EmitProgress(TEXT("Scanning"), TEXT("Scanning packaged build directory..."), 0.05f);

    TWeakPtr<FTingPublisherClient> WeakSelf = AsShared();
    FString RootDir = FPaths::ConvertRelativePathToFull(Params.BuildDirectory);
    FPaths::NormalizeDirectoryName(RootDir);
    const FString PlatformId = Params.Platform;
    const FString ConfiguredExe = Params.ExecutableRelativePath;
    const FString ConfiguredWorkDir = Params.WorkingDirectory;

    Async(EAsyncExecution::ThreadPool, [WeakSelf, RootDir, ConfiguredExe, ConfiguredWorkDir, PlatformId, Stop = ScanStopped]()
    {
        IPlatformFile& PlatformFile = FPlatformFileManager::Get().GetPlatformFile();
        if (!PlatformFile.DirectoryExists(*RootDir))
        {
            AsyncTask(ENamedThreads::GameThread, [WeakSelf, RootDir]()
            {
                if (TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin())
                {
                    Self->OnScanCompleted(false, FTingBuildInventory(), FString::Printf(TEXT("Packaged build folder not found: %s"), *RootDir));
                }
            });
            return;
        }

        TArray<FString> FoundFiles;
        auto Invalid = [WeakSelf]()
        {
            AsyncTask(ENamedThreads::GameThread, [WeakSelf]()
            {
                if (auto Self = WeakSelf.Pin()) Self->Fail(TEXT("Inventory"));
            });
        };
        if (!CollectInventory(RootDir, FoundFiles, *Stop)) { Invalid(); return; }

        FString NormalizedRoot = RootDir;
        FPaths::NormalizeDirectoryName(NormalizedRoot);
        if (!NormalizedRoot.EndsWith(TEXT("/")))
        {
            NormalizedRoot += TEXT("/");
        }

        FTingBuildInventory BuiltInventory;
        TArray<uint8> ReadBuffer;
        ReadBuffer.SetNumUninitialized(64 * 1024);

        for (const FString& FullPath : FoundFiles)
        {
            if (*Stop) return;
            const FFileStatData Stat = PlatformFile.GetStatData(*FullPath);
            if (!Stat.bIsValid || !RegularEntry(FullPath, false) || !CheckParents(FPaths::GetPath(FullPath))) { Invalid(); return; }
            const FString RelPath = FullPath.Mid(NormalizedRoot.Len());
            TUniquePtr<IFileHandle> Handle(PlatformFile.OpenRead(*FullPath));
            if (!Handle.IsValid())
            {
                AsyncTask(ENamedThreads::GameThread, [WeakSelf, RelPath]()
                {
                    if (TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin())
                    {
                        Self->OnScanCompleted(false, FTingBuildInventory(), FString::Printf(TEXT("Failed to open file: %s"), *RelPath));
                    }
                });
                return;
            }

            if (RelPath == ConfiguredExe && (!BinaryMatchesTarget(*Handle, PlatformId) || !Handle->Seek(0)))
            {
                Invalid();
                return;
            }
            const int64 FileSize = Handle->Size();
            if (FileSize != Stat.FileSize || FileSize < 0 || FileSize > 150000000000LL - BuiltInventory.TotalBytes) { Invalid(); return; }
            FTingDigest Sha;
            int64 Remaining = FileSize;
            while (Remaining > 0)
            {
                if (*Stop) return;
                const int64 ToRead = FMath::Min<int64>(Remaining, ReadBuffer.Num());
                if (!Handle->Read(ReadBuffer.GetData(), ToRead))
                {
                    AsyncTask(ENamedThreads::GameThread, [WeakSelf, RelPath]()
                    {
                        if (TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin())
                        {
                            Self->OnScanCompleted(false, FTingBuildInventory(), FString::Printf(TEXT("Failed reading file: %s"), *RelPath));
                        }
                    });
                    return;
                }
                Sha.Update(ReadBuffer.GetData(), static_cast<uint32>(ToRead));
                Remaining -= ToRead;
            }

            uint8 Digest[32];
            if (!Sha.Finalize(Digest)) { Invalid(); return; }

            FTingBuildFileEntry Entry;
            Entry.Modified = Stat.ModificationTime;
            Entry.Path = RelPath;
            Entry.Size = FileSize;
            Entry.Sha256 = DigestToLowerHex(Digest, 32);
            BuiltInventory.TotalBytes += FileSize;
            BuiltInventory.Files.Add(MoveTemp(Entry));
        }

        BuiltInventory.Files.Sort([](const FTingBuildFileEntry& A, const FTingBuildFileEntry& B)
        {
            return A.Path < B.Path;
        });

        if (BuiltInventory.Files.Num() == 0)
        {
            AsyncTask(ENamedThreads::GameThread, [WeakSelf]()
            {
                if (TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin())
                {
                    Self->OnScanCompleted(false, FTingBuildInventory(), TEXT("Packaged build folder contains no files."));
                }
            });
            return;
        }

        if (BuiltInventory.Files.ContainsByPredicate([&](const FTingBuildFileEntry& Item) { return Item.Path == ConfiguredExe; })) BuiltInventory.Executable = ConfiguredExe;
        if (BuiltInventory.Executable.IsEmpty())
        {
            AsyncTask(ENamedThreads::GameThread, [WeakSelf]()
            {
                if (TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin())
                {
                    Self->OnScanCompleted(false, FTingBuildInventory(), TEXT("Could not locate executable in packaged build folder. Set Executable Relative Path explicitly."));
                }
            });
            return;
        }

        BuiltInventory.WorkingDirectory = ResolveWorkingDir(BuiltInventory.Files, ConfiguredWorkDir);
        if (BuiltInventory.WorkingDirectory.IsEmpty())
        {
            AsyncTask(ENamedThreads::GameThread, [WeakSelf]()
            {
                if (TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin())
                {
                    Self->OnScanCompleted(false, FTingBuildInventory(), TEXT("Configured Working Directory does not exist in packaged build."));
                }
            });
            return;
        }

        AsyncTask(ENamedThreads::GameThread, [WeakSelf, BuiltInventory = MoveTemp(BuiltInventory)]() mutable
        {
            if (TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin())
            {
                Self->OnScanCompleted(true, BuiltInventory, FString());
            }
        });
    });
}

void FTingPublisherClient::OnScanCompleted(bool bOk, const FTingBuildInventory& ScannedInventory, const FString& Error)
{
    if (bCancelled)
    {
        Fail(TEXT("Cancelled by user."));
        return;
    }
    if (!bOk)
    {
        Fail(TEXT("Inventory"));
        return;
    }

    Inventory = ScannedInventory;
    EmitLog(FString::Printf(TEXT("Inventory scanned: %d files, %lld bytes, exe='%s'"), Inventory.Files.Num(), Inventory.TotalBytes, *Inventory.Executable));
    CreateDraft();
}

void FTingPublisherClient::CreateDraft()
{
    const FString ReleaseName = NormalizeReleaseName(Params.ReleaseName);
    const FString ReleaseNotes = NormalizeReleaseNotes(Params.ReleaseNotes);
    const FString TargetPlatform = Params.Platform;

    FString Seed = FString::Printf(TEXT("ting-ue5-draft-v1\n%s\n%s\n%s\n%s\n%s\n%s\n%s\n"),
        *Params.GameId,
        *Params.Channel,
        *TargetPlatform,
        *Inventory.Executable,
        *Inventory.WorkingDirectory,
        *ReleaseName,
        *ReleaseNotes);
    for (const FTingBuildFileEntry& Entry : Inventory.Files)
    {
        Seed += FString::Printf(TEXT("%s|%lld|%s\n"), *Entry.Path, Entry.Size, *Entry.Sha256);
    }
    DraftRequestId = DeriveDeterministicUuidV4(Seed);
    if (!ValidId(DraftRequestId)) { Fail(TEXT("Draft")); return; }

    TSharedPtr<FJsonObject> InvObj = MakeShared<FJsonObject>();
    InvObj->SetNumberField(TEXT("version"), 1);
    InvObj->SetStringField(TEXT("executable"), Inventory.Executable);
    InvObj->SetStringField(TEXT("workingDirectory"), Inventory.WorkingDirectory);

    TArray<TSharedPtr<FJsonValue>> FileValues;
    FileValues.Reserve(Inventory.Files.Num());
    for (const FTingBuildFileEntry& Entry : Inventory.Files)
    {
        TSharedPtr<FJsonObject> FileObj = MakeShared<FJsonObject>();
        FileObj->SetStringField(TEXT("path"), Entry.Path);
        FileObj->SetNumberField(TEXT("size"), static_cast<double>(Entry.Size));
        FileObj->SetStringField(TEXT("sha256"), Entry.Sha256);
        FileValues.Add(MakeShared<FJsonValueObject>(FileObj));
    }
    InvObj->SetArrayField(TEXT("files"), FileValues);

    TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
    Body->SetStringField(TEXT("game"), Params.GameId);
    Body->SetStringField(TEXT("channel"), Params.Channel);
    Body->SetStringField(TEXT("platform"), TargetPlatform);
    Body->SetStringField(TEXT("requestId"), DraftRequestId);
    if (!ReleaseName.IsEmpty())
    {
        Body->SetStringField(TEXT("releaseName"), ReleaseName);
    }
    if (!ReleaseNotes.IsEmpty())
    {
        Body->SetStringField(TEXT("releaseNotes"), ReleaseNotes);
    }
    Body->SetObjectField(TEXT("inventory"), InvObj);

    EmitProgress(TEXT("Creating draft"), TEXT("POST /api/v1/publisher/drafts"), 0.18f);

    TWeakPtr<FTingPublisherClient> WeakSelf = AsShared();
    SendApiJson(TEXT("POST"), TEXT("/api/v1/publisher/drafts"), Body, true, 0,
        [WeakSelf](bool bOk, int32 HttpCode, const TSharedPtr<FJsonObject>& Json, const FString& Error)
        {
            TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
            if (!Self.IsValid()) return;
            if (!bOk || !Json.IsValid())
            {
                Self->Fail(Error);
                return;
            }
            Self->DraftId = Json->GetStringField(TEXT("id"));
            const FString Status = Json->GetStringField(TEXT("status"));
            if (!ValidId(Self->DraftId))
            {
                Self->Fail(TEXT("Draft creation returned no draft id."));
                return;
            }
            Self->EmitLog(FString::Printf(TEXT("Draft %s status=%s"), *Self->DraftId, *Status));
            if (Status == TEXT("open"))
            {
                Self->CurrentFileIndex = 0;
                Self->ProcessNextFile();
            }
            else if (Status == TEXT("sealed"))
            {
                Self->PublishDraft();
            }
            else if (Status == TEXT("published"))
            {
                Self->PublishDraft();
            }
            else
            {
                Self->Fail(FString::Printf(TEXT("Unexpected draft status: %s"), *Status));
            }
        });
}

void FTingPublisherClient::ProcessNextFile()
{
    if (bCancelled)
    {
        Fail(TEXT("Cancelled by user."));
        return;
    }
    if (CurrentFileIndex >= Inventory.Files.Num())
    {
        SealDraft();
        return;
    }

    FilePhase = EFilePhase::AttachInitial;
    CurrentUploadId.Reset();
    CurrentPromotionId.Reset();
    CurrentPartNumber = 1;
    bMeasureRequested = false;
    bUploadReconciled = false;
    bPromotionReconciled = false;
    PollAttempts = 0;

    const FTingBuildFileEntry& Entry = Inventory.Files[CurrentFileIndex];
    const float BaseFrac = 0.20f + 0.70f * (static_cast<float>(CurrentFileIndex) / FMath::Max(1, Inventory.Files.Num()));
    EmitProgress(TEXT("Syncing files"), FString::Printf(TEXT("Checking %d/%d: %s"), CurrentFileIndex + 1, Inventory.Files.Num(), *Entry.Path), BaseFrac);
    AdvanceCurrentFile();
}

void FTingPublisherClient::AdvanceCurrentFile()
{
    if (bCancelled)
    {
        Fail(TEXT("Cancelled by user."));
        return;
    }

    const FTingBuildFileEntry& Entry = Inventory.Files[CurrentFileIndex];
    TWeakPtr<FTingPublisherClient> WeakSelf = AsShared();

    if (FilePhase == EFilePhase::AttachInitial || FilePhase == EFilePhase::AttachFinal)
    {
        const bool bIsFinal = (FilePhase == EFilePhase::AttachFinal);
        TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
        Body->SetStringField(TEXT("game"), Params.GameId);
        Body->SetStringField(TEXT("channel"), Params.Channel);
        Body->SetStringField(TEXT("action"), TEXT("attach"));
        Body->SetStringField(TEXT("path"), Entry.Path);

        SendApiJson(TEXT("POST"), FString::Printf(TEXT("/api/v1/publisher/drafts/%s"), *DraftId), Body, true, 0,
            [WeakSelf, bIsFinal](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

                const FString Status = Json->GetStringField(TEXT("status"));
                const FTingBuildFileEntry& File = Self->Inventory.Files[Self->CurrentFileIndex];

                if (Status == TEXT("attached") || Status == TEXT("empty"))
                {
                    if (bIsFinal)
                    {
                        Self->UploadedFiles++;
                    }
                    else
                    {
                        Self->ReusedFiles++;
                        Self->EmitLog(FString::Printf(TEXT("  [reuse:%s] %s"), *Status, *File.Path));
                    }
                    Self->CurrentFileIndex++;
                    Self->ProcessNextFile();
                    return;
                }
                if (!bIsFinal && Status == TEXT("missing"))
                {
                    Self->EmitLog(FString::Printf(TEXT("  [upload] %s (%lld bytes)"), *File.Path, File.Size));
                    Self->FilePhase = EFilePhase::CreateUpload;
                    Self->AdvanceCurrentFile();
                    return;
                }
                Self->Fail(FString::Printf(TEXT("Unexpected attach status '%s' for %s"), *Status, *File.Path));
            });
        return;
    }

    if (FilePhase == EFilePhase::CreateUpload)
    {
        const FString UploadReqId = DeriveDeterministicUuidV4(FString::Printf(TEXT("ting-ue5-upload-v1\n%s\n%s\n%s\n%s"),
            *DraftRequestId, *Params.GameId, *Params.Channel, *Entry.Sha256));

        TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
        Body->SetStringField(TEXT("game"), Params.GameId);
        Body->SetStringField(TEXT("channel"), Params.Channel);
        Body->SetStringField(TEXT("requestId"), UploadReqId);
        Body->SetNumberField(TEXT("bytes"), static_cast<double>(Entry.Size));
        Body->SetStringField(TEXT("sha256"), Entry.Sha256);

        SendApiJson(TEXT("POST"), TEXT("/api/v1/publisher/uploads"), Body, true, 0,
            [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

                Self->CurrentUploadId = Json->GetStringField(TEXT("id"));
                if (!ValidId(Self->CurrentUploadId)) { Self->Fail(TEXT("Upload intent returned no id.")); return; }
                Self->FilePhase = EFilePhase::GetUploadBeforeStart;
                Self->AdvanceCurrentFile();
            });
        return;
    }

    if (FilePhase == EFilePhase::GetUploadBeforeStart)
    {
        const FString QueryPath = FString::Printf(TEXT("/api/v1/publisher/uploads/%s?game=%s&channel=%s"),
            *CurrentUploadId, *Params.GameId, *Params.Channel);
        SendApiJson(TEXT("GET"), QueryPath, nullptr, true, 0,
            [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

                const FString State = Json->GetStringField(TEXT("state"));
                const auto& File = Self->Inventory.Files[Self->CurrentFileIndex];
                const int64 Unit = 1024LL * 1024LL;
                Self->CurrentPartBytes = FMath::Max<int64>(ChunkSizeBytes, ((File.Size + 10000 * Unit - 1) / (10000 * Unit)) * Unit);
                Self->CurrentPartCount = (File.Size + Self->CurrentPartBytes - 1) / Self->CurrentPartBytes;
                const double Limit = Json->GetNumberField(TEXT("maxActiveGrants"));
                if (File.Size <= 0 || Json->GetNumberField(TEXT("partBytes")) != Self->CurrentPartBytes ||
                    Json->GetNumberField(TEXT("partCount")) != Self->CurrentPartCount ||
                    Json->GetNumberField(TEXT("totalBytes")) != File.Size || Json->GetStringField(TEXT("sha256")) != File.Sha256 ||
                    !(Limit >= 1 && Limit <= 256))
                {
                    Self->Fail(TEXT("Plan"));
                    return;
                }
                Self->CurrentMaxActiveGrants = static_cast<int32>(Limit);

                if (State == TEXT("pending"))
                {
                    Self->FilePhase = EFilePhase::StartUpload;
                    Self->AdvanceCurrentFile();
                }
                else if (State == TEXT("open"))
                {
                    Self->CurrentPartNumber = 1;
                    Self->FilePhase = EFilePhase::WaitGrantFence;
                    Self->AdvanceCurrentFile();
                }
                else if (State == TEXT("measured"))
                {
                    Self->FilePhase = EFilePhase::CreatePromotion;
                    Self->AdvanceCurrentFile();
                }
                else
                {
                    Self->FilePhase = EFilePhase::PollUploadMeasure;
                    Self->AdvanceCurrentFile();
                }
            });
        return;
    }

    if (FilePhase == EFilePhase::StartUpload)
    {
        TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
        Body->SetStringField(TEXT("game"), Params.GameId);
        Body->SetStringField(TEXT("channel"), Params.Channel);
        Body->SetStringField(TEXT("action"), TEXT("start"));

        SendApiJson(TEXT("POST"), FString::Printf(TEXT("/api/v1/publisher/uploads/%s"), *CurrentUploadId), Body, false, 0,
            [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

                const FString Status = Json->GetStringField(TEXT("status"));
                if (Status != TEXT("open"))
                {
                    Self->Fail(FString::Printf(TEXT("Upload start returned unexpected status: %s"), *Status));
                    return;
                }
                Self->CurrentPartNumber = 1;
                Self->FilePhase = EFilePhase::WaitGrantFence;
                Self->AdvanceCurrentFile();
            });
        return;
    }

    if (FilePhase == EFilePhase::WaitGrantFence)
    {
        const FString QueryPath = FString::Printf(TEXT("/api/v1/publisher/uploads/%s?game=%s&channel=%s"),
            *CurrentUploadId, *Params.GameId, *Params.Channel);
        SendApiJson(TEXT("GET"), QueryPath, nullptr, true, 0,
            [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

                const TArray<TSharedPtr<FJsonValue>>* Fences = nullptr;
                if (Json->GetStringField(TEXT("state")) != TEXT("open") || !Json->TryGetArrayField(TEXT("activeGrantFences"), Fences) || !Fences)
                {
                    Self->Fail(TEXT("Plan"));
                    return;
                }
                bool bBlocked = false;
                {
                    if (Fences->Num() >= Self->CurrentMaxActiveGrants)
                    {
                        bBlocked = true;
                    }
                    else
                    {
                        for (const TSharedPtr<FJsonValue>& Item : *Fences)
                        {
                            const TSharedPtr<FJsonObject> Obj = Item->AsObject();
                            if (Obj.IsValid() && Obj->GetNumberField(TEXT("partNumber")) == Self->CurrentPartNumber)
                            {
                                bBlocked = true;
                                break;
                            }
                        }
                    }
                }

                if (bBlocked)
                {
                    if (++Self->PollAttempts > MaxPollAttempts)
                    {
                        Self->Fail(TEXT("Timed out waiting for active upload grant fence."));
                        return;
                    }
                    Self->ScheduleDelayed(PollDelaySeconds, [WeakSelf]()
                    {
                        if (TSharedPtr<FTingPublisherClient> S = WeakSelf.Pin())
                        {
                            S->AdvanceCurrentFile();
                        }
                    });
                    return;
                }

                Self->FilePhase = EFilePhase::RequestGrant;
                Self->AdvanceCurrentFile();
            });
        return;
    }

    if (FilePhase == EFilePhase::RequestGrant)
    {
        TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
        Body->SetStringField(TEXT("game"), Params.GameId);
        Body->SetStringField(TEXT("channel"), Params.Channel);
        Body->SetStringField(TEXT("action"), TEXT("grant"));
        Body->SetNumberField(TEXT("part"), static_cast<double>(CurrentPartNumber));

        SendApiJson(TEXT("POST"), FString::Printf(TEXT("/api/v1/publisher/uploads/%s"), *CurrentUploadId), Body, false, 0,
            [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

                const FString Status = Json->GetStringField(TEXT("status"));
                const FString SignedUrl = Json->GetStringField(TEXT("url"));
                const double ExpectedBytes = Json->GetNumberField(TEXT("expectedBytes"));
                if (Status != TEXT("issued") || !IsValidSignedR2Url(SignedUrl))
                {
                    Self->Fail(TEXT("Invalid or insecure upload part grant response."));
                    return;
                }

                const FTingBuildFileEntry& File = Self->Inventory.Files[Self->CurrentFileIndex];
                const FString FullFilePath = FPaths::Combine(Self->Params.BuildDirectory, File.Path);
                const int64 Offset = (Self->CurrentPartNumber - 1) * Self->CurrentPartBytes;

                if (Offset < 0 || Offset >= File.Size || ExpectedBytes != FMath::Min<int64>(Self->CurrentPartBytes, File.Size - Offset)
                    || Json->GetNumberField(TEXT("partNumber")) != Self->CurrentPartNumber)
                {
                    Self->Fail(TEXT("Plan"));
                    return;
                }
                Async(EAsyncExecution::ThreadPool, [WeakSelf, FullFilePath, File, SignedUrl, Offset, ExpectedBytes = static_cast<int64>(ExpectedBytes)]()
                {
                    TArray<uint8> PartBytes;
                    PartBytes.SetNumUninitialized(static_cast<int32>(ExpectedBytes));
                    auto& Disk = FPlatformFileManager::Get().GetPlatformFile();
                    bool bValid = CheckParents(FPaths::GetPath(FullFilePath)) && RegularEntry(FullFilePath, false)
                        && Disk.GetStatData(*FullFilePath).ModificationTime == File.Modified;
                    TUniquePtr<IFileHandle> Handle(bValid ? Disk.OpenRead(*FullFilePath) : nullptr);
                    bValid = Handle && Handle->Size() == File.Size && Handle->Seek(Offset)
                        && Handle->Read(PartBytes.GetData(), ExpectedBytes)
                        && Disk.GetStatData(*FullFilePath).ModificationTime == File.Modified;
                    AsyncTask(ENamedThreads::GameThread, [WeakSelf, SignedUrl, bValid, PartBytes = MoveTemp(PartBytes)]() mutable
                    {
                        auto Owner = WeakSelf.Pin();
                        if (!Owner || Owner->bCancelled) return;
                        if (!bValid) { Owner->Fail(TEXT("Inventory")); return; }
                        Owner->PutR2Part(SignedUrl, MoveTemp(PartBytes),
                            [WeakSelf](bool bPutOk, const FString& PutError)
                            {
                                TSharedPtr<FTingPublisherClient> Inner = WeakSelf.Pin();
                                if (!Inner.IsValid()) return;
                                if (!bPutOk) { Inner->Fail(PutError); return; }

                                const FTingBuildFileEntry& InnerFile = Inner->Inventory.Files[Inner->CurrentFileIndex];
                                Inner->PollAttempts = 0;

                                const float BaseFrac = 0.20f + 0.70f * (static_cast<float>(Inner->CurrentFileIndex) / FMath::Max(1, Inner->Inventory.Files.Num()));
                                const float StepFrac = (0.70f / FMath::Max(1, Inner->Inventory.Files.Num())) * (static_cast<float>(Inner->CurrentPartNumber) / FMath::Max<int64>(1, Inner->CurrentPartCount));
                                Inner->EmitProgress(TEXT("Uploading ") + InnerFile.Path,
                                    FString::Printf(TEXT("Part %lld/%lld"), Inner->CurrentPartNumber, Inner->CurrentPartCount),
                                    BaseFrac + StepFrac * 0.8f);

                                if (Inner->CurrentPartNumber < Inner->CurrentPartCount)
                                {
                                    Inner->CurrentPartNumber++;
                                    Inner->FilePhase = EFilePhase::WaitGrantFence;
                                }
                                else
                                {
                                    Inner->FilePhase = EFilePhase::CompleteUpload;
                                }
                                Inner->AdvanceCurrentFile();
                            });
                    });
                });
            });
        return;
    }

    if (FilePhase == EFilePhase::CompleteUpload)
    {
        TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
        Body->SetStringField(TEXT("game"), Params.GameId);
        Body->SetStringField(TEXT("channel"), Params.Channel);
        Body->SetStringField(TEXT("action"), TEXT("complete"));

        SendApiJson(TEXT("POST"), FString::Printf(TEXT("/api/v1/publisher/uploads/%s"), *CurrentUploadId), Body, false, 0,
            [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk) { Self->Fail(Error); return; }

                const FString CompleteStatus = Json.IsValid() ? Json->GetStringField(TEXT("status")) : FString();
                if (!CompleteStatus.IsEmpty()
                    && CompleteStatus != TEXT("completion_unknown")
                    && CompleteStatus != TEXT("busy")
                    && CompleteStatus != TEXT("open")
                    && CompleteStatus != TEXT("inspecting")
                    && CompleteStatus != TEXT("completing")
                    && CompleteStatus != TEXT("staged")
                    && CompleteStatus != TEXT("measured"))
                {
                    Self->Fail(FString::Printf(TEXT("Upload complete returned unexpected status: %s"), *CompleteStatus));
                    return;
                }

                if (CompleteStatus == TEXT("busy") || CompleteStatus == TEXT("open"))
                {
                    if (++Self->PollAttempts > MaxPollAttempts)
                    {
                        Self->Fail(TEXT("Timed out waiting for part-grant fence before upload completion."));
                        return;
                    }
                    Self->FilePhase = EFilePhase::PollUploadMeasure;
                    Self->ScheduleDelayed(PollDelaySeconds, [WeakSelf]()
                    {
                        if (TSharedPtr<FTingPublisherClient> S = WeakSelf.Pin())
                        {
                            S->AdvanceCurrentFile();
                        }
                    });
                    return;
                }

                Self->PollAttempts = 0;
                Self->bMeasureRequested = false;
                Self->FilePhase = EFilePhase::PollUploadMeasure;
                Self->AdvanceCurrentFile();
            });
        return;
    }

    if (FilePhase == EFilePhase::PollUploadMeasure)
    {
        const FString QueryPath = FString::Printf(TEXT("/api/v1/publisher/uploads/%s?game=%s&channel=%s"),
            *CurrentUploadId, *Params.GameId, *Params.Channel);
        SendApiJson(TEXT("GET"), QueryPath, nullptr, true, 0,
            [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

                const FString State = Json->GetStringField(TEXT("state"));
                const TSharedPtr<FJsonObject>* JobObj = nullptr;
                if (Json->TryGetObjectField(TEXT("measurementJob"), JobObj) && JobObj && (*JobObj).IsValid())
                {
                    if ((*JobObj)->GetStringField(TEXT("state")) == TEXT("failed"))
                    {
                        Self->Fail(TEXT("Upload measurement job failed."));
                        return;
                    }
                }

                if (State == TEXT("measured"))
                {
                    Self->FilePhase = EFilePhase::CreatePromotion;
                    Self->AdvanceCurrentFile();
                    return;
                }

                if (State == TEXT("open"))
                {
                    if (++Self->PollAttempts > MaxPollAttempts)
                    {
                        Self->Fail(TEXT("Timed out waiting for upload completion."));
                        return;
                    }
                    Self->FilePhase = EFilePhase::CompleteUpload;
                    Self->AdvanceCurrentFile();
                    return;
                }

                const bool bReconcile = State == TEXT("completion_unknown") && !Self->bUploadReconciled;
                if (bReconcile || (State == TEXT("staged") && !Self->bMeasureRequested))
                {
                    if (bReconcile) Self->bUploadReconciled = true;
                    else Self->bMeasureRequested = true;
                    TSharedPtr<FJsonObject> MeasureBody = MakeShared<FJsonObject>();
                    MeasureBody->SetStringField(TEXT("game"), Self->Params.GameId);
                    MeasureBody->SetStringField(TEXT("channel"), Self->Params.Channel);
                    MeasureBody->SetStringField(TEXT("action"), bReconcile ? TEXT("reconcile") : TEXT("measure"));
                    Self->SendApiJson(TEXT("POST"), FString::Printf(TEXT("/api/v1/publisher/uploads/%s"), *Self->CurrentUploadId), MeasureBody, false, 0,
                        [WeakSelf](bool bMeasureOk, int32, const TSharedPtr<FJsonObject>&, const FString& MeasureErr)
                        {
                            TSharedPtr<FTingPublisherClient> Inner = WeakSelf.Pin();
                            if (!Inner.IsValid()) return;
                            if (!bMeasureOk) { Inner->Fail(MeasureErr); return; }
                            Inner->ScheduleDelayed(PollDelaySeconds, [WeakSelf]()
                            {
                                if (TSharedPtr<FTingPublisherClient> S = WeakSelf.Pin())
                                {
                                    S->AdvanceCurrentFile();
                                }
                            });
                        });
                    return;
                }

                if (State != TEXT("staged") && State != TEXT("inspecting") && State != TEXT("reconciling") && State != TEXT("completing") && State != TEXT("measuring"))
                {
                    Self->Fail(FString::Printf(TEXT("Upload entered unexpected state: %s"), *State));
                    return;
                }

                if (++Self->PollAttempts > MaxPollAttempts)
                {
                    Self->Fail(TEXT("Timed out waiting for upload measurement."));
                    return;
                }

                Self->ScheduleDelayed(PollDelaySeconds, [WeakSelf]()
                {
                    if (TSharedPtr<FTingPublisherClient> S = WeakSelf.Pin())
                    {
                        S->AdvanceCurrentFile();
                    }
                });
            });
        return;
    }

    if (FilePhase == EFilePhase::CreatePromotion)
    {
        const FString PromoReqId = DeriveDeterministicUuidV4(FString::Printf(TEXT("ting-ue5-promotion-v1\n%s\n%s\n%s\n%s"),
            *DraftRequestId, *Params.GameId, *Params.Channel, *Entry.Sha256));

        TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
        Body->SetStringField(TEXT("game"), Params.GameId);
        Body->SetStringField(TEXT("channel"), Params.Channel);
        Body->SetStringField(TEXT("sourceId"), CurrentUploadId);
        Body->SetStringField(TEXT("requestId"), PromoReqId);

        SendApiJson(TEXT("POST"), TEXT("/api/v1/publisher/promotions"), Body, true, 0,
            [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

                Self->LastReady = -1;
                Self->CurrentPromotionId = Json->GetStringField(TEXT("id"));
                if (!ValidId(Self->CurrentPromotionId)) { Self->Fail(TEXT("Promotion creation returned no id.")); return; }
                Self->PollAttempts = 0;
                Self->FilePhase = EFilePhase::StepPromotion;
                Self->AdvanceCurrentFile();
            });
        return;
    }

    if (FilePhase == EFilePhase::StepPromotion)
    {
        const FString QueryPath = FString::Printf(TEXT("/api/v1/publisher/promotions/%s?game=%s&channel=%s"),
            *CurrentPromotionId, *Params.GameId, *Params.Channel);
        SendApiJson(TEXT("GET"), QueryPath, nullptr, true, 0,
            [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
            {
                TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
                if (!Self.IsValid()) return;
                if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

                const FString State = Json->GetStringField(TEXT("state"));
                const FString SourceState = Json->GetStringField(TEXT("sourceState"));
                const FString PromoPostPath = FString::Printf(TEXT("/api/v1/publisher/promotions/%s"), *Self->CurrentPromotionId);

                auto PostPromoAction = [Self, WeakSelf, PromoPostPath](const FString& Action, int64 PartNum = 0, bool bImmediateNext = false)
                {
                    TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
                    Body->SetStringField(TEXT("game"), Self->Params.GameId);
                    Body->SetStringField(TEXT("channel"), Self->Params.Channel);
                    Body->SetStringField(TEXT("action"), Action);
                    if (PartNum > 0)
                    {
                        Body->SetNumberField(TEXT("part"), static_cast<double>(PartNum));
                    }
                    Self->SendApiJson(TEXT("POST"), PromoPostPath, Body, false, 0,
                        [WeakSelf, bImmediateNext](bool bActOk, int32, const TSharedPtr<FJsonObject>&, const FString& ActErr)
                        {
                            TSharedPtr<FTingPublisherClient> Inner = WeakSelf.Pin();
                            if (!Inner.IsValid()) return;
                            if (!bActOk) { Inner->Fail(ActErr); return; }
                            if (bImmediateNext)
                            {
                                Inner->AdvanceCurrentFile();
                            }
                            else
                            {
                                Inner->ScheduleDelayed(PollDelaySeconds, [WeakSelf]()
                                {
                                    if (TSharedPtr<FTingPublisherClient> S = WeakSelf.Pin())
                                    {
                                        S->AdvanceCurrentFile();
                                    }
                                });
                            }
                        });
                };

                if (State == TEXT("pending"))
                {
                    PostPromoAction(TEXT("start"), 0, true);
                    return;
                }
                if (State == TEXT("completion_unknown") && !Self->bPromotionReconciled)
                {
                    Self->bPromotionReconciled = true;
                    PostPromoAction(TEXT("reconcile"), 0, false);
                    return;
                }
                if (State == TEXT("copying"))
                {
                    const double PartCount = Json->GetNumberField(TEXT("partCount"));
                    const TArray<TSharedPtr<FJsonValue>>* ReadyParts = nullptr;
                    const int32 ReadyCount = (Json->TryGetArrayField(TEXT("readyParts"), ReadyParts) && ReadyParts) ? ReadyParts->Num() : 0;
                    if (PartCount != Self->CurrentPartCount || !ReadyParts || ReadyCount > PartCount) { Self->Fail(TEXT("Plan")); return; }
                    for (int32 Index = 0; Index < ReadyCount; ++Index)
                    {
                        if (!(*ReadyParts)[Index].IsValid() || (*ReadyParts)[Index]->AsNumber() != Index + 1) { Self->Fail(TEXT("Plan")); return; }
                    }
                    if (ReadyCount > Self->LastReady) Self->PollAttempts = 0;
                    Self->LastReady = ReadyCount;
                    if (++Self->PollAttempts > MaxPollAttempts) { Self->Fail(TEXT("Timeout")); return; }
                    if (ReadyCount < PartCount)
                    {
                        PostPromoAction(TEXT("copy"), ReadyCount + 1, true);
                    }
                    else
                    {
                        PostPromoAction(TEXT("complete"), 0, false);
                    }
                    return;
                }
                if (State == TEXT("copied"))
                {
                    const TSharedPtr<FJsonObject>* JobObj = nullptr;
                    if (!Json->TryGetObjectField(TEXT("measurementJob"), JobObj) || !JobObj || !(*JobObj).IsValid())
                    {
                        PostPromoAction(TEXT("measure"), 0, false);
                        return;
                    }
                    if ((*JobObj)->GetStringField(TEXT("state")) == TEXT("failed")) { Self->Fail(TEXT("Measurement")); return; }
                }
                else if (State == TEXT("measured"))
                {
                    if (SourceState == TEXT("cleaned"))
                    {
                        Self->EmitLog(FString::Printf(TEXT("    promoted -> %s"), *Self->CurrentPromotionId));
                        Self->FilePhase = EFilePhase::AttachFinal;
                        Self->AdvanceCurrentFile();
                        return;
                    }
                    if (SourceState == TEXT("measured"))
                    {
                        PostPromoAction(TEXT("finalize"), 0, true);
                        return;
                    }
                }
                else if (State != TEXT("creating") && State != TEXT("inspecting") && State != TEXT("reconciling") && State != TEXT("completing") && State != TEXT("measuring"))
                {
                    Self->Fail(FString::Printf(TEXT("Promotion entered unexpected state: %s"), *State));
                    return;
                }

                if (++Self->PollAttempts > MaxPollAttempts)
                {
                    Self->Fail(TEXT("Timed out waiting for promotion completion."));
                    return;
                }
                Self->ScheduleDelayed(PollDelaySeconds, [WeakSelf]()
                {
                    if (TSharedPtr<FTingPublisherClient> S = WeakSelf.Pin())
                    {
                        S->AdvanceCurrentFile();
                    }
                });
            });
        return;
    }
}

void FTingPublisherClient::SealDraft()
{
    EmitProgress(TEXT("Sealing draft"), TEXT("Sealing release snapshot..."), 0.92f);
    TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
    Body->SetStringField(TEXT("game"), Params.GameId);
    Body->SetStringField(TEXT("channel"), Params.Channel);
    Body->SetStringField(TEXT("action"), TEXT("seal"));

    TWeakPtr<FTingPublisherClient> WeakSelf = AsShared();
    SendApiJson(TEXT("POST"), FString::Printf(TEXT("/api/v1/publisher/drafts/%s"), *DraftId), Body, true, 0,
        [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
        {
            TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
            if (!Self.IsValid()) return;
            if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

            if (Json->GetStringField(TEXT("status")) != TEXT("sealed"))
            {
                Self->Fail(FString::Printf(TEXT("Seal failed; status=%s"), *Json->GetStringField(TEXT("status"))));
                return;
            }
            Self->EmitLog(TEXT("Draft sealed successfully."));
            Self->PublishDraft();
        });
}

void FTingPublisherClient::PublishDraft()
{
    EmitProgress(TEXT("Publishing"), TEXT("Publishing signed release manifest..."), 0.96f);
    TSharedPtr<FJsonObject> Body = MakeShared<FJsonObject>();
    Body->SetStringField(TEXT("game"), Params.GameId);
    Body->SetStringField(TEXT("channel"), Params.Channel);
    Body->SetStringField(TEXT("action"), TEXT("publish"));

    TWeakPtr<FTingPublisherClient> WeakSelf = AsShared();
    SendApiJson(TEXT("POST"), FString::Printf(TEXT("/api/v1/publisher/drafts/%s"), *DraftId), Body, true, 0,
        [WeakSelf](bool bOk, int32, const TSharedPtr<FJsonObject>& Json, const FString& Error)
        {
            TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
            if (!Self.IsValid()) return;
            if (!bOk || !Json.IsValid()) { Self->Fail(Error); return; }

            if (Json->GetStringField(TEXT("status")) != TEXT("published"))
            {
                Self->Fail(FString::Printf(TEXT("Publish failed; status=%s"), *Json->GetStringField(TEXT("status"))));
                return;
            }
            const FString Id = Json->GetStringField(TEXT("releaseId"));
            if (!ValidId(Id)) { Self->Fail(TEXT("Receipt")); return; }
            Self->Succeed(Id);
        });
}

void FTingPublisherClient::SendApiJson(
    const FString& Method,
    const FString& PathAndQuery,
    const TSharedPtr<FJsonObject>& JsonBody,
    bool bRetrySafeOnRateLimit,
    int32 RateLimitAttempt,
    TFunction<void(bool bOk, int32 HttpCode, const TSharedPtr<FJsonObject>& Json, const FString& Error)> Callback)
{
    if (bCancelled)
    {
        Callback(false, 0, nullptr, TEXT("Cancelled by user."));
        return;
    }

    const double Now = FPlatformTime::Seconds();
    if (Now >= Deadline) { Fail(TEXT("Deadline")); return; }
    if (NextRequest > Now)
    {
        TWeakPtr<FTingPublisherClient> Owner = AsShared();
        ScheduleDelayed(static_cast<float>(NextRequest - Now), [Owner, Method, PathAndQuery, JsonBody, bRetrySafeOnRateLimit, RateLimitAttempt, Callback]()
        {
            if (auto Active = Owner.Pin()) Active->SendApiJson(Method, PathAndQuery, JsonBody, bRetrySafeOnRateLimit, RateLimitAttempt, Callback);
        });
        return;
    }
    NextRequest = Now + 0.56;

    TArray<uint8> Payload;
    if (JsonBody.IsValid())
    {
        FString Serialized;
        TSharedRef<TJsonWriter<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>> Writer =
            TJsonWriterFactory<TCHAR, TCondensedJsonPrintPolicy<TCHAR>>::Create(&Serialized);
        FJsonSerializer::Serialize(JsonBody.ToSharedRef(), Writer);
        FTCHARToUTF8 Data(*Serialized);
        Payload.Append(reinterpret_cast<const uint8*>(Data.Get()), Data.Length());
    }
    TWeakPtr<FTingPublisherClient> WeakSelf = AsShared();
    SendBounded(NormalizedOrigin + PathAndQuery, Method, NormalizedToken, MoveTemp(Payload), ScanStopped,
        [WeakSelf, Method, PathAndQuery, JsonBody, bRetrySafeOnRateLimit, RateLimitAttempt, Callback](const FTingResponse& Response)
        {
            TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin();
            if (!Self.IsValid() || Self->bCancelled) return;
            const int32 Code = Response.Code;
            if (!Code) { Callback(false, 0, nullptr, TEXT("Transport")); return; }
            if (Code == 429 && bRetrySafeOnRateLimit && RateLimitAttempt < 2)
            {
                Self->ScheduleDelayed(static_cast<float>(Response.RetrySeconds), [WeakSelf, Method, PathAndQuery, JsonBody, bRetrySafeOnRateLimit, RateLimitAttempt, Callback]()
                {
                    if (TSharedPtr<FTingPublisherClient> S = WeakSelf.Pin())
                    {
                        S->SendApiJson(Method, PathAndQuery, JsonBody, bRetrySafeOnRateLimit, RateLimitAttempt + 1, Callback);
                    }
                });
                return;
            }

            if (Code != 200 && Code != 202 && Code != 204)
            {
                Callback(false, Code, nullptr, FString::Printf(TEXT("HTTP %d"), Code));
                return;
            }

            if (!Response.Bytes.Num())
            {
                Callback(true, Code, MakeShared<FJsonObject>(), FString());
                return;
            }

            FUTF8ToTCHAR Decoded(reinterpret_cast<const ANSICHAR*>(Response.Bytes.GetData()), Response.Bytes.Num());
            const FString RespStr(Decoded.Length(), Decoded.Get());
            TSharedPtr<FJsonObject> Parsed;
            TSharedRef<TJsonReader<>> Reader = TJsonReaderFactory<>::Create(RespStr);
            if (!FJsonSerializer::Deserialize(Reader, Parsed) || !Parsed.IsValid())
            {
                Callback(false, Code, nullptr, FString::Printf(TEXT("Invalid JSON response from %s"), *PathAndQuery));
                return;
            }

            Callback(true, Code, Parsed, FString());
        });
}

void FTingPublisherClient::PutR2Part(
    const FString& SignedUrl,
    TArray<uint8>&& PartBytes,
    TFunction<void(bool bOk, const FString& Error)> Callback)
{
    if (bCancelled) return;
    if (!IsValidSignedR2Url(SignedUrl)) { Fail(TEXT("Transport")); return; }
    TWeakPtr<FTingPublisherClient> WeakSelf = AsShared();
    SendBounded(SignedUrl, TEXT("PUT"), FString(), MoveTemp(PartBytes), ScanStopped,
        [WeakSelf, Callback](const FTingResponse& Response)
        {
            auto Self = WeakSelf.Pin();
            if (!Self.IsValid() || Self->bCancelled) return;
            const bool bOk = Response.Code == 200 || Response.Code == 204;
            Callback(bOk, bOk ? FString() : TEXT("Transport"));
        });
}

void FTingPublisherClient::ScheduleDelayed(float Seconds, TFunction<void()> Callback)
{
    if (TickerHandle.IsValid())
    {
        FTSTicker::GetCoreTicker().RemoveTicker(TickerHandle);
        TickerHandle.Reset();
    }
    TWeakPtr<FTingPublisherClient> WeakSelf = AsShared();
    TickerHandle = FTSTicker::GetCoreTicker().AddTicker(
        FTickerDelegate::CreateLambda([WeakSelf, Callback](float)
        {
            if (TSharedPtr<FTingPublisherClient> Self = WeakSelf.Pin())
            {
                Self->TickerHandle.Reset();
                if (!Self->bCancelled)
                {
                    Callback();
                }
            }
            return false;
        }),
        Seconds);
}

void FTingPublisherClient::Fail(const FString& ErrorMessage)
{
    if (!bRunning) return;
    bRunning = false;
    using TingText::ELabel;
    const ELabel Key = bCancelled ? ELabel::Cancelled : ErrorMessage == TEXT("Metadata") ? ELabel::Metadata
        : ErrorMessage == TEXT("MacSoon") ? ELabel::MacSoon
        : ErrorMessage == TEXT("Inventory") ? ELabel::Inventory
        : ErrorMessage.Contains(TEXT("token")) || ErrorMessage.Contains(TEXT("Game ID")) ? ELabel::Scope : ELabel::Failed;
    const FString Safe = TingText::Get(Key) + (ErrorMessage.StartsWith(TEXT("HTTP ")) && ErrorMessage.Len() == 8 ? TEXT(" ") + ErrorMessage : FString());
    NormalizedToken.Reset();
    Params.PublisherToken.Reset();

    FTingPublishOutcome Outcome;
    Outcome.bSuccess = false;
    Outcome.DraftId = DraftId;
    Outcome.TotalFiles = Inventory.Files.Num();
    Outcome.UploadedFiles = UploadedFiles;
    Outcome.ReusedFiles = ReusedFiles;
    Outcome.ErrorMessage = Safe;
    OnComplete.ExecuteIfBound(Outcome);
}

void FTingPublisherClient::Succeed(const FString& ReleaseId)
{
    if (!bRunning) return;
    bRunning = false;
    NormalizedToken.Reset();
    Params.PublisherToken.Reset();
    EmitProgress(TEXT("Published"), FString::Printf(TEXT("Release ID: %s"), *ReleaseId), 1.0f);
    EmitLog(FString::Printf(TEXT("Published successfully! Release ID: %s (uploaded=%d, reused=%d)"),
        *ReleaseId, UploadedFiles, ReusedFiles));

    FTingPublishOutcome Outcome;
    Outcome.bSuccess = true;
    Outcome.DraftId = DraftId;
    Outcome.ReleaseId = ReleaseId;
    Outcome.TotalFiles = Inventory.Files.Num();
    Outcome.UploadedFiles = UploadedFiles;
    Outcome.ReusedFiles = ReusedFiles;
    OnComplete.ExecuteIfBound(Outcome);
}

void FTingPublisherClient::EmitProgress(const FString& Stage, const FString& Detail, float Fraction)
{
    FTingPublishProgress Progress;
    using TingText::ELabel;
    const ELabel Key = Stage == TEXT("Scanning") ? ELabel::Scanning : Stage == TEXT("Creating draft") ? ELabel::Draft
        : Stage == TEXT("Sealing draft") ? ELabel::Seal : Stage == TEXT("Publishing") ? ELabel::Publish
        : Stage == TEXT("Published") ? ELabel::Done : ELabel::Transfer;
    Progress.Stage = TingText::Get(Key);
    Progress.Detail = FString::Printf(TEXT("%d%%"), FMath::RoundToInt(Fraction * 100));
    Progress.Fraction = FMath::Clamp(Fraction, 0.0f, 1.0f);
    OnProgress.ExecuteIfBound(Progress);
}

void FTingPublisherClient::EmitLog(const FString& Line)
{
    if (Line.StartsWith(TEXT("Draft ")) && ValidId(DraftId))
    {
        const FString Key = RecoveryKey(Params.GameId, Params.Channel, Params.Platform);
        if (Key.IsEmpty()) return;
        GConfig->SetString(TEXT("TingPublisher"), *Key, *DraftId, GEditorPerProjectIni);
        GConfig->Flush(false, GEditorPerProjectIni);
        OnLog.ExecuteIfBound(TingText::Get(TingText::ELabel::Draft) + TEXT(" ") + DraftId);
    }
}

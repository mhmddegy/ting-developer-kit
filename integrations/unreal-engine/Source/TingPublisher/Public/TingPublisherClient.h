#pragma once

#include "CoreMinimal.h"
#include "Containers/Ticker.h"
#include "HAL/ThreadSafeBool.h"

class FJsonObject;

struct FTingBuildFileEntry
{
    FString Path;
    FDateTime Modified;
    int64 Size = 0;
    FString Sha256;
};

struct FTingBuildInventory
{
    FString Executable;
    FString WorkingDirectory;
    int64 TotalBytes = 0;
    TArray<FTingBuildFileEntry> Files;
};

struct FTingPublishParams
{
    FString ApiOrigin;
    FString PublisherToken;
    FString GameId;
    FString Channel;
    FString Platform;
    FString BuildDirectory;
    FString ExecutableRelativePath;
    FString WorkingDirectory;
    FString ReleaseName;
    FString ReleaseNotes;
};

struct FTingPublishProgress
{
    FString Stage;
    FString Detail;
    float Fraction = 0.0f;
};

struct FTingPublishOutcome
{
    bool bSuccess = false;
    FString DraftId;
    FString ReleaseId;
    int32 TotalFiles = 0;
    int32 UploadedFiles = 0;
    int32 ReusedFiles = 0;
    FString ErrorMessage;
};

DECLARE_DELEGATE_OneParam(FTingOnProgress, const FTingPublishProgress&);
DECLARE_DELEGATE_OneParam(FTingOnLog, const FString&);
DECLARE_DELEGATE_OneParam(FTingOnComplete, const FTingPublishOutcome&);

/**
 * Asynchronous Unreal Engine 5 Publisher v1 client with bounded HTTPS and SHA-256.
 */
class TINGPUBLISHER_API FTingPublisherClient : public TSharedFromThis<FTingPublisherClient>
{
public:
    static constexpr int64 ChunkSizeBytes = 8LL * 1024LL * 1024LL;

    FTingPublisherClient() = default;
    ~FTingPublisherClient();

    void StartPublish(
        const FTingPublishParams& InParams,
        FTingOnProgress InOnProgress,
        FTingOnLog InOnLog,
        FTingOnComplete InOnComplete);

    void Cancel();
    bool IsRunning() const { return bRunning; }

    static bool IsPrivateName(const FString& Name);
    static FString RecoveryKey(const FString& Game, const FString& Channel, const FString& Platform);
    static bool ValidateOrigin(const FString& RawOrigin, FString& OutNormalizedOrigin, FString& OutError);
    static bool ValidateToken(const FString& RawToken, FString& OutToken, FString& OutError);
    static FString DeriveDeterministicUuidV4(const FString& Seed);

private:
    enum class EFilePhase
    {
        AttachInitial,
        CreateUpload,
        GetUploadBeforeStart,
        StartUpload,
        WaitGrantFence,
        RequestGrant,
        PutPart,
        CompleteUpload,
        PollUploadMeasure,
        CreatePromotion,
        StepPromotion,
        AttachFinal
    };

    void BeginScanAsync();
    void OnScanCompleted(bool bOk, const FTingBuildInventory& ScannedInventory, const FString& Error);
    void CreateDraft();
    void ProcessNextFile();
    void AdvanceCurrentFile();
    void SealDraft();
    void PublishDraft();

    void Fail(const FString& ErrorMessage);
    void Succeed(const FString& ReleaseId);
    void ScheduleDelayed(float Seconds, TFunction<void()> Callback);
    void EmitProgress(const FString& Stage, const FString& Detail, float Fraction);
    void EmitLog(const FString& Line);

    void SendApiJson(
        const FString& Method,
        const FString& PathAndQuery,
        const TSharedPtr<FJsonObject>& JsonBody,
        bool bRetrySafeOnRateLimit,
        int32 RateLimitAttempt,
        TFunction<void(bool bOk, int32 HttpCode, const TSharedPtr<FJsonObject>& Json, const FString& Error)> Callback);

    void PutR2Part(
        const FString& SignedUrl,
        TArray<uint8>&& PartBytes,
        TFunction<void(bool bOk, const FString& Error)> Callback);

    static bool IsValidSignedR2Url(const FString& RawUrl);
    static FString NormalizeReleaseName(const FString& Raw);
    static FString NormalizeReleaseNotes(const FString& Raw);

    FTingPublishParams Params;
    FString NormalizedOrigin;
    FString NormalizedToken;
    FTingBuildInventory Inventory;

    FTingOnProgress OnProgress;
    FTingOnLog OnLog;
    FTingOnComplete OnComplete;

    TSharedRef<FThreadSafeBool, ESPMode::ThreadSafe> ScanStopped = MakeShared<FThreadSafeBool, ESPMode::ThreadSafe>(false);
    FThreadSafeBool bRunning = false;
    bool bStarted = false;
    FThreadSafeBool bCancelled = false;

    FString DraftRequestId;
    FString DraftId;
    int32 CurrentFileIndex = 0;
    int32 UploadedFiles = 0;
    int32 ReusedFiles = 0;

    EFilePhase FilePhase = EFilePhase::AttachInitial;
    FString CurrentUploadId;
    FString CurrentPromotionId;
    int64 CurrentPartBytes = ChunkSizeBytes;
    int64 CurrentPartCount = 0;
    int64 CurrentPartNumber = 1;
    int32 CurrentMaxActiveGrants = 4;
    bool bMeasureRequested = false;
    bool bUploadReconciled = false;
    bool bPromotionReconciled = false;
    int32 PollAttempts = 0;
    double Deadline = 0;
    double NextRequest = 0;
    int32 LastReady = -1;

    FTSTicker::FDelegateHandle TickerHandle;
    FTSTicker::FDelegateHandle Watchdog;
};

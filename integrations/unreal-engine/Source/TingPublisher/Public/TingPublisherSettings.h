#pragma once

#include "CoreMinimal.h"
#include "Engine/DeveloperSettings.h"
#include "TingPublisherSettings.generated.h"

UENUM(BlueprintType)
enum class ETingChannel : uint8
{
    Test UMETA(DisplayName = "Test"),
    Stable UMETA(DisplayName = "Stable")
};

UENUM(BlueprintType)
enum class ETingTargetPlatform : uint8
{
    Win64 UMETA(DisplayName = "Win64"),
    Linux UMETA(DisplayName = "Linux"),
    Mac UMETA(Hidden),
    MacIntel UMETA(Hidden)
};

/**
 * Non-secret project configuration for Ting.gg Publisher v1.
 * Saved in Config/DefaultEditor.ini; NEVER stores secret publisher tokens.
 */
UCLASS(Config = Editor, DefaultConfig, meta = (DisplayName = "Ting.gg Publisher"))
class TINGPUBLISHER_API UTingPublisherSettings : public UDeveloperSettings
{
    GENERATED_BODY()

public:
    UTingPublisherSettings();

    virtual bool SupportsAutoRegistration() const override { return false; }

    UPROPERTY(Config)
    FString GameId;

    UPROPERTY(Config)
    ETingChannel Channel;

    UPROPERTY(Config)
    ETingTargetPlatform TargetPlatform;

    UPROPERTY(Config)
    FString PackagedOutputDirectory;

    UPROPERTY(Config)
    FString ExecutableRelativePath;

    UPROPERTY(Config)
    FString WorkingDirectory;

    UPROPERTY(Config)
    FString ReleaseNameTemplate;

    UPROPERTY(Config)
    FString ReleaseNotes;

    UPROPERTY(Config)
    int32 VersionMajor;

    UPROPERTY(Config)
    int32 VersionMinor;

    UPROPERTY(Config)
    int32 VersionPatch;

    UPROPERTY(Config)
    bool bAutoIncrementPatch;

    FString GetChannelString() const;
    FString GetPlatformDirectoryName() const;
    FString GetApiPlatformString() const;
    FString GetSemanticVersion() const;
    FString FormatReleaseName() const;
    FString ResolvePackagedDirectory() const;
    void BumpPatchVersion();

    /** Reads/writes the secret publisher token strictly from EditorPerProjectUserSettings (outside VCS). */
    static FString GetPublisherToken();
    static void SetPublisherToken(const FString& InToken);
};

/**
 * User-local credential storage for Ting.gg Publisher v1.
 * Config=EditorPerProjectUserSettings persists to Saved/Config/.../EditorPerProjectUserSettings.ini,
 * which Unreal excludes from version control.
 */
UCLASS(Config = EditorPerProjectUserSettings, meta = (DisplayName = "Ting.gg Publisher Credentials"))
class TINGPUBLISHER_API UTingPublisherUserSettings : public UDeveloperSettings
{
    GENERATED_BODY()

public:
    virtual bool SupportsAutoRegistration() const override { return false; }

    UPROPERTY(Config)
    FString BoundScope;

    UPROPERTY(Config)
    FString PublisherToken;
};

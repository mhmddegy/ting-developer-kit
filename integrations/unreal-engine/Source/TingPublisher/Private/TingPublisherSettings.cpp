#include "TingPublisherSettings.h"
#include "Misc/Paths.h"

UTingPublisherSettings::UTingPublisherSettings()
    : Channel(ETingChannel::Test)
    , TargetPlatform(ETingTargetPlatform::Win64)
    , WorkingDirectory(TEXT("."))
    , ReleaseNameTemplate(TEXT("v{version}"))
    , VersionMajor(0)
    , VersionMinor(1)
    , VersionPatch(0)
    , bAutoIncrementPatch(true)
{
}

FString UTingPublisherSettings::GetChannelString() const
{
    return Channel == ETingChannel::Stable ? TEXT("stable") : TEXT("test");
}

FString UTingPublisherSettings::GetPlatformDirectoryName() const
{
    switch (TargetPlatform)
    {
    case ETingTargetPlatform::Linux:
        return TEXT("Linux");
    case ETingTargetPlatform::MacIntel:
    case ETingTargetPlatform::Mac:
        return TEXT("Mac");
    case ETingTargetPlatform::Win64:
    default:
        return TEXT("Windows");
    }
}

FString UTingPublisherSettings::GetApiPlatformString() const
{
    switch (TargetPlatform)
    {
    case ETingTargetPlatform::Linux:
        return TEXT("linux-x64");
    case ETingTargetPlatform::Mac:
        return TEXT("macos-arm64");
    case ETingTargetPlatform::MacIntel:
        return TEXT("macos-x64");
    case ETingTargetPlatform::Win64:
    default:
        return TEXT("windows-x64");
    }
}

FString UTingPublisherSettings::GetSemanticVersion() const
{
    return FString::Printf(TEXT("%d.%d.%d"), FMath::Max(0, VersionMajor), FMath::Max(0, VersionMinor), FMath::Max(0, VersionPatch));
}

FString UTingPublisherSettings::FormatReleaseName() const
{
    FString Template = ReleaseNameTemplate.TrimStartAndEnd();
    if (Template.IsEmpty())
    {
        Template = TEXT("v{version}");
    }

    FString Result = Template
        .Replace(TEXT("{version}"), *GetSemanticVersion())
        .Replace(TEXT("{channel}"), *GetChannelString())
        .Replace(TEXT("{platform}"), *GetPlatformDirectoryName())
        .Replace(TEXT("{date}"), *FDateTime::UtcNow().ToString(TEXT("%Y-%m-%d")));

    return Result;
}

FString UTingPublisherSettings::ResolvePackagedDirectory() const
{
    if (!PackagedOutputDirectory.TrimStartAndEnd().IsEmpty())
    {
        return FPaths::ConvertRelativePathToFull(PackagedOutputDirectory.TrimStartAndEnd());
    }
    return FPaths::ConvertRelativePathToFull(FPaths::Combine(FPaths::ProjectSavedDir(), TEXT("StagedBuilds"), GetPlatformDirectoryName()));
}

void UTingPublisherSettings::BumpPatchVersion()
{
    VersionPatch = FMath::Clamp(VersionPatch, 0, MAX_int32 - 1) + 1;
    SaveConfig();
}

static FString CurrentScope()
{
    const auto* S = GetDefault<UTingPublisherSettings>();
    return TEXT("https://ting.gg/") + S->GameId.ToLower() + TEXT("/") + S->GetChannelString();
}

FString UTingPublisherSettings::GetPublisherToken()
{
    const UTingPublisherUserSettings* UserSettings = GetDefault<UTingPublisherUserSettings>();
    return UserSettings && UserSettings->BoundScope == CurrentScope() ? UserSettings->PublisherToken.TrimStartAndEnd() : FString();
}

void UTingPublisherSettings::SetPublisherToken(const FString& InToken)
{
    UTingPublisherUserSettings* UserSettings = GetMutableDefault<UTingPublisherUserSettings>();
    if (UserSettings)
    {
        UserSettings->BoundScope = CurrentScope();
        UserSettings->PublisherToken = InToken.TrimStartAndEnd();
        UserSettings->SaveConfig();
    }
}

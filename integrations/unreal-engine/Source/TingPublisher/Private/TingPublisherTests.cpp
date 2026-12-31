#include "TingPublisherClient.h"
#include "TingPublisherSettings.h"
#include "TingPublisherText.h"

#if WITH_DEV_AUTOMATION_TESTS
#include "Framework/Docking/TabManager.h"
#include "Misc/AutomationTest.h"
#include "TingPublisherModule.h"

IMPLEMENT_SIMPLE_AUTOMATION_TEST(FTingPublisherContractTest, "Ting.Publisher.Contracts",
    EAutomationTestFlags::EditorContext | EAutomationTestFlags::EngineFilter)

bool FTingPublisherContractTest::RunTest(const FString& Parameters)
{
    TestTrue(TEXT("Publisher tab registered"), FGlobalTabmanager::Get()->HasTabSpawner(FTingPublisherModule::TabName));
    FString Origin, Error;
    TestTrue(TEXT("Production origin"), FTingPublisherClient::ValidateOrigin(TEXT("https://ting.gg/"), Origin, Error));
    TestFalse(TEXT("Other hosts"), FTingPublisherClient::ValidateOrigin(TEXT("https://example.invalid"), Origin, Error));
    TestFalse(TEXT("Local origin"), FTingPublisherClient::ValidateOrigin(TEXT("http://localhost"), Origin, Error));

    const FString Seed = TEXT("更新 🚀");
    const FString Id = FTingPublisherClient::DeriveDeterministicUuidV4(Seed);
    FGuid Value;
    TestTrue(TEXT("Request ID"), FGuid::ParseExact(Id, EGuidFormats::DigitsWithHyphens, Value));
    TestEqual(TEXT("Repeatable ID"), FTingPublisherClient::DeriveDeterministicUuidV4(Seed), Id);

    for (const TCHAR* Name : { TEXT(".ENV.test"), TEXT(".gIt"), TEXT(".Hg"), TEXT(".SvN"), TEXT(".npmrc"), TEXT(".ssh"), TEXT(".aws"),
        TEXT(".netrc"), TEXT(".pypirc"), TEXT("id_ed25519"), TEXT("id_rsa"), TEXT("id_ecdsa"), TEXT("a.PFX"), TEXT("b.key"), TEXT("c.p12") })
    {
        TestTrue(TEXT("Private entry"), FTingPublisherClient::IsPrivateName(Name));
    }
    TestFalse(TEXT("Game data"), FTingPublisherClient::IsPrivateName(TEXT(".assets")));
    TestEqual(TEXT("BCP 47"), TingText::NormalizeLocale(TEXT(" AR-EG ")), FString(TEXT("ar")));
    TestEqual(TEXT("POSIX"), TingText::NormalizeLocale(TEXT("de_DE.UTF-8")), FString(TEXT("de")));
    const FString Key = FTingPublisherClient::RecoveryKey(Id, TEXT("test"), TEXT("windows-x64"));
    TestFalse(TEXT("Valid recovery scope"), Key.IsEmpty());
    TestTrue(TEXT("Recovery channel"), Key != FTingPublisherClient::RecoveryKey(Id, TEXT("stable"), TEXT("windows-x64")));
    TestTrue(TEXT("Recovery platform"), Key != FTingPublisherClient::RecoveryKey(Id, TEXT("test"), TEXT("linux-x64")));
    TestTrue(TEXT("Recovery game"), Key != FTingPublisherClient::RecoveryKey(FGuid::NewGuid().ToString(EGuidFormats::DigitsWithHyphens), TEXT("test"), TEXT("windows-x64")));
    TestTrue(TEXT("Invalid scope"), FTingPublisherClient::RecoveryKey(TEXT("not a game"), TEXT("test"), TEXT("linux-x64")).IsEmpty());

    UTingPublisherSettings* Settings = NewObject<UTingPublisherSettings>();
    Settings->TargetPlatform = ETingTargetPlatform::MacIntel;
    TestEqual(TEXT("Intel"), Settings->GetApiPlatformString(), FString(TEXT("macos-x64")));
    Settings->TargetPlatform = ETingTargetPlatform::Mac;
    TestEqual(TEXT("Apple Silicon"), Settings->GetApiPlatformString(), FString(TEXT("macos-arm64")));
    Settings->ReleaseNameTemplate = FString::ChrN(121, TEXT('X'));
    TestEqual(TEXT("No silent truncation"), Settings->FormatReleaseName().Len(), 121);
    TestFalse(TEXT("Confirmation label"), TingText::Get(TingText::ELabel::Confirm).IsEmpty());
    // Exercise fail-fast checks without contacting the publishing service.
    FTingPublishParams Params;
    Params.ApiOrigin = TEXT("https://ting.gg");
    Params.PublisherToken = FString(TEXT("ting_pub_")) + FString::ChrN(43, TEXT('x'));
    Params.GameId = Id;
    Params.Channel = TEXT("test");
    Params.Platform = TEXT("macos-x64");
    Params.ReleaseName = FString::ChrN(121, TEXT('A'));
    auto Reject = [&](TingText::ELabel Expected)
    {
        auto Client = MakeShared<FTingPublisherClient>();
        FString Message;
        Client->StartPublish(Params, FTingOnProgress(), FTingOnLog(),
            FTingOnComplete::CreateLambda([&](const FTingPublishOutcome& Result) { Message = Result.ErrorMessage; }));
        TestFalse(TEXT("Invalid job stopped"), Client->IsRunning());
        TestEqual(TEXT("Localized failure"), Message, TingText::Get(Expected));
        Client->Cancel();
    };
    Reject(TingText::ELabel::Metadata);
    Params.ReleaseName = TEXT("1.0");
    Params.ExecutableRelativePath = TEXT("Game.exe");
    Reject(TingText::ELabel::MacSoon);
    Params.Platform = TEXT("linux-x64");
    Reject(TingText::ELabel::Inventory);
    return true;
}
#endif

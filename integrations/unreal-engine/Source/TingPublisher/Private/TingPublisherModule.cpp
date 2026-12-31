#include "TingPublisherModule.h"
#include "TingPublisherClient.h"
#include "TingPublisherSettings.h"

#include "Async/Async.h"
#include "DesktopPlatformModule.h"
#include "Framework/Application/SlateApplication.h"
#include "Framework/Docking/TabManager.h"
#include "Misc/MessageDialog.h"
#include "TingPublisherText.h"
#include "Misc/Paths.h"
#include "Misc/ConfigCacheIni.h"
#include "Styling/CoreStyle.h"
#include "Styling/AppStyle.h"
#include "ToolMenus.h"
#include "Widgets/Docking/SDockTab.h"
#include "Widgets/Input/SButton.h"
#include "Widgets/Input/SCheckBox.h"
#include "Widgets/Input/SComboBox.h"
#include "Widgets/Input/SEditableTextBox.h"
#include "Widgets/Input/SMultiLineEditableTextBox.h"
#include "Widgets/Layout/SBorder.h"
#include "Widgets/Layout/SBox.h"
#include "Widgets/Layout/SScrollBox.h"
#include "Widgets/Notifications/SProgressBar.h"
#include "Widgets/SCompoundWidget.h"
#include "Widgets/Text/STextBlock.h"
#include "WorkspaceMenuStructure.h"
#include "WorkspaceMenuStructureModule.h"

#define LOCTEXT_NAMESPACE "FTingPublisherModule"

const FName FTingPublisherModule::TabName(TEXT("TingPublisher"));

class STingPublisherTab : public SCompoundWidget
{
public:
    SLATE_BEGIN_ARGS(STingPublisherTab) {}
    SLATE_END_ARGS()

    ~STingPublisherTab() { if (Client.IsValid()) Client->Cancel(); }

    void Construct(const FArguments&)
    {
        ChannelOptions.Add(MakeShared<FString>(TEXT("test")));
        ChannelOptions.Add(MakeShared<FString>(TEXT("stable")));

        PlatformOptions.Add(MakeShared<FString>(TEXT("Win64")));
        PlatformOptions.Add(MakeShared<FString>(TEXT("Linux")));

        UTingPublisherSettings* Settings = GetMutableDefault<UTingPublisherSettings>();
        SelectedChannel = Settings->Channel == ETingChannel::Stable ? ChannelOptions[1] : ChannelOptions[0];
        const int32 TargetIndex = static_cast<int32>(Settings->TargetPlatform);
        if (PlatformOptions.IsValidIndex(TargetIndex)) SelectedPlatform = PlatformOptions[TargetIndex];

        LoadRecovery();

        ChildSlot
        [
            SNew(SScrollBox)
            + SScrollBox::Slot()
            .Padding(12.0f)
            [
                SNew(SVerticalBox)

                + SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 8)
                [
                    SNew(STextBlock)
                    .Text(LOCTEXT("HeaderTitle", "Ting.gg Publisher v1"))
                    .Font(FCoreStyle::GetDefaultFontStyle("Bold", 14))
                ]

                + SVerticalBox::Slot().AutoHeight().Padding(0, 0, 0, 10)
                [
                    SNew(STextBlock)
                    .AutoWrapText(true)
                    .Text(FText::FromString(TingText::Get(TingText::ELabel::TokenNote)))
                ]

                // Game UUID
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::GameIdLabel)))
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(SEditableTextBox)
                    .IsEnabled_Lambda([this]() { return !Client.IsValid() || !Client->IsRunning(); })
                    .Text_Lambda([]() { return FText::FromString(GetDefault<UTingPublisherSettings>()->GameId); })
                    .OnTextCommitted_Lambda([this](const FText& NewText, ETextCommit::Type)
                    {
                        UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                        S->GameId = NewText.ToString().TrimStartAndEnd();
                        S->SaveConfig();
                        LoadRecovery();
                    })
                ]

                // Channel + Platform
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().FillWidth(0.5f).Padding(0, 0, 6, 0)
                    [
                        SNew(SVerticalBox)
                        + SVerticalBox::Slot().AutoHeight()[ SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::ChannelLabel))) ]
                        + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                        [
                            SNew(SComboBox<TSharedPtr<FString>>)
                            .IsEnabled_Lambda([this]() { return !Client.IsValid() || !Client->IsRunning(); })
                            .OptionsSource(&ChannelOptions)
                            .InitiallySelectedItem(SelectedChannel)
                            .OnGenerateWidget_Lambda([](TSharedPtr<FString> Item) { return SNew(STextBlock).Text(FText::FromString(*Item)); })
                            .OnSelectionChanged_Lambda([this](TSharedPtr<FString> Item, ESelectInfo::Type)
                            {
                                if (!Item.IsValid()) return;
                                SelectedChannel = Item;
                                UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                                S->Channel = (*Item == TEXT("stable")) ? ETingChannel::Stable : ETingChannel::Test;
                                S->SaveConfig();
                                LoadRecovery();
                            })
                            [
                                SNew(STextBlock).Text_Lambda([this]() { return FText::FromString(SelectedChannel.IsValid() ? *SelectedChannel : TEXT("test")); })
                            ]
                        ]
                    ]
                    + SHorizontalBox::Slot().FillWidth(0.5f).Padding(6, 0, 0, 0)
                    [
                        SNew(SVerticalBox)
                        + SVerticalBox::Slot().AutoHeight()[ SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::PlatformLabel))) ]
                        + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                        [
                            SNew(SComboBox<TSharedPtr<FString>>)
                            .IsEnabled_Lambda([this]() { return !Client.IsValid() || !Client->IsRunning(); })
                            .OptionsSource(&PlatformOptions)
                            .InitiallySelectedItem(SelectedPlatform)
                            .OnGenerateWidget_Lambda([](TSharedPtr<FString> Item) { return SNew(STextBlock).Text(FText::FromString(*Item)); })
                            .OnSelectionChanged_Lambda([this](TSharedPtr<FString> Item, ESelectInfo::Type)
                            {
                                if (!Item.IsValid()) return;
                                SelectedPlatform = Item;
                                UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                                if (*Item == TEXT("Linux")) S->TargetPlatform = ETingTargetPlatform::Linux;
                                else S->TargetPlatform = ETingTargetPlatform::Win64;
                                S->SaveConfig();
                                LoadRecovery();
                            })
                            [
                                SNew(STextBlock).Text_Lambda([this]() { return FText::FromString(SelectedPlatform.IsValid() ? *SelectedPlatform : TingText::Get(TingText::ELabel::MacSoon)); })
                            ]
                        ]
                    ]
                ]

                // Token
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::TokenLabel)))
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(SEditableTextBox)
                    .IsPassword(true)
                    .Text_Lambda([]() { return FText::FromString(UTingPublisherSettings::GetPublisherToken()); })
                    .OnTextCommitted_Lambda([](const FText& NewText, ETextCommit::Type)
                    {
                        UTingPublisherSettings::SetPublisherToken(NewText.ToString());
                    })
                ]

                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::FolderLabel)))
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().FillWidth(1.0f)
                    [
                        SNew(SEditableTextBox)
                        .Text_Lambda([]() { return FText::FromString(GetDefault<UTingPublisherSettings>()->PackagedOutputDirectory); })
                        .OnTextCommitted_Lambda([](const FText& NewText, ETextCommit::Type)
                        {
                            UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                            S->PackagedOutputDirectory = NewText.ToString().TrimStartAndEnd();
                            S->SaveConfig();
                        })
                    ]
                    + SHorizontalBox::Slot().AutoWidth().Padding(6, 0, 0, 0)
                    [
                        SNew(SButton)
                        .Text(FText::FromString(TingText::Get(TingText::ELabel::BrowseBtn)))
                        .OnClicked(this, &STingPublisherTab::OnBrowseClicked)
                    ]
                ]

                // Executable + Working Dir
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::ExeLabel)))
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(SEditableTextBox)
                    .Text_Lambda([]() { return FText::FromString(GetDefault<UTingPublisherSettings>()->ExecutableRelativePath); })
                    .OnTextCommitted_Lambda([](const FText& NewText, ETextCommit::Type)
                    {
                        UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                        S->ExecutableRelativePath = NewText.ToString().TrimStartAndEnd();
                        S->SaveConfig();
                    })
                ]

                // Working directory
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::Work)))
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(SEditableTextBox)
                    .Text_Lambda([]() { return FText::FromString(GetDefault<UTingPublisherSettings>()->WorkingDirectory); })
                    .OnTextCommitted_Lambda([](const FText& NewText, ETextCommit::Type)
                    {
                        UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                        S->WorkingDirectory = NewText.ToString().TrimStartAndEnd();
                        S->SaveConfig();
                    })
                ]

                // Version
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::Version)))
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(SEditableTextBox)
                    .Text_Lambda([]() { return FText::FromString(GetDefault<UTingPublisherSettings>()->GetSemanticVersion()); })
                    .OnTextCommitted_Lambda([](const FText& NewText, ETextCommit::Type)
                    {
                        UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                        TArray<FString> Values;
                        NewText.ToString().ParseIntoArray(Values, TEXT("."), false);
                        if (Values.Num() != 3) return;
                        for (const auto& Part : Values)
                        {
                            if (Part.IsEmpty() || Part.Len() > 9) return;
                            for (const TCHAR Digit : Part) if (Digit < '0' || Digit > '9') return;
                        }
                        S->VersionMajor = FCString::Atoi(*Values[0]);
                        S->VersionMinor = FCString::Atoi(*Values[1]);
                        S->VersionPatch = FCString::Atoi(*Values[2]);
                        S->SaveConfig();
                    })
                ]

                // Release Name + Version Bump
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::ReleaseNameLabel)))
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().FillWidth(1.0f)
                    [
                        SNew(SEditableTextBox)
                        .Text_Lambda([]() { return FText::FromString(GetDefault<UTingPublisherSettings>()->ReleaseNameTemplate); })
                        .OnTextCommitted_Lambda([](const FText& NewText, ETextCommit::Type)
                        {
                            UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                            S->ReleaseNameTemplate = NewText.ToString();
                            S->SaveConfig();
                        })
                    ]
                    + SHorizontalBox::Slot().AutoWidth().Padding(6, 0, 0, 0)
                    [
                        SNew(SButton)
                        .Text_Lambda([]() { return FText::FromString(TingText::Get(TingText::ELabel::Patch) + TEXT(" (") + GetDefault<UTingPublisherSettings>()->GetSemanticVersion() + TEXT(")")); })
                        .OnClicked_Lambda([]()
                        {
                            GetMutableDefault<UTingPublisherSettings>()->BumpPatchVersion();
                            return FReply::Handled();
                        })
                    ]
                ]

                // Release Notes
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::ReleaseNotesLabel)))
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(SBox).MinDesiredHeight(64.0f)
                    [
                        SNew(SMultiLineEditableTextBox)
                        .Text_Lambda([]() { return FText::FromString(GetDefault<UTingPublisherSettings>()->ReleaseNotes); })
                        .OnTextCommitted_Lambda([](const FText& NewText, ETextCommit::Type)
                        {
                            UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                            S->ReleaseNotes = NewText.ToString();
                            S->SaveConfig();
                        })
                    ]
                ]

                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 10)
                [
                    SNew(SCheckBox)
                    .IsChecked_Lambda([]() { return GetDefault<UTingPublisherSettings>()->bAutoIncrementPatch ? ECheckBoxState::Checked : ECheckBoxState::Unchecked; })
                    .OnCheckStateChanged_Lambda([](ECheckBoxState State)
                    {
                        UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                        S->bAutoIncrementPatch = (State == ECheckBoxState::Checked);
                        S->SaveConfig();
                    })
                    [
                        SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::AutoBumpLabel)))
                    ]
                ]

                // Confirmed upload & Cancel
                + SVerticalBox::Slot().AutoHeight().Padding(0, 4, 0, 8)
                [
                    SNew(SHorizontalBox)
                    + SHorizontalBox::Slot().FillWidth(0.7f).Padding(0, 0, 6, 0)
                    [
                        SNew(SButton)
                        .HAlign(HAlign_Center)
                        .IsEnabled_Lambda([this]() { return SelectedPlatform.IsValid() && (!Client.IsValid() || !Client->IsRunning()); })
                        .Text(FText::FromString(TingText::Get(TingText::ELabel::UploadBtn)))
                        .OnClicked(this, &STingPublisherTab::OnUploadClicked)
                    ]
                    + SHorizontalBox::Slot().FillWidth(0.3f)
                    [
                        SNew(SButton)
                        .HAlign(HAlign_Center)
                        .IsEnabled_Lambda([this]() { return Client.IsValid() && Client->IsRunning(); })
                        .Text(FText::FromString(TingText::Get(TingText::ELabel::CancelBtn)))
                        .OnClicked_Lambda([this]()
                        {
                            if (Client.IsValid()) Client->Cancel();
                            return FReply::Handled();
                        })
                    ]
                ]

                // Progress
                + SVerticalBox::Slot().AutoHeight().Padding(0, 4)
                [
                    SNew(SProgressBar).Percent_Lambda([this]() { return ProgressFraction; })
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2, 0, 8)
                [
                    SNew(STextBlock).Text_Lambda([this]() { return FText::FromString(ProgressStatusText); })
                ]

                // Logs
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(STextBlock).Text(FText::FromString(TingText::Get(TingText::ELabel::LogLabel)))
                ]
                + SVerticalBox::Slot().AutoHeight().Padding(0, 2)
                [
                    SNew(SBox).MinDesiredHeight(140.0f).MaxDesiredHeight(220.0f)
                    [
                        SNew(SScrollBox)
                        + SScrollBox::Slot()
                        [
                            SNew(STextBlock)
                            .AutoWrapText(true)
                            .Text_Lambda([this]() { return FText::FromString(LogText); })
                        ]
                    ]
                ]
            ]
        ];
    }

    void LoadRecovery()
    {
        LogText.Reset();
        ProgressFraction = 0.0f;
        ProgressStatusText = TingText::Get(TingText::ELabel::Idle);
        const UTingPublisherSettings* Settings = GetDefault<UTingPublisherSettings>();
        const FString Key = FTingPublisherClient::RecoveryKey(Settings->GameId, Settings->GetChannelString(), Settings->GetApiPlatformString());
        FString LastDraft;
        FGuid Previous;
        if (!Key.IsEmpty() && GConfig->GetString(TEXT("TingPublisher"), *Key, LastDraft, GEditorPerProjectIni)
            && FGuid::ParseExact(LastDraft, EGuidFormats::DigitsWithHyphens, Previous) && Previous.IsValid())
        {
            LogText = TingText::Get(TingText::ELabel::Draft) + TEXT(" ") + LastDraft;
        }
    }

    void StartUpload()
    {
        if (Client.IsValid() && Client->IsRunning())
        {
            AppendLog(TingText::Get(TingText::ELabel::Transfer));
            return;
        }

        UTingPublisherSettings* Settings = GetMutableDefault<UTingPublisherSettings>();
        FTingPublishParams Params;
        Params.ApiOrigin = TEXT("https://ting.gg");
        Params.PublisherToken = UTingPublisherSettings::GetPublisherToken();
        Params.GameId = Settings->GameId;
        Params.Channel = Settings->GetChannelString();
        Params.Platform = Settings->GetApiPlatformString();
        Params.BuildDirectory = Settings->ResolvePackagedDirectory();
        Params.ExecutableRelativePath = Settings->ExecutableRelativePath;
        Params.WorkingDirectory = Settings->WorkingDirectory;
        Params.ReleaseName = Settings->FormatReleaseName();
        Params.ReleaseNotes = Settings->ReleaseNotes;

        if (Settings->PackagedOutputDirectory.TrimStartAndEnd().IsEmpty() || Params.ExecutableRelativePath.IsEmpty())
        {
            AppendLog(TingText::Get(TingText::ELabel::Inventory));
            return;
        }
        const FString Summary = TingText::Get(TingText::ELabel::Confirm) + TEXT("\n") + Params.GameId + TEXT(" / ") + Params.Channel + TEXT(" / ") + Params.Platform
            + TEXT("\n") + Params.BuildDirectory + TEXT("\n") + Params.ExecutableRelativePath + TEXT("\n") + Params.ReleaseName;
        if (FMessageDialog::Open(EAppMsgType::YesNo, FText::FromString(Summary)) != EAppReturnType::Yes) return;
        const bool bBump = Settings->bAutoIncrementPatch;
        const FString Version = Settings->GetSemanticVersion();
        const FString Scope = FTingPublisherClient::RecoveryKey(Params.GameId, Params.Channel, Params.Platform);
        ProgressFraction = 0.0f;
        ProgressStatusText = TingText::Get(TingText::ELabel::Scanning);


        Client = MakeShared<FTingPublisherClient>();
        TWeakPtr<STingPublisherTab> WeakTab = SharedThis(this);

        Client->StartPublish(
            Params,
            FTingOnProgress::CreateLambda([WeakTab](const FTingPublishProgress& Progress)
            {
                if (TSharedPtr<STingPublisherTab> Tab = WeakTab.Pin())
                {
                    Tab->ProgressFraction = Progress.Fraction;
                    Tab->ProgressStatusText = FString::Printf(TEXT("%s: %s"), *Progress.Stage, *Progress.Detail);
                }
            }),
            FTingOnLog::CreateLambda([WeakTab](const FString& Line)
            {
                if (TSharedPtr<STingPublisherTab> Tab = WeakTab.Pin())
                {
                    Tab->AppendLog(Line);
                }
            }),
            FTingOnComplete::CreateLambda([WeakTab, Version, bBump, Scope](const FTingPublishOutcome& Outcome)
            {
                if (TSharedPtr<STingPublisherTab> Tab = WeakTab.Pin())
                {
                    if (Outcome.bSuccess)
                    {
                        auto* Current = GetMutableDefault<UTingPublisherSettings>();
                        if (bBump && Current->bAutoIncrementPatch && Current->GetSemanticVersion() == Version
                            && Scope == FTingPublisherClient::RecoveryKey(Current->GameId, Current->GetChannelString(), Current->GetApiPlatformString()))
                            Current->BumpPatchVersion();
                        Tab->ProgressFraction = 1.0f;
                        Tab->ProgressStatusText = TingText::Get(TingText::ELabel::Done) + TEXT(" ") + Outcome.ReleaseId;
                    }
                    else
                    {
                        Tab->ProgressStatusText = Outcome.ErrorMessage;
                    }
                }
            }));
    }

private:
    FReply OnBrowseClicked()
    {
        IDesktopPlatform* DesktopPlatform = FDesktopPlatformModule::Get();
        if (DesktopPlatform)
        {
            FString ChosenFolder;
            const void* ParentWindowHandle = FSlateApplication::Get().FindBestParentWindowHandleForDialogs(nullptr);
            if (DesktopPlatform->OpenDirectoryDialog(ParentWindowHandle, TingText::Get(TingText::ELabel::FolderLabel), GetDefault<UTingPublisherSettings>()->ResolvePackagedDirectory(), ChosenFolder))
            {
                UTingPublisherSettings* S = GetMutableDefault<UTingPublisherSettings>();
                S->PackagedOutputDirectory = ChosenFolder;
                S->SaveConfig();
            }
        }
        return FReply::Handled();
    }

    FReply OnUploadClicked()
    {
        StartUpload();
        return FReply::Handled();
    }

    void AppendLog(const FString& Line)
    {
        if (LogText.Len() > 4096) LogText.Reset();
        if (!LogText.IsEmpty())
        {
            LogText += TEXT("\n");
        }
        LogText += FString::Printf(TEXT("[%s] %s"), *FDateTime::Now().ToString(TEXT("%H:%M:%S")), *Line);
    }

    TArray<TSharedPtr<FString>> ChannelOptions;
    TArray<TSharedPtr<FString>> PlatformOptions;
    TSharedPtr<FString> SelectedChannel;
    TSharedPtr<FString> SelectedPlatform;

    TSharedPtr<FTingPublisherClient> Client;
    float ProgressFraction = 0.0f;
    FString ProgressStatusText = TingText::Get(TingText::ELabel::Idle);
    FString LogText;
};

void FTingPublisherModule::StartupModule()
{
    FGlobalTabmanager::Get()->RegisterNomadTabSpawner(
        TabName,
        FOnSpawnTab::CreateRaw(this, &FTingPublisherModule::SpawnPublisherTab))
        .SetDisplayName(LOCTEXT("TabTitle", "Ting.gg Publisher"))
        .SetMenuType(ETabSpawnerMenuType::Enabled)
        .SetGroup(WorkspaceMenu::GetMenuStructure().GetToolsCategory());

    UToolMenus::RegisterStartupCallback(FSimpleMulticastDelegate::FDelegate::CreateRaw(this, &FTingPublisherModule::RegisterMenus));

}

void FTingPublisherModule::ShutdownModule()
{
    UToolMenus::UnRegisterStartupCallback(this);
    UToolMenus::UnregisterOwner(this);
    FGlobalTabmanager::Get()->UnregisterNomadTabSpawner(TabName);
}

void FTingPublisherModule::RegisterMenus()
{
    FToolMenuOwnerScoped OwnerScoped(this);
    UToolMenu* WindowMenu = UToolMenus::Get()->ExtendMenu(TEXT("LevelEditor.MainMenu.Window"));
    if (WindowMenu)
    {
        FToolMenuSection& Section = WindowMenu->FindOrAddSection(TEXT("WindowLayout"));
        Section.AddMenuEntry(
            TEXT("OpenTingPublisher"),
            LOCTEXT("MenuTitle", "Ting.gg Publisher"),
            FText::FromString(TingText::Get(TingText::ELabel::UploadBtn)),
            FSlateIcon(),
            FUIAction(FExecuteAction::CreateLambda([]()
            {
                FGlobalTabmanager::Get()->TryInvokeTab(FTingPublisherModule::TabName);
            })));
    }
}

TSharedRef<SDockTab> FTingPublisherModule::SpawnPublisherTab(const FSpawnTabArgs&)
{
    TSharedRef<STingPublisherTab> TabWidget = SNew(STingPublisherTab);
    ActiveTab = TabWidget;

    return SNew(SDockTab)
        .TabRole(ETabRole::NomadTab)
        [
            TabWidget
        ];
}

#undef LOCTEXT_NAMESPACE

IMPLEMENT_MODULE(FTingPublisherModule, TingPublisher)

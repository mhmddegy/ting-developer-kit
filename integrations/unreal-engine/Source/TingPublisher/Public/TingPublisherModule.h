#pragma once

#include "CoreMinimal.h"
#include "Modules/ModuleManager.h"

class SDockTab;
class FSpawnTabArgs;
class STingPublisherTab;

class FTingPublisherModule : public IModuleInterface
{
public:
    virtual void StartupModule() override;
    virtual void ShutdownModule() override;


    static const FName TabName;

private:
    void RegisterMenus();
    TSharedRef<SDockTab> SpawnPublisherTab(const FSpawnTabArgs& SpawnTabArgs);

    TWeakPtr<STingPublisherTab> ActiveTab;
};

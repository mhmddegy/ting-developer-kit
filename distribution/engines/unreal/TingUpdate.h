#pragma once
#include "CoreMinimal.h"
#include "Async/Async.h"
#include "ting_updater.h"

// In a separate launcher target, keep one shared job until OnFinished.
// Bind callbacks with weak object references if the launcher can close early.
class FTingUpdate : public TSharedFromThis<FTingUpdate, ESPMode::ThreadSafe>
{
    FCriticalSection Mutex;
    ting_session* Session = nullptr;
    TFunction<void(FString)> Event;
    TFunction<void(int32)> Finished;

    static void Receive(const ting_event* E, void* Context)
    {
        auto Self = static_cast<FTingUpdate*>(Context)->AsShared();
        FString Json(UTF8_TO_TCHAR(E->json));
        AsyncTask(ENamedThreads::GameThread, [Self, Json = MoveTemp(Json)]() {
            if (Self->Event) Self->Event(Json);
        });
    }
public:
    static TSharedPtr<FTingUpdate, ESPMode::ThreadSafe> Start(
        const FString& Binary, const FString& Action, const FString& Config, const FString& Directory,
        const FString& Locale, TFunction<void(FString)> OnEvent, TFunction<void(int32)> OnFinished)
    {
        auto Job = MakeShared<FTingUpdate, ESPMode::ThreadSafe>();
        Job->Event = MoveTemp(OnEvent);
        Job->Finished = MoveTemp(OnFinished);
        if (ting_start(&Job->Session, TCHAR_TO_UTF8(*Binary), TCHAR_TO_UTF8(*Action),
                       TCHAR_TO_UTF8(*Config), TCHAR_TO_UTF8(*Directory), TCHAR_TO_UTF8(*Locale)) != TING_OK)
            return nullptr;
        Async(EAsyncExecution::Thread, [Job]() {
            const auto Status = ting_wait(Job->Session, &FTingUpdate::Receive, &Job.Get());
            {
                FScopeLock Guard(&Job->Mutex);
                ting_close(Job->Session);
                Job->Session = nullptr;
            }
            AsyncTask(ENamedThreads::GameThread, [Job, Status]() {
                if (Job->Finished) Job->Finished(static_cast<int32>(Status));
            });
        });
        return Job;
    }
    bool Control(const FString& Command)
    {
        FScopeLock Guard(&Mutex);
        return Session && ting_control(Session, TCHAR_TO_UTF8(*Command)) == TING_OK;
    }
};

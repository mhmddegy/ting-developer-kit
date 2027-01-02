# Unreal Engine 5 launcher example

Build the [native binding](../../native/) for your launcher target. Add its include directory to `PublicIncludePaths` and the compiled library to `PublicAdditionalLibraries` in your launcher's Build.cs. Stage runtime libraries and the verified executable and configuration as external files. Include TingUpdate.h in a launcher module that depends on Core.

```cpp
auto Job = FTingUpdate::Start(BinaryPath, TEXT("update"), ConfigPath, GameDir,
    TEXT("en"), [](FString Json) { /* Decode and display progress on the game thread. */ },
    [](int32 Status) { /* Check TING_OK and the terminal result. */ });
if (!Job.IsValid()) { /* Show a local startup error. */ }
```

Keep the returned job as a member while running. Call `Job->Control(TEXT("pause"))`, `resume` or `cancel` from your buttons. Use a fresh job for `check`, `repair`, `launch` or `news`. This preview header requires verification with your Unreal target before shipping.

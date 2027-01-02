# Engine-based desktop launcher examples

These source previews run in a separate Windows or Linux x64 launcher application. A running game should exit before its installation is updated. Keep the updater, launcher, player saves and trusted configuration outside the game directory.

Build the [native binding](../native/) for your launcher platform. Bundle the verified `ting-updater` executable, its trusted configuration and any native library your launcher links against. These examples use the C ABI and return the same [event protocol](../PROTOCOL.md) to the UI. No publisher token is needed.

- [Unity desktop with Mono](unity/)
- [Godot 4 with C#](godot/)
- [Unreal Engine 5 C++](unreal/)

For editor tools that **publish** the build, see [the separate integrations](https://github.com/mhmddegy/ting-developer-kit/tree/main/integrations).

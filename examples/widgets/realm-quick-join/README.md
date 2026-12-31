# Realm status and Quick Join

In Studio Preview, this card uses `serverStatus.read` to display a realm’s player count. **Quick Join** is unavailable when the realm is offline or the host is busy. The widget reads the busy flag via `launcher.state.read`.

When the realm is online, click **Quick Join** to send a simulated `launcher.play` request. Set `launchArgs` to an argument your game accepts. The example sends `--realm=eu`.

Validate the files offline from the repository root with the [Go CLI](../../../cli/README.md).

```sh
ting-publisher studio widget validate -dir examples/widgets/realm-quick-join
```

Custom JavaScript widgets run in isolated Studio previews and remain disabled in desktop launchers.

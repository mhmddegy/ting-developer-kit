# Modpack profile picker

In Studio Preview, select **Lite**, **Standard** or **Ultra**. The widget remembers the selection using `storage.widgetState` and restores it when mounted with the same storage. A selection you make while storage is loading takes priority.

**Launch Profile** sends a simulated `launcher.play` request with the corresponding `--profile=lite`, `--profile=standard` or `--profile=ultra` argument. It reads `launcher.state.read` to disable the button while the host is busy.

Validate the files offline from the repository root with the [Go CLI](../../../cli/README.md).

```sh
ting-publisher studio widget validate -dir examples/widgets/modpack-picker
```

Custom JavaScript widgets run in isolated Studio previews and remain disabled in desktop launchers.

# Season countdown

Open the widget in Studio Preview. Set `targetIso` to an ISO timestamp with a time zone, such as `2027-01-15T18:00:00Z`. The counter shows the time remaining and turns into **Season live** when the date passes. An invalid date prompts you to correct it.

**View Patch Notes** requests `navigation.page`. The default destination is `patch-notes`, available in all five [launcher examples](../../launchers/). Set `targetPageId` to an existing page on your own launcher.

Validate the files offline from the repository root with the [Go CLI](../../../cli/README.md).

```sh
ting-publisher studio widget validate -dir examples/widgets/season-countdown
```

Custom JavaScript widgets run in isolated Studio previews and remain disabled in desktop launchers.

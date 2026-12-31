# Ting Developer Kit v2.0.0

Build and preview game launchers with the [Ting Developer Kit](https://github.com/mhmddegy/ting-developer-kit/tree/v2.0.0). The developer tools are MIT licensed. The hosted platform has a free design tier and paid production publishing.

[Try Aether’s Edge in your browser](https://ting.gg/templates?demo=scifi) · [Download the editable project](https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/aethers-edge.tingstudio)

## Try the kit

1. Download a `.tingstudio` file below, or import one of the [five launcher examples](https://github.com/mhmddegy/ting-developer-kit/tree/v2.0.0/examples/launchers) into a fresh Studio draft. Try its ten pages, navigation, news, patch notes and download states.
2. Connect to [hosted MCP](https://ting.gg/mcp) or install the local server. Local stdio exposes 37 tools. Hosted access depends on your token and scopes.
3. Use the compiled SDK or Go CLI for automation. Follow the [quick start](https://github.com/mhmddegy/ting-developer-kit/blob/v2.0.0/README.md) and the [interactive reference](https://ting.gg/docs/api).

## Install from npm

Use Node.js 22.18 or later. Add the [Studio SDK](https://www.npmjs.com/package/@ting-gg/studio-sdk) to your app, or install the [MCP server](https://www.npmjs.com/package/@ting-gg/mcp) for local automation.

```sh
npm install --save-exact @ting-gg/studio-sdk@1.0.0
npm install --global @ting-gg/mcp@2.0.0
```

For a local MCP client, set the command to `ting-mcp` and the arguments to `["--stdio"]`. Keep your project credentials outside the client configuration you share.

## Included

- `@ting-gg/mcp` 2.0.0 with launcher recipes, template saving and approval listing.
- `@ting-gg/studio-sdk` 1.0.0 with ES modules, declarations, Widget SDK, schemas and bridge helpers.
- `ting-publisher` Go CLI source, editor integrations for Unity, Unreal Engine and Godot, and four AI provider bundles.
- OpenAPI 3.1 with 89 operations, ten languages, three example widgets and CI workflows.

Verify downloaded assets against `SHA256SUMS.txt`. Windows and Linux launchers are available. macOS is coming soon. Custom widget scripts run only in the Studio preview sandbox.

## Source archive update

On 31 December 2026, we consolidated the repository history and refreshed the launcher previews. The `v2.0.0` tag now points to the consolidated source. GitHub’s generated source ZIP and tarball have changed. The twelve attached files and both npm packages are unchanged. If you pinned the previous source, keep any local changes and clone the new tag into a separate folder.

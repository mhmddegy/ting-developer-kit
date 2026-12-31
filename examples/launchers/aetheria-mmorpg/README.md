# Aetheria · Package compatibility example

This four-page sample demonstrates bundled assets and a sandboxed widget. For the current MMORPG design, [try Eldoria](https://ting.gg/templates?demo=mmorpg) or [browse all five projects](../).

A sanitized **Ting Studio** canonical project (`ting.studio-project.v1`) packaged as `aetheria-mmorpg.tingstudio` (`ting.studio-package.v1`).

This launcher was created during Ting's black-box MCP workflow verification using public Ting Studio MCP operations, then sanitized for public distribution (example UUID `00000000-0000-4000-8000-00000000a001`, zero credentials, zero test database identifiers, zero private URLs).

## Included contents

- **4 pages:** Home, News, Server Status, Settings
- **89 nodes & 2 reusable components:** `realm-status-card`, `chronicle-news-card`
- **Scoped CSS:** global and component stylesheets
- **4 bundled PNG assets:** crest, floating citadel backdrop, realm badge, expansion banner
- **1 sandboxed widget:** `aetheria-player-stats` (`ting.widget.v1`)

## How to inspect & import

1. Open [Ting Studio](https://ting.gg/studio) (free account — no subscription required to import, edit, preview, or export).
2. Click **Import / Export → Import** and select `aetheria-mmorpg.tingstudio`.
3. Preview the launcher across desktop and compact viewports, or inspect `project.json` directly against [`contracts/schemas/studio-project.v1.json`](../../../contracts/schemas/studio-project.v1.json).

> **Note:** Custom JavaScript widget execution in production desktop runtimes is currently disabled by default while native cross-OS runtime security verification completes. Widgets execute safely in the isolated Studio preview sandbox.

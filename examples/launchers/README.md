# Five launcher projects

Click a preview to try the launcher in your browser. **Download** gives you an editable `.tingstudio` file with ten pages. Each project name in the table below links to its `ting.studio-project.v1` source.

[![Aether’s Edge launcher preview](../../docs/images/starter-scifi.webp)](https://ting.gg/templates?demo=scifi)

**Aether’s Edge** · Sci-fi · [Demo](https://ting.gg/templates?demo=scifi) · [Download](https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/aethers-edge.tingstudio)

| **Eldoria** · MMORPG · [Demo](https://ting.gg/templates?demo=mmorpg) · [Download](https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/eldoria.tingstudio) | **Strike Vector** · FPS · [Demo](https://ting.gg/templates?demo=fps) · [Download](https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/strike-vector.tingstudio) |
| --- | --- |
| [![Eldoria launcher preview](../../docs/images/starter-mmorpg.webp)](https://ting.gg/templates?demo=mmorpg) | [![Strike Vector launcher preview](../../docs/images/starter-fps.webp)](https://ting.gg/templates?demo=fps) |
| **Valiant Shield** · Action RPG · [Demo](https://ting.gg/templates?demo=rpg) · [Download](https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/valiant-shield.tingstudio) | **CraftRealm** · Voxel sandbox · [Demo](https://ting.gg/templates?demo=minecraft) · [Download](https://github.com/mhmddegy/ting-developer-kit/releases/download/v2.0.0/craftrealm.tingstudio) |
| [![Valiant Shield launcher preview](../../docs/images/starter-rpg.webp)](https://ting.gg/templates?demo=rpg) | [![CraftRealm launcher preview](../../docs/images/starter-minecraft.webp)](https://ting.gg/templates?demo=minecraft) |

## Explore each project

| Project | Genre | Try this in Preview |
| --- | --- | --- |
| [Valiant Shield](valiant-shield/project.json) | Action RPG | Open Campaign and choose a route. Read the Bastion siege update. |
| [Eldoria](eldoria/project.json) | MMORPG | Visit Realms, select Moonfen or Starfall and return to Enter world. |
| [Strike Vector](strike-vector/project.json) | Competitive FPS | Open Seasons and compare Nightfall with Breakwater. Preview the Deploy state. |
| [CraftRealm](craftrealm/project.json) | Voxel sandbox | Switch between Skyforge and Skyforge Lite in Profiles. |
| [Aether’s Edge](aethers-edge/project.json) | Science fiction | Choose a chapter and follow the news link to the zero-gravity circuit. |

## Open a design

1. Sign in to [Ting Studio](https://ting.gg/studio?tab=designer) and select a fresh draft. Export a backup first if the draft contains work you want to keep.
2. In Launcher Designer, open **Import / Export**, select **Import** and choose the downloaded `.tingstudio` file or the raw `project.json`. Check the project preview and confirm the import into your draft.
3. Open **Preview**. Follow a news story and return to News. Open Patch notes, read the current and earlier entries, and return to the list. Try the transfer preview to see the progress display.
4. Change the title, button art and sample copy. Replace the sample profile names and configure your own destinations before publishing. Saving a design and publishing a game are separate steps.

The projects reference built-in artwork under `/launchers/`. Studio resolves these paths. These files contain neither the artwork itself nor a game build. The stories, releases and choices are examples. Selecting a profile in Preview demonstrates navigation and selection, without contacting a real server. The Play and Settings actions use the launcher host.

The [Aetheria compatibility example](aetheria-mmorpg/) is a separate four-page project with a bundled widget and images. Use its `.tingstudio` archive to import the supplied media.

## Check a local checkout

From the repository root, run the offline checks with Node.js 22.18 or later. They validate the projects and widget files with the SDK and check page reachability, button actions, transfer controls and preset paths.

```sh
node examples/verify.mjs
```

With the [Go CLI](../../cli/README.md) on your PATH you can also validate one file without signing in.

```sh
ting-publisher studio projects validate -file examples/launchers/eldoria/project.json
```

For the complete visual and behavior check, use Studio Preview. Custom JavaScript widgets run in isolated Studio previews and remain disabled in desktop launchers.

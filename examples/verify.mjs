// Run from a checkout with Node 22.18+ using node examples/verify.mjs.
// All data is local. This never runs a game, widget or publishing workflow.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { validateStudioProjectOffline, validateWidgetManifestOffline } from '../sdk/src/schemas.ts';

const text = file => readFileSync(new URL(file, import.meta.url), 'utf8');
const json = file => JSON.parse(text(file));
const projects = [
  ['valiant-shield', 'rpg', 'valiant-shield.png'],
  ['eldoria', 'mmorpg', 'eldoria.png'],
  ['strike-vector', 'fps', 'strike-vector.jpg'],
  ['craftrealm', 'minecraft', 'craft-realm.jpg'],
  ['aethers-edge', 'scifi', 'aethers-edge.png'],
];

for (const [folder, preset, background] of projects) {
  const p = json(`launchers/${folder}/project.json`);
  const result = validateStudioProjectOffline(p);
  assert.ok(result.valid, JSON.stringify(result.diagnostics));
  assert.equal(p.templateLink.templateId, preset);
  assert.equal(p.metadata.gameId, undefined);
  assert.equal(p.metadata.discordRpc?.enabled, false);
  assert.equal(p.pages.length, 10);
  assert.deepEqual(p.pages.filter(page => page.isHome).map(page => page.id), ['home']);
  const assets = p.assets.items;
  const artwork = {
    'asset-bg': background,
    'kit-face': `kit-${preset}-play.webp`,
    'kit-crest': `kit-${preset}-crest.webp`,
    ...(preset === 'rpg' ? { 'kit-banner': 'kit-rpg-banner.webp' } : {}),
  };
  assert.deepEqual(Object.keys(assets).sort(), Object.keys(artwork).sort());
  for (const [id, filename] of Object.entries(artwork)) {
    assert.deepEqual(assets[id].source, { kind: 'builtin-preset', path: '/launchers/' + filename });
    assert.match(assets[id].sha256, /^[a-f0-9]{64}$/);
  }

  const menu = p.navigation.menus['main-nav'];
  const reachable = new Set(menu.items.map(item => item.target.pageId));
  assert.equal(reachable.size, 6);
  for (const page of p.pages) {
    assert.equal(p.nodes[page.rootNodeId].pageScope, page.id);
    assert.equal(page.artboard.background.assetId, 'asset-bg');
  }
  for (const node of Object.values(p.nodes)) {
    if (node.props.assetId) assert.ok(Object.hasOwn(assets, node.props.assetId), node.id);
    for (const child of node.children) assert.equal(p.nodes[child].parentId, node.id);
  }
  // Set iterators also visit newly added destinations, including article pages.
  for (const pageId of reachable) {
    for (const node of Object.values(p.nodes)) {
      if (node.pageScope !== 'all' && node.pageScope !== pageId) continue;
      for (const { action } of node.interactions) {
        if (action.type === 'navigatePage') reachable.add(action.pageId);
      }
    }
  }
  assert.deepEqual(reachable, new Set(p.pages.map(page => page.id)));
  const action = id => p.nodes[id].interactions.find(i => i.trigger === 'click').action;
  assert.equal(action('tpl-play').type, 'play');
  assert.equal(p.nodes['tpl-play'].props.assetId, 'kit-face');
  assert.equal(p.nodes['tpl-progress'].props.transferOnly, true);
  assert.equal(p.nodes['starter-profiles'].props.targetPageId, 'home');
  assert.equal(action('back-release').pageId, 'patch-notes');
  assert.equal(action('back-previous').pageId, 'patch-notes');
  assert.deepEqual([0, 1, 2].map(i => action('setting-' + i).type), ['toggleSettings', 'chooseFolder', 'install']);
  console.log(`${p.metadata.name} • ${result.pageCount} pages • ${result.nodeCount} nodes`);
}

const showcase = validateStudioProjectOffline(json('launchers/aetheria-mmorpg/project.json'));
assert.ok(showcase.valid, JSON.stringify(showcase.diagnostics));
console.log('Aetheria • additional MMORPG example');

for (const id of ['realm-quick-join', 'modpack-picker', 'season-countdown']) {
  const path = 'widgets/' + id + '/';
  const manifest = json(path + 'manifest.json');
  assert.equal(manifest.id, id);
  assert.deepEqual(manifest.files, { js: 'widget.js', css: 'widget.css', html: 'index.html' });
  const bundle = { js: text(path + 'widget.js'), css: text(path + 'widget.css'), html: text(path + 'index.html') };
  const result = validateWidgetManifestOffline(manifest, bundle);
  assert.ok(result.valid, JSON.stringify(result.diagnostics));
  assert.match(bundle.html, /id="ting-widget-root"/);
  assert.match(bundle.js, /window\.TingWidget\.define\(/);
  const used = new Set([...bundle.js.matchAll(/\.invoke\('([^']+)'/g)].map(match => match[1]));
  for (const capability of used) assert.ok(manifest.capabilities.includes(capability), id + ' needs ' + capability);
  console.log(id + ' • manifest and bundle validated');
}

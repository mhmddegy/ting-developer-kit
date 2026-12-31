import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const engineManifest = JSON.parse(fs.readFileSync(new URL('../contracts/engine-packages.json', import.meta.url), 'utf8'));
const { editorPackages, integrationEngines } = engineManifest;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = __dirname;

const REQUIRED_FILES = integrationEngines.flatMap(engine => {
  const {files} = editorPackages[engine];
  assert.deepEqual(files, [...new Set(files)].sort(), engine + ': release files must be unique and sorted');
  return files.map(file => engine + '/' + file);
});

function readText(relPath) {
  const full = path.join(ROOT, relPath);
  assert.ok(fs.existsSync(full), `Missing required file: ${relPath}`);
  return fs.readFileSync(full, 'utf8');
}

function validateJson(relPath) {
  const raw = readText(relPath);
  try {
    return JSON.parse(raw);
  } catch (err) {
    assert.fail(`Invalid JSON in ${relPath}: ${err.message}`);
  }
}

function validateIniCfg(relPath) {
  const raw = readText(relPath);
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith(';') && !l.startsWith('#'));
  assert.ok(lines.includes('[plugin]'), `${relPath} must contain [plugin] header`);
  const entries = {};
  for (const line of lines) {
    if (line.startsWith('[')) continue;
    const eq = line.indexOf('=');
    assert.ok(eq > 0, `Malformed config line in ${relPath}: ${line}`);
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim().replace(/^"(.*)"$/, '$1');
    entries[key] = val;
  }
  return entries;
}

const { uploads } = JSON.parse(fs.readFileSync(new URL('../contracts/cli-limits.json', import.meta.url), 'utf8'));
function assertPublisherContracts(name, combinedSource) {
  const deliveryBytes = combinedSource.match(/(?:DeliveryUrlBytes|DELIVERY_URL_BYTES) :?= (\d+)/);
  assert.equal(Number(deliveryBytes?.[1]), uploads.defaultDeliveryUrlJsonBytes - 2, name + ': delivery URL budget');
  assert.match(combinedSource, /budget :?= 512/i, name + ': manifest header budget');
  assert.ok(combinedSource.includes(`+ 1024 >= ${uploads.maxEnvelopeBytes}`), name + ': envelope size limit');
  const requiredPaths = [
    '/api/v1/publisher/drafts',
    '/api/v1/publisher/uploads',
    '/api/v1/publisher/promotions',
  ];
  for (const endpoint of requiredPaths) {
    assert.ok(
      combinedSource.includes(endpoint),
      `${name}: must reference Publisher v1 endpoint ${endpoint}`
    );
  }

  for (const action of ['attach', 'seal', 'publish']) {
    assert.ok(
      combinedSource.includes(`"${action}"`),
      `${name}: must implement draft action "${action}"`
    );
  }

  for (const platform of ['windows-x64', 'linux-x64', 'macos-arm64', 'macos-x64']) {
    assert.ok(
      combinedSource.includes(platform),
      `${name}: must support target platform "${platform}"`
    );
  }

  assert.ok(
    (combinedSource.includes('"platform"') || combinedSource.includes('\\"platform\\"')) &&
      combinedSource.includes('"busy"'),
    `${name}: must pass "platform" in draft creation and handle "busy" upload completion retry`
  );

  assert.ok(
    combinedSource.includes('https://'),
    `${name}: must enforce https://`
  );
  assert.ok(
    combinedSource.includes('8 * 1024 * 1024') || combinedSource.includes('8LL * 1024LL * 1024LL'),
    `${name}: must define 8 MiB multipart chunk size`
  );
  assert.ok(
    combinedSource.includes('Authorization') && (combinedSource.includes('Bearer ') || combinedSource.includes('AuthenticationHeaderValue("Bearer",')),
    `${name}: must send Authorization: Bearer token header`
  );
  assert.ok(
    combinedSource.includes('ting_pub_'),
    `${name}: must validate ting_pub_ token prefix`
  );

  // Guard against accidentally committing a real scoped token into source/assets
  assert.ok(
    !/ting_pub_[A-Za-z0-9_-]{12,}/.test(combinedSource),
    `${name}: contains a hardcoded ting_pub_ secret token!`
  );

  // Guard against leaking internal storage vendor / R2 terminology in shipped plugins
  for (const pat of [/Cloudflare/i, /\bR2\b/, /8\s*MiB/i]) {
    assert.ok(
      !pat.test(combinedSource),
      `${name}: leaked internal vendor/stack term matching ${pat}`
    );
  }
}

function checkTranslations() {
  for (const engine of integrationEngines) {
    const sections = readText(engine + '/README.md').split(/^## /m).slice(1);
    assert.deepEqual(sections.map(section => section.split(/\r?\n/)[0]),
      ['English', 'Deutsch', 'Español', 'Italiano', 'العربية', '中文', '日本語', '한국어', 'Français', 'Polski'], engine + ': missing localized setup');
    for (const section of sections) {
      for (const fact of ['150', 'UTF-16', '.env', 'x64', 'macOS', 'CLI']) {
        assert.ok(section.includes(fact), engine + ': missing operating guidance on ' + fact);
      }
    }
  }
  const code = engine => editorPackages[engine].files
    .filter(p => /\.(?:cs|h|cpp|gd)$/.test(p)).map(p => readText(engine + '/' + p)).join('\n');
  function verify(engine, rows, keys) {
    assert.ok(rows.size >= 20, engine + ': missing editor catalog');
    for (const [label, translations] of rows) {
      assert.equal(translations.length, 10, engine + '/' + label);
      assert.ok(translations.every(t => t.trim()), engine + '/' + label + ': empty translation');
    }
    for (const [, key] of keys) assert.ok(rows.has(key), engine + ': missing ' + key);
    console.log('   ' + engine + ' · ' + rows.size + ' entries × 10 locales');
  }

  const unity = code('unity');
  const ue = code('unreal-engine');
  const godot = code('godot');
  const csRows = new Map();
  for (const [,key,values] of unity.matchAll(/\{\s*"([^"]+)",\s*new\[\]\s*\{([^\n]+?)\}\s*\}/g)) {
    csRows.set(key, JSON.parse('[' + values + ']'));
  }
  verify('unity', csRows, unity.matchAll(/\bT\("([^"]+)"\)/g));
  for (const [,label] of unity.matchAll(/(?:Report\(onProgress, |Stage = )"([^"]+)"/g)) {
    assert.ok(csRows.has(label.trim()), 'Missing Unity progress message ' + label);
  }
  const ueKeys = ue.match(/enum class ELabel \{([^}]+)\}/)[1].split(',').map(k => k.trim());
  const ueRows = new Map();
  for (const [,values,key] of ue.matchAll(/\{\s*(TEXT\("[^\n]+?)\s*\},\s*\/\/ (\w+)\s*$/gm)) {
    ueRows.set(key, [...values.matchAll(/TEXT\("([^"]*)"\)/g)].map(m => m[1]));
  }
  assert.deepEqual([...ueRows.keys()], ueKeys, 'UE labels and translation rows must stay in the same order');
  verify('unreal-engine', ueRows, ue.matchAll(/ELabel::(\w+)/g));
  const gdRows = new Map();
  for (const [,key,values] of godot.matchAll(/^\s*"(\w+)": "([^"\n]+\|[^"\n]+)",/gm)) {
    gdRows.set(key,values.split('|'));
  }
  verify('godot', gdRows, godot.matchAll(/_text\("([^"]+)"\)/g));
}

function run() {
  console.log('1. Checking required files...');
  for (const rel of REQUIRED_FILES) {
    const content = readText(rel);
    assert.ok(content.trim() && !content.includes('\0'), 'Invalid release file ' + rel);
    assert.doesNotMatch(content, /ting_pub_[A-Za-z0-9_-]{12,}|Cloudflare|\bR2\b|8\s*MiB/i, rel);
    assert.ok(fs.lstatSync(path.join(ROOT, rel)).isFile(), 'Expected a regular file ' + rel);
  }
  console.log(`   OK (${REQUIRED_FILES.length} files present)`);

  console.log('2. Validating manifests...');
  const unityPkg = validateJson('unity/package.json');
  assert.equal(unityPkg.name, 'gg.ting.publisher');
  assert.equal(unityPkg.unity, '2020.3');

  const unityAsmdef = validateJson('unity/Editor/gg.ting.publisher.Editor.asmdef');
  assert.equal(unityAsmdef.name, 'gg.ting.publisher.Editor');
  assert.deepEqual(unityAsmdef.includePlatforms, ['Editor']);

  const uePlugin = validateJson('unreal-engine/TingPublisher.uplugin');
  // A source plugin builds against the host editor. An exact EngineVersion
  // causes newer UE5 releases to skip loading in unattended builds.
  assert.equal(uePlugin.EngineVersion, undefined);
  assert.ok(Array.isArray(uePlugin.Modules) && uePlugin.Modules.length === 1);
  assert.equal(uePlugin.Modules[0].Name, 'TingPublisher');
  assert.equal(uePlugin.Modules[0].Type, 'Editor');
  assert.deepEqual(uePlugin.Modules[0].PlatformAllowList, ['Win64', 'Linux', 'Mac']);

  const godotCfg = validateIniCfg('godot/addons/ting_publisher/plugin.cfg');
  assert.equal(godotCfg.name, 'Ting.gg Publisher');
  assert.equal(godotCfg.script, 'ting_publisher.gd');
  console.log('   OK (Unity package.json/asmdef, UE5 .uplugin, Godot plugin.cfg valid)');

  console.log('3. Validating Unity plugin contracts & secret isolation...');
  const unitySettings = readText('unity/Editor/TingPublisherSettings.cs');
  const unityApi = readText('unity/Editor/TingApiClient.cs');
  const unityHook = readText('unity/Editor/TingPostBuildHook.cs');
  const unityWindow = readText('unity/Editor/TingPublisherWindow.cs');
  assertPublisherContracts('Unity', [unitySettings, unityApi, unityHook, unityWindow].join('\n'));
  assert.ok(unitySettings.includes('EditorPrefs.GetString') && unitySettings.includes('EditorPrefs.SetString'), 'Unity must store token in EditorPrefs');
  assert.ok(!/public\s+string\s+(?:publisherToken|token)\b/i.test(unitySettings), 'Unity ScriptableObject must NOT serialize token as a public asset field');
  assert.ok(unityHook.includes('IPostprocessBuildWithReport'), 'Unity must implement IPostprocessBuildWithReport');
  assert.ok(unityWindow.includes('Tools/Ting.gg/Publisher'), 'Unity must register Tools/Ting.gg/Publisher menu');
  console.log('   OK');

  console.log('4. Validating Unreal Engine 5 plugin contracts & secret isolation...');
  const ueBuild = readText('unreal-engine/Source/TingPublisher/TingPublisher.Build.cs');
  const ueSettingsH = readText('unreal-engine/Source/TingPublisher/Public/TingPublisherSettings.h');
  const ueSettingsCpp = readText('unreal-engine/Source/TingPublisher/Private/TingPublisherSettings.cpp');
  const ueClientH = readText('unreal-engine/Source/TingPublisher/Public/TingPublisherClient.h');
  const ueClientCpp = readText('unreal-engine/Source/TingPublisher/Private/TingPublisherClient.cpp');
  const ueModuleH = readText('unreal-engine/Source/TingPublisher/Public/TingPublisherModule.h');
  const ueModuleCpp = readText('unreal-engine/Source/TingPublisher/Private/TingPublisherModule.cpp');
  assertPublisherContracts('UnrealEngine', [ueBuild, ueSettingsH, ueSettingsCpp, ueClientH, ueClientCpp, ueModuleH, ueModuleCpp].join('\n'));
  assert.ok(ueSettingsH.includes('UDeveloperSettings'), 'UE5 settings must inherit UDeveloperSettings');
  assert.ok(ueSettingsH.includes('Config = EditorPerProjectUserSettings'), 'UE5 token class must use Config = EditorPerProjectUserSettings');
  // Ensure PublisherToken is declared AFTER Config = EditorPerProjectUserSettings and NOT inside UTingPublisherSettings (DefaultConfig)
  const userSettingsIdx = ueSettingsH.indexOf('Config = EditorPerProjectUserSettings');
  const tokenPropIdx = ueSettingsH.indexOf('PublisherToken;');
  assert.ok(userSettingsIdx !== -1 && tokenPropIdx > userSettingsIdx, 'UE5 PublisherToken must belong strictly to EditorPerProjectUserSettings');
  assert.ok(ueClientCpp.includes('EVP_sha256'), 'UE5 client must use SHA-256');
  assert.ok(ueClientCpp.includes('#include "Policies/CondensedJsonPrintPolicy.h"'), 'UE5 must build without a shared PCH');
  for (const dependency of ['libcurl', 'nghttp2', 'zlib', 'OpenSSL']) {
    assert.ok(ueBuild.includes('"' + dependency + '"'), 'UE5 missing library ' + dependency);
  }
  for (const setting of ['FOLLOWLOCATION, 0L', 'SSL_VERIFYPEER, 1L', 'SSL_VERIFYHOST, 2L', 'WRITEFUNCTION, &FTingResponse::Write', 'XFERINFOFUNCTION, &FTingResponse::Cancelled']) {
    assert.ok(ueClientCpp.includes('CURLOPT_' + setting), 'UE5 HTTPS policy missing ' + setting);
  }
  assert.ok(ueClientCpp.includes('Out.Limit - Out.Bytes.Num()') && ueClientCpp.includes('bApi ? 4194304 : 65536'), 'UE5 must cap both response streams');
  assert.ok(ueClientCpp.includes('SendBounded(SignedUrl, TEXT("PUT"), FString(),'), 'UE5 signed transfers must omit the token');
  assert.ok(ueClientCpp.includes('RecoveryKey(Params.GameId, Params.Channel, Params.Platform)') && ueModuleCpp.includes('LoadRecovery()'), 'UE5 must scope draft recovery');
  assert.ok(ueModuleCpp.includes('Ting.gg Publisher'), 'UE5 module must register Slate tab');
  console.log('   OK');

  console.log('5. Validating Godot 4 plugin contracts & secret isolation...');
  const godotMain = readText('godot/addons/ting_publisher/ting_publisher.gd');
  const godotApi = readText('godot/addons/ting_publisher/ting_api.gd');
  const godotDock = readText('godot/addons/ting_publisher/ting_dock.gd');
  assertPublisherContracts('Godot', [godotMain, godotApi, godotDock].join('\n'));
  assert.ok(godotMain.includes('EditorExportPlugin') && godotMain.includes('_export_end'), 'Godot plugin must register EditorExportPlugin with _export_end');
  assert.ok(godotMain.includes('.exe') && godotMain.includes('.x86_64') && godotMain.includes('.app') && godotMain.includes('data_'), 'Godot plugin must detect .exe/.x86_64/.app and sibling C# data_* dirs');
  assert.ok(godotApi.includes('HashingContext.HASH_SHA256'), 'Godot API client must use HashingContext.HASH_SHA256');
  assert.ok(godotDock.includes('EditorInterface.get_editor_settings()'), 'Godot dock must store secret token in EditorSettings');
  assert.ok(!/ProjectSettings\.set_setting/.test([godotMain, godotApi, godotDock].join('\n')), 'Godot plugin must NOT write secrets into ProjectSettings / project.godot');
  console.log('   OK');

  console.log('6. Checking editor languages...');
  checkTranslations();
  console.log('Static engine checks passed. Run native package tests separately.');
}

run();

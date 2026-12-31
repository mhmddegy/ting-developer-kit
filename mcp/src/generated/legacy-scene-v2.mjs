// Generated from the public Ting Studio contracts. Do not edit manually.

export const SCENE_WIDTH = 960;
export const SCENE_HEIGHT = 540;
export const MAX_SCENE_NODES = 40;
export const MAX_SCENE_PAGES = 12;

export const DESIGN_LOCALES = ["en","de","es","it","ar","zh","ja","ko","fr","pl"];
export const SCENE_FONT_PRESETS = ["system","geist","mono","serif","cinzel","orbitron","rajdhani","pixel"];
export const SCENE_ANIMATIONS = ["none","fade-in","slide-up","float","pulse-glow","shimmer"];
export const SCENE_NODE_TYPES = ["play-button","progress-bar","patch-notes","status-pill","social-bar","link-button","image","text","panel","realm-selector","nav-tabs"];
export const SCENE_ICON_IDS = ["none","play","rocket","sword","shield","sparkles","flame","globe","discord","youtube","twitch","download","settings","crown","cpu","gamepad"];
export const STUDIO_TEMPLATES = ["rpg","mmorpg","fps","minecraft","scifi","cinematic","community","library"];

const NODE_TYPE_SET = new Set(SCENE_NODE_TYPES);
const ICON_ID_SET = new Set(SCENE_ICON_IDS);
const FONT_PRESET_SET = new Set(SCENE_FONT_PRESETS);
const ANIMATION_SET = new Set(SCENE_ANIMATIONS);
const STUDIO_TEMPLATE_SET = new Set(STUDIO_TEMPLATES);
const CLICK_ACTIONS = ['default', 'play', 'page', 'url'];
const CLICK_ACTION_SET = new Set(CLICK_ACTIONS);
const FONT_STYLES = new Set(['sans', 'mono', 'serif', 'display']);
const LAYOUT_MODES = new Set(['cinematic', 'community', 'library']);
const LAYOUT_STRUCTURES = new Set(['rpg', 'mmorpg', 'fps', 'minecraft', 'scifi']);
const PLAY_POSITIONS = new Set(['left', 'center', 'right']);
const PLAY_SIZES = new Set(['sm', 'md', 'lg', 'xl']);
const SOCIAL_POSITIONS = new Set(['top', 'bottom', 'sidebar', 'floating']);
const SOCIAL_SIZES = new Set(['sm', 'md', 'lg']);
const SOCIAL_STYLES = new Set(['icons', 'labels', 'pills']);
const UPDATES_POSITIONS = new Set(['left', 'right', 'bottom', 'hidden']);
const WIDGET_IDS = new Set(['status', 'patchNotes', 'socials']);
const TRANSLATION_LOCALES = new Set(["de","es","it","ar","zh","ja","ko","fr","pl"]);

const PAGE_ID_RE = /^[a-z0-9_-]{1,32}$/;
const GROUP_ID_RE = /^[a-z0-9_-]{1,40}$/i;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const RGBA_RE = /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i;
const SAFE_CONTROL_RE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const STRICT_CONTROL_RE = /[\u0000-\u001f\u007f]/;
const UNSAFE_LAUNCH_ARGS_RE = /[|&;><`$\r\n\u0000-\u001f\u007f]/;
const SAFE_DATA_IMAGE_RE = /^data:image\/(?:png|jpe?g|webp|gif|avif|bmp|x-icon|vnd\.microsoft\.icon);base64,[A-Za-z0-9+/=]+$/i;
const RESERVED_WINDOWS_DEVICE_RE = /^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])$/i;
const DISCORD_SNOWFLAKE_RE = /^\d{17,20}$/;
const DISCORD_ASSET_KEY_RE = /^[A-Za-z0-9_.-]{1,64}$/;

export function isSafeLaunchArgs(raw) {
  return typeof raw === 'string' && raw.length <= 256 && !UNSAFE_LAUNCH_ARGS_RE.test(raw);
}

function isSafeHttpsEndpointUrl(v) {
  if (v === undefined || v === '') return true;
  if (typeof v !== 'string' || v.length > 512 || /[\s\u0000-\u001f\u007f]/.test(v)) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && u.hostname.length > 0 && !u.username && !u.password;
  } catch {
    return false;
  }
}

function isValidTargetPageId(value, pageIds) {
  if (typeof value !== 'string' || STRICT_CONTROL_RE.test(value) || value === 'all' || !PAGE_ID_RE.test(value)) {
    return false;
  }
  return pageIds.size > 0 ? pageIds.has(value) : value === 'home';
}

export function sanitizeLauncherExeName(raw) {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || /[\u0000-\u001f\u007f-\u009f]/.test(trimmed)) return undefined;
  if (trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) return undefined;
  let cleaned = trimmed.replace(/\.(exe|appimage|dmg)$/i, '').trim();
  if (!cleaned || cleaned.includes('..')) return undefined;
  cleaned = cleaned.replace(/\s+/g, '-').replace(/[^A-Za-z0-9._-]/g, '').replace(/\.+$/, '');
  if (!cleaned || /\.\./.test(cleaned) || cleaned.length < 1 || cleaned.length > 48 || !/^[A-Za-z0-9]/.test(cleaned)) {
    return undefined;
  }
  const stem = cleaned.split('.')[0];
  if (RESERVED_WINDOWS_DEVICE_RE.test(cleaned) || RESERVED_WINDOWS_DEVICE_RE.test(stem)) return undefined;
  return cleaned;
}

function safeStr(v, max) {
  return typeof v === 'string' && v.length <= max && !SAFE_CONTROL_RE.test(v);
}

function safeColor(v) {
  if (v === undefined || v === '') return true;
  if (typeof v !== 'string' || v.length > 64) return false;
  return v === 'transparent' || HEX_RE.test(v) || RGBA_RE.test(v);
}

function safeHttpsUrl(v) {
  if (v === '') return true;
  if (typeof v !== 'string' || v.length > 2048) return false;
  try {
    const u = new URL(v);
    return u.protocol === 'https:' && !u.username && !u.password;
  } catch {
    return false;
  }
}

function safeMediaOrLinkUrl(v, allowRelativeLauncherPreset, allowDataImage = false) {
  if (v === undefined || v === '') return true;
  if (typeof v !== 'string' || SAFE_CONTROL_RE.test(v)) return false;
  if (allowDataImage && v.length <= 131072 && SAFE_DATA_IMAGE_RE.test(v)) return true;
  if (v.length > 2048) return false;
  if (allowRelativeLauncherPreset && /^\/launchers\/[a-z0-9._-]+\.(?:png|jpe?g|webp|gif|avif|bmp|ico)$/i.test(v)) {
    return true;
  }
  return safeHttpsUrl(v);
}

function finiteInRange(v, min, max) {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
}

function boundedInt(v, min, max) {
  return typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max;
}

function safeRpcText(v, maxUtf8Bytes, minChars = 2) {
  if (!safeStr(v, maxUtf8Bytes)) return false;
  const trimmed = v.trim();
  if (trimmed.length === 0) return true;
  if (trimmed.length < minChars) return false;
  return Buffer.byteLength(trimmed, 'utf8') <= maxUtf8Bytes;
}

function isValidDiscordAssetKey(raw) {
  if (typeof raw !== 'string') return false;
  const trimmed = raw.trim();
  if (trimmed === '' || DISCORD_ASSET_KEY_RE.test(trimmed)) return true;
  return trimmed.length <= 256 && safeHttpsUrl(trimmed);
}

function inspectDiscordRpcConfig(raw, errors) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    errors.push('config.discordRpc must be an object.');
    return;
  }
  if (typeof raw.enabled !== 'boolean') errors.push('config.discordRpc.enabled must be a boolean.');
  if (typeof raw.applicationId !== 'string') {
    errors.push('config.discordRpc.applicationId must be a string.');
  } else {
    const appId = raw.applicationId.trim();
    if (raw.enabled && !DISCORD_SNOWFLAKE_RE.test(appId)) {
      errors.push('config.discordRpc.applicationId must be a 17-20 digit Discord snowflake when enabled.');
    } else if (!raw.enabled && appId !== '' && !DISCORD_SNOWFLAKE_RE.test(appId)) {
      errors.push('config.discordRpc.applicationId must be empty or a 17-20 digit Discord snowflake.');
    }
  }
  if (!safeRpcText(raw.details, 128, 2)) errors.push('config.discordRpc.details must be empty or 2..128 UTF-8 bytes.');
  if (!safeRpcText(raw.state, 128, 2)) errors.push('config.discordRpc.state must be empty or 2..128 UTF-8 bytes.');
  for (const key of ['downloadingState', 'playingState', 'largeImageText', 'smallImageText']) {
    if (raw[key] !== undefined && !safeRpcText(raw[key], 128, 2)) {
      errors.push('config.discordRpc.' + key + ' must be empty or 2..128 UTF-8 bytes.');
    }
  }
  for (const key of ['largeImageKey', 'smallImageKey']) {
    if (raw[key] !== undefined && (typeof raw[key] !== 'string' || !isValidDiscordAssetKey(raw[key]))) {
      errors.push('config.discordRpc.' + key + ' must be an asset key or HTTPS URL <= 256 chars.');
    }
  }
  for (const [labelKey, urlKey] of [['button1Label', 'button1Url'], ['button2Label', 'button2Url']]) {
    const label = raw[labelKey];
    const url = raw[urlKey];
    if (label !== undefined && !safeRpcText(label, 32, 1)) errors.push('config.discordRpc.' + labelKey + ' invalid.');
    const tl = typeof label === 'string' ? label.trim() : '';
    const tu = typeof url === 'string' ? url.trim() : '';
    if (url !== undefined && (typeof url !== 'string' || (tu.length > 0 && (tu.length > 512 || !safeHttpsUrl(tu))))) {
      errors.push('config.discordRpc.' + urlKey + ' must be empty or a clean HTTPS URL <= 512 chars.');
    }
    if ((tu.length > 0) !== (tl.length > 0)) {
      errors.push('config.discordRpc.' + labelKey + ' and ' + urlKey + ' must both be set or both be empty.');
    }
  }
  if (raw.showTimestamp !== undefined && typeof raw.showTimestamp !== 'boolean') {
    errors.push('config.discordRpc.showTimestamp must be a boolean.');
  }
}

export function inspectLauncherScene(value) {
  const errors = [];
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return { valid: false, errors: ['Scene must be a JSON object.'], nodeCount: 0, pageCount: 0 };
  }
  const s = value;
  if (s.schema !== 'ting.launcher-scene.v2') errors.push('scene.schema must be "ting.launcher-scene.v2".');
  if (s.width !== SCENE_WIDTH || s.height !== SCENE_HEIGHT) errors.push('scene dimensions must be 960x540.');
  if (!safeColor(s.backgroundColor)) errors.push('scene.backgroundColor invalid.');
  if (!safeMediaOrLinkUrl(s.backgroundUrl, true, true)) errors.push('scene.backgroundUrl invalid.');
  if (!finiteInRange(s.backgroundOverlay, 0, 95)) errors.push('scene.backgroundOverlay must be in [0, 95].');
  if (s.fontPreset !== undefined && (typeof s.fontPreset !== 'string' || !FONT_PRESET_SET.has(s.fontPreset))) {
    errors.push('scene.fontPreset invalid.');
  }

  const pageIds = new Set();
  if (s.pages !== undefined) {
    if (!Array.isArray(s.pages)) {
      errors.push('scene.pages must be an array.');
    } else if (s.pages.length > MAX_SCENE_PAGES) {
      errors.push('scene.pages cannot exceed ' + MAX_SCENE_PAGES + ' pages.');
    } else {
      s.pages.forEach((p, idx) => {
        if (!p || typeof p !== 'object' || Array.isArray(p)) {
          errors.push('scene.pages[' + idx + '] must be an object.');
          return;
        }
        if (typeof p.id !== 'string' || !PAGE_ID_RE.test(p.id) || p.id === 'all' || pageIds.has(p.id)) {
          errors.push('scene.pages[' + idx + '].id invalid.');
        } else {
          pageIds.add(p.id);
        }
        if (typeof p.label !== 'string' || p.label.trim().length < 1 || p.label.length > 48 || STRICT_CONTROL_RE.test(p.label)) {
          errors.push('scene.pages[' + idx + '].label invalid.');
        }
      });
    }
  }

  if (!Array.isArray(s.nodes)) {
    errors.push('scene.nodes must be an array.');
    return { valid: false, errors, nodeCount: 0, pageCount: pageIds.size };
  }
  if (s.nodes.length > MAX_SCENE_NODES) errors.push('scene.nodes cannot exceed ' + MAX_SCENE_NODES + ' nodes.');

  const seenIds = new Set();
  s.nodes.forEach((n, idx) => {
    const prefix = 'scene.nodes[' + idx + ']';
    if (!n || typeof n !== 'object' || Array.isArray(n)) {
      errors.push(prefix + ' must be an object.');
      return;
    }
    if (!safeStr(n.id, 64) || n.id.length < 1 || seenIds.has(n.id)) errors.push(prefix + '.id invalid.');
    else seenIds.add(n.id);
    if (typeof n.type !== 'string' || !NODE_TYPE_SET.has(n.type)) errors.push(prefix + '.type invalid.');
    if (!safeStr(n.name, 64)) errors.push(prefix + '.name invalid.');
    if (!finiteInRange(n.x, -400, SCENE_WIDTH + 400)) errors.push(prefix + '.x must be in [-400, ' + (SCENE_WIDTH + 400) + '].');
    if (!finiteInRange(n.y, -400, SCENE_HEIGHT + 400)) errors.push(prefix + '.y must be in [-400, ' + (SCENE_HEIGHT + 400) + '].');
    if (!finiteInRange(n.w, 16, SCENE_WIDTH * 2)) errors.push(prefix + '.w must be in [16, ' + (SCENE_WIDTH * 2) + '].');
    if (!finiteInRange(n.h, 16, SCENE_HEIGHT * 2)) errors.push(prefix + '.h must be in [16, ' + (SCENE_HEIGHT * 2) + '].');
    if (!finiteInRange(n.zIndex, 0, 1000)) errors.push(prefix + '.zIndex out of bounds.');
    if (typeof n.visible !== 'boolean') errors.push(prefix + '.visible must be boolean.');
    if (typeof n.locked !== 'boolean') errors.push(prefix + '.locked must be boolean.');
    if (!finiteInRange(n.opacity, 0, 1)) errors.push(prefix + '.opacity must be in [0, 1].');

    if (n.pageId !== undefined && n.pageId !== 'all') {
      if (typeof n.pageId !== 'string' || (pageIds.size > 0 ? !pageIds.has(n.pageId) : n.pageId !== 'home')) {
        errors.push(prefix + '.pageId invalid.');
      }
    }
    if (n.navPageIds !== undefined && (!Array.isArray(n.navPageIds) || n.navPageIds.length > MAX_SCENE_PAGES || !n.navPageIds.every((pid) => isValidTargetPageId(pid, pageIds)))) {
      errors.push(prefix + '.navPageIds invalid.');
    }
    if (n.groupId !== undefined && (typeof n.groupId !== 'string' || !GROUP_ID_RE.test(n.groupId))) {
      errors.push(prefix + '.groupId invalid.');
    }
    if (!n.style || typeof n.style !== 'object' || Array.isArray(n.style)) {
      errors.push(prefix + '.style must be an object.');
    } else {
      const st = n.style;
      if (!safeColor(st.bg) || !safeColor(st.textColor) || !safeColor(st.borderColor) || !safeColor(st.accentColor)) errors.push(prefix + '.style color invalid.');
      if (st.radius !== undefined && !finiteInRange(st.radius, 0, 64)) errors.push(prefix + '.style.radius invalid.');
      if (st.fontSize !== undefined && !finiteInRange(st.fontSize, 8, 96)) errors.push(prefix + '.style.fontSize invalid.');
      if (st.fontWeight !== undefined && !['normal', 'semibold', 'bold', 'black'].includes(String(st.fontWeight))) errors.push(prefix + '.style.fontWeight invalid.');
      if (st.fontPreset !== undefined && (typeof st.fontPreset !== 'string' || !FONT_PRESET_SET.has(st.fontPreset))) errors.push(prefix + '.style.fontPreset invalid.');
      if (st.align !== undefined && !['left', 'center', 'right'].includes(String(st.align))) errors.push(prefix + '.style.align invalid.');
      if (st.blur !== undefined && !finiteInRange(st.blur, 0, 40)) errors.push(prefix + '.style.blur invalid.');
      if (st.glow !== undefined && !finiteInRange(st.glow, 0, 48)) errors.push(prefix + '.style.glow invalid.');
      if (st.animation !== undefined && (typeof st.animation !== 'string' || !ANIMATION_SET.has(st.animation))) errors.push(prefix + '.style.animation invalid.');
      if (st.animationDuration !== undefined && !finiteInRange(st.animationDuration, 0.4, 12)) errors.push(prefix + '.style.animationDuration invalid.');
      if (st.customCss !== undefined && !safeStr(st.customCss, 2000)) errors.push(prefix + '.style.customCss invalid.');
    }
    if (!n.props || typeof n.props !== 'object' || Array.isArray(n.props)) {
      errors.push(prefix + '.props must be an object.');
    } else {
      const pr = n.props;
      if (pr.text !== undefined && !safeStr(pr.text, 500)) errors.push(prefix + '.props.text invalid.');
      if (pr.subtext !== undefined && !safeStr(pr.subtext, 2000)) errors.push(prefix + '.props.subtext invalid.');
      if (!safeMediaOrLinkUrl(pr.url, false, false)) errors.push(prefix + '.props.url must be clean HTTPS.');
      if (!safeMediaOrLinkUrl(pr.imageUrl, true, true)) errors.push(prefix + '.props.imageUrl invalid.');
      if (pr.icon !== undefined && (typeof pr.icon !== 'string' || !ICON_ID_SET.has(pr.icon))) errors.push(prefix + '.props.icon invalid.');
      if (!safeMediaOrLinkUrl(pr.customIconUrl, false, true)) errors.push(prefix + '.props.customIconUrl invalid.');
      if (pr.fit !== undefined && pr.fit !== 'cover' && pr.fit !== 'contain') errors.push(prefix + '.props.fit invalid.');
      if (pr.clickAction !== undefined && (typeof pr.clickAction !== 'string' || !CLICK_ACTION_SET.has(pr.clickAction))) errors.push(prefix + '.props.clickAction invalid.');
      if (pr.launchArgs !== undefined && !isSafeLaunchArgs(pr.launchArgs)) errors.push(prefix + '.props.launchArgs invalid.');
      if (pr.updatingText !== undefined && !safeStr(pr.updatingText, 120)) errors.push(prefix + '.props.updatingText invalid.');
      if (pr.maintenanceText !== undefined && !safeStr(pr.maintenanceText, 120)) errors.push(prefix + '.props.maintenanceText invalid.');
      if (pr.readyText !== undefined && !safeStr(pr.readyText, 120)) errors.push(prefix + '.props.readyText invalid.');
      if (!isSafeHttpsEndpointUrl(pr.statusEndpointUrl)) errors.push(prefix + '.props.statusEndpointUrl invalid.');
      if (pr.items !== undefined && (!Array.isArray(pr.items) || pr.items.length > 12 || !pr.items.every((it) => safeStr(it, 60)))) errors.push(prefix + '.props.items invalid.');
      if (pr.itemPages !== undefined && (!Array.isArray(pr.itemPages) || pr.itemPages.length > MAX_SCENE_PAGES || !pr.itemPages.every((pid) => typeof pid === 'string' && !STRICT_CONTROL_RE.test(pid) && (pid === '' || isValidTargetPageId(pid, pageIds))))) errors.push(prefix + '.props.itemPages invalid.');
      if (pr.navPageIds !== undefined && (!Array.isArray(pr.navPageIds) || pr.navPageIds.length > MAX_SCENE_PAGES || !pr.navPageIds.every((pid) => isValidTargetPageId(pid, pageIds)))) errors.push(prefix + '.props.navPageIds invalid.');
      if (pr.navItems !== undefined) {
        const ok = Array.isArray(pr.navItems) && pr.navItems.length <= MAX_SCENE_PAGES && pr.navItems.every((it) => it && typeof it === 'object' && !Array.isArray(it) && safeStr(it.label, 60) && it.label.trim().length >= 1 && (it.pageId === undefined || it.pageId === '' || isValidTargetPageId(it.pageId, pageIds)));
        if (!ok) errors.push(prefix + '.props.navItems invalid.');
      }
      if (pr.targetPageId !== undefined && !isValidTargetPageId(pr.targetPageId, pageIds)) errors.push(prefix + '.props.targetPageId invalid.');
      if (pr.itemLaunchArgs !== undefined && (!Array.isArray(pr.itemLaunchArgs) || pr.itemLaunchArgs.length > MAX_SCENE_PAGES || !pr.itemLaunchArgs.every((arg) => isSafeLaunchArgs(arg)))) errors.push(prefix + '.props.itemLaunchArgs invalid.');
    }
  });

  return { valid: errors.length === 0, errors, nodeCount: s.nodes.length, pageCount: pageIds.size };
}

export function validateLauncherScene(value) {
  return inspectLauncherScene(value).valid;
}

export function inspectStudioDesign(template, value) {
  const errors = [];
  if (typeof template !== 'string' || !STUDIO_TEMPLATE_SET.has(template)) errors.push('template invalid.');
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    errors.push('config must be a JSON object.');
    return { valid: false, errors };
  }
  const x = value;
  if (!safeStr(x.brand, 80)) errors.push('config.brand invalid.');
  if (!safeHttpsUrl(x.logoUrl)) errors.push('config.logoUrl invalid.');
  if (!safeHttpsUrl(x.backgroundUrl)) errors.push('config.backgroundUrl invalid.');
  if (typeof x.accent !== 'string' || !HEX_RE.test(x.accent)) errors.push('config.accent must be #RRGGBB.');
  if (!safeStr(x.news, 2000)) errors.push('config.news invalid.');
  if (!safeStr(x.notice, 500)) errors.push('config.notice invalid.');
  if (!safeHttpsUrl(x.discordUrl)) errors.push('config.discordUrl invalid.');
  if (typeof x.showStatus !== 'boolean') errors.push('config.showStatus must be boolean.');
  if (x.glowColor !== undefined && (typeof x.glowColor !== 'string' || !HEX_RE.test(x.glowColor))) errors.push('config.glowColor invalid.');
  if (x.fontStyle !== undefined && !FONT_STYLES.has(x.fontStyle)) errors.push('config.fontStyle invalid.');
  if (x.layoutMode !== undefined && !LAYOUT_MODES.has(x.layoutMode)) errors.push('config.layoutMode invalid.');
  if (x.layoutStructure !== undefined && !LAYOUT_STRUCTURES.has(x.layoutStructure)) errors.push('config.layoutStructure invalid.');
  if (x.radius !== undefined && !boundedInt(x.radius, 0, 32)) errors.push('config.radius invalid.');
  if (x.btnRadius !== undefined && !boundedInt(x.btnRadius, 0, 24)) errors.push('config.btnRadius invalid.');
  if (x.padding !== undefined && !boundedInt(x.padding, 10, 40)) errors.push('config.padding invalid.');
  if (x.glowIntensity !== undefined && !boundedInt(x.glowIntensity, 0, 40)) errors.push('config.glowIntensity invalid.');
  if (x.glassOpacity !== undefined && !boundedInt(x.glassOpacity, 20, 95)) errors.push('config.glassOpacity invalid.');
  if (x.playLabel !== undefined && !safeStr(x.playLabel, 32)) errors.push('config.playLabel invalid.');
  if (x.playPosition !== undefined && !PLAY_POSITIONS.has(x.playPosition)) errors.push('config.playPosition invalid.');
  if (x.playSize !== undefined && !PLAY_SIZES.has(x.playSize)) errors.push('config.playSize invalid.');
  if (x.socialPosition !== undefined && !SOCIAL_POSITIONS.has(x.socialPosition)) errors.push('config.socialPosition invalid.');
  if (x.socialStyle !== undefined && !SOCIAL_STYLES.has(x.socialStyle)) errors.push('config.socialStyle invalid.');
  if (x.socialSize !== undefined && !SOCIAL_SIZES.has(x.socialSize)) errors.push('config.socialSize invalid.');
  if (x.updatesPosition !== undefined && !UPDATES_POSITIONS.has(x.updatesPosition)) errors.push('config.updatesPosition invalid.');
  if (x.titleScale !== undefined && (typeof x.titleScale !== 'number' || !Number.isFinite(x.titleScale) || x.titleScale < 0.75 || x.titleScale > 1.45)) errors.push('config.titleScale invalid.');
  if (x.widgetOrder !== undefined && (!Array.isArray(x.widgetOrder) || x.widgetOrder.length !== 3 || new Set(x.widgetOrder).size !== 3 || !x.widgetOrder.every((id) => WIDGET_IDS.has(id)))) errors.push('config.widgetOrder invalid.');
  if (x.enabledWidgets !== undefined) {
    const ew = x.enabledWidgets;
    if (!ew || typeof ew !== 'object' || Array.isArray(ew) || typeof ew.status !== 'boolean' || typeof ew.patchNotes !== 'boolean' || typeof ew.socials !== 'boolean') errors.push('config.enabledWidgets invalid.');
  }
  if (x.socials !== undefined) {
    const sc = x.socials;
    if (!sc || typeof sc !== 'object' || Array.isArray(sc) || typeof sc.discord !== 'boolean' || typeof sc.youtube !== 'boolean' || typeof sc.x !== 'boolean' || typeof sc.twitch !== 'boolean') errors.push('config.socials invalid.');
  }
  if (x.youtubeUrl !== undefined && !safeHttpsUrl(x.youtubeUrl)) errors.push('config.youtubeUrl invalid.');
  if (x.xUrl !== undefined && !safeHttpsUrl(x.xUrl)) errors.push('config.xUrl invalid.');
  if (x.twitchUrl !== undefined && !safeHttpsUrl(x.twitchUrl)) errors.push('config.twitchUrl invalid.');
  if (x.launcherExeName !== undefined && x.launcherExeName !== '' && sanitizeLauncherExeName(x.launcherExeName) === undefined) errors.push('config.launcherExeName invalid.');
  if (x.customCss !== undefined && !safeStr(x.customCss, 4000)) errors.push('config.customCss invalid.');
  if (x.editorMode !== undefined && x.editorMode !== 'template' && x.editorMode !== 'freeform') errors.push('config.editorMode invalid.');
  if (x.scene !== undefined) {
    const sc = inspectLauncherScene(x.scene);
    if (!sc.valid) errors.push(...sc.errors.map((e) => 'config.' + e));
  }
  if (x.discordRpc !== undefined) inspectDiscordRpcConfig(x.discordRpc, errors);
  if (x.translations !== undefined) {
    if (!x.translations || typeof x.translations !== 'object' || Array.isArray(x.translations)) {
      errors.push('config.translations must be an object.');
    } else {
      for (const [locale, entry] of Object.entries(x.translations)) {
        if (!TRANSLATION_LOCALES.has(locale) || !entry || typeof entry !== 'object' || Array.isArray(entry)) {
          errors.push('config.translations["' + locale + '"] invalid.');
        } else if (!safeStr(entry.news ?? '', 2000) || !safeStr(entry.notice ?? '', 500)) {
          errors.push('config.translations["' + locale + '"] bounds invalid.');
        }
      }
    }
  }
  return { valid: errors.length === 0, errors };
}

export function createBlankScene(brandName = 'My Game') {
  const cleaned = typeof brandName === 'string' ? brandName.replace(SAFE_CONTROL_RE, '').trim().slice(0, 80) : '';
  const safeBrand = cleaned || 'My Game';
  return {
    schema: 'ting.launcher-scene.v2',
    width: SCENE_WIDTH,
    height: SCENE_HEIGHT,
    backgroundColor: '#070A0D',
    backgroundUrl: '',
    backgroundOverlay: 25,
    nodes: [
      {
        id: 'node-title',
        type: 'text',
        name: 'Game Headline',
        x: 40,
        y: 40,
        w: 420,
        h: 64,
        zIndex: 10,
        visible: true,
        locked: false,
        opacity: 1,
        style: { bg: 'transparent', textColor: '#F8FAFC', radius: 0, fontSize: 34, fontWeight: 'black', align: 'left' },
        props: { text: safeBrand, subtext: 'Custom Launcher Studio' },
      },
      {
        id: 'node-progress',
        type: 'progress-bar',
        name: 'Download Progress',
        x: 40,
        y: 446,
        w: 640,
        h: 54,
        zIndex: 20,
        visible: true,
        locked: false,
        opacity: 1,
        style: { bg: 'rgba(11, 17, 23, 0.85)', textColor: '#E2E8F0', borderColor: '#1E293B', accentColor: '#10B981', radius: 10, fontSize: 12, blur: 10 },
        props: { text: 'Ready to install & verify files', subtext: 'RSA-SHA256 Manifest' },
      },
      {
        id: 'node-play',
        type: 'play-button',
        name: 'Play Button',
        x: 704,
        y: 444,
        w: 216,
        h: 56,
        zIndex: 30,
        visible: true,
        locked: false,
        opacity: 1,
        style: { bg: '#10B981', textColor: '#070A0D', accentColor: '#2DD4BF', radius: 10, fontSize: 15, fontWeight: 'black', glow: 18 },
        props: { text: 'PLAY NOW', icon: 'play' },
      },
    ],
  };
}

export function getSceneSchemaResource() {
  return {
    deprecated: true,
    supersededBy: 'ting://studio-project/schema/v1',
    schema: 'ting.launcher-scene.v2',
    dimensions: { width: SCENE_WIDTH, height: SCENE_HEIGHT },
    limits: {
      maxNodes: MAX_SCENE_NODES,
      maxPages: MAX_SCENE_PAGES,
      nodeBounds: {
        x: [-400, SCENE_WIDTH + 400],
        y: [-400, SCENE_HEIGHT + 400],
        w: [16, SCENE_WIDTH * 2],
        h: [16, SCENE_HEIGHT * 2],
        zIndex: [0, 1000],
        opacity: [0, 1],
      },
      styleBounds: {
        radius: [0, 64],
        fontSize: [8, 96],
        blur: [0, 40],
        glow: [0, 48],
        animationDurationSeconds: [0.4, 12],
      },
      backgroundOverlay: [0, 95],
      pageIdPattern: '^[a-z0-9_-]{1,32}$ (excluding "all")',
      groupIdPattern: '^[a-z0-9_-]{1,40}$ (case-insensitive)',
      launchArgsMaxChars: 256,
      statusEndpointUrlMaxChars: 512,
      nodeCustomCssMaxChars: 2000,
    },
    enums: {
      nodeTypes: SCENE_NODE_TYPES,
      clickActions: CLICK_ACTIONS,
      fontPresets: SCENE_FONT_PRESETS,
      animations: SCENE_ANIMATIONS,
      icons: SCENE_ICON_IDS,
      studioTemplates: STUDIO_TEMPLATES,
      locales: DESIGN_LOCALES,
    },
  };
}

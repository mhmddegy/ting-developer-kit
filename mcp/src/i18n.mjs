import { redactSecrets } from './client.mjs';
import en from './locales/en.mjs';
import de from './locales/de.mjs';
import es from './locales/es.mjs';
import it from './locales/it.mjs';
import ar from './locales/ar.mjs';
import zh from './locales/zh.mjs';
import ja from './locales/ja.mjs';
import ko from './locales/ko.mjs';
import fr from './locales/fr.mjs';
import pl from './locales/pl.mjs';

export const MCP_LOCALES = ['en', 'de', 'es', 'it', 'ar', 'zh', 'ja', 'ko', 'fr', 'pl'];

const LOCALE_PACKS = { en, de, es, it, ar, zh, ja, ko, fr, pl };

export function normalizeLocale(raw) {
  if (typeof raw !== 'string') return 'en';
  let best = 'en';
  let weight = 0;
  for (const item of raw.toLowerCase().split(',')) {
    const [range, ...params] = item.trim().split(/\s*;\s*/);
    const language = range.split(/[-_]/)[0];
    const quality = params.find((p) => p.startsWith('q='));
    const q = quality === undefined ? 1 : Number(quality.slice(2));
    if (MCP_LOCALES.includes(language) && q <= 1 && q > weight) {
      best = language;
      weight = q;
    }
  }
  return best;
}

export function getLocalePack(locale) {
  return LOCALE_PACKS[normalizeLocale(locale)] ?? en;
}

function translateSchema(schema, fields, key) {
  const copy = { ...schema };
  if (key && Object.hasOwn(fields, key)) {
    copy.description = fields[key];
  }
  if (schema.items && typeof schema.items === 'object') {
    copy.items = translateSchema(schema.items, fields);
  }
  if (schema.properties && typeof schema.properties === 'object') {
    copy.properties = Object.fromEntries(
      Object.entries(schema.properties).map(([name, field]) => [name, translateSchema(field, fields, name)]),
    );
  }
  return copy;
}

export function localizeTool(tool, locale, sharedHttp = false) {
  const pack = getLocalePack(locale);
  const fields = { ...pack.fields, ...tool.localizedFields?.[normalizeLocale(locale)] };
  if (tool.name === 'ting_studio_import_package') {
    fields.format = pack.toolTitles[tool.name];
  }
  for (const key of ['format', 'action']) {
    const choices = tool.inputSchema.properties?.[key]?.enum;
    if (choices && fields[key]) fields[key] += ' (' + choices.join(', ') + ')';
  }
  const title = pack.toolTitles[tool.name] ?? tool.annotations?.title;
  const baseDesc = pack.toolDescriptions[tool.name] ?? tool.description;
  const channelNote =
    tool.name === 'ting_get_channel_manifest'
      ? sharedHttp
        ? ' (stable)'
        : ' test — ' + pack.messages.session
      : '';
  return {
    ...tool,
    annotations: { ...tool.annotations, title },
    description: baseDesc + channelNote,
    inputSchema: translateSchema(tool.inputSchema, fields),
  };
}

export function localizeResource(resource, locale) {
  const pack = getLocalePack(locale);
  const key = resource.uri.slice('ting://'.length);
  const entry = pack.resources[key];
  return {
    ...resource,
    name: entry?.name ?? resource.name,
    description: entry?.description ?? resource.description,
  };
}

export function instructions(locale, sharedHttp = false) {
  const pack = getLocalePack(locale);
  return sharedHttp
    ? pack.messages.remote
    : 'ting_studio_validate_project · ' +
        pack.messages.local +
        ' (ting_save_design activate=true, ting_promote_to_stable, ting_rollback_channel → confirm === true)';
}

export function localizeError(message, locale) {
  const text = String(message);
  if (normalizeLocale(locale) === 'en') return redactSecrets(text);
  const m = getLocalePack(locale).messages;
  if (text.startsWith('macOS support is coming soon.')) return m.macSoon;

  const status = text.match(/^HTTP (\d{3})\b/)?.[1];
  if (status) {
    if (status === '409' && /revision_conflict/i.test(text)) {
      return 'HTTP 409 — ' + m.revisionConflict;
    }
    const key = {
      202: 'approval',
      400: 'invalid',
      401: 'denied',
      402: 'plan',
      403: 'denied',
      404: 'absent',
      409: 'conflict',
      422: 'validationFailed',
      429: 'retry',
      503: 'retry',
    }[status];
    return 'HTTP ' + status + ' — ' + m[key ?? 'failed'];
  }
  if (/approval_required/i.test(text)) return m.approval;
  if (/^Unknown (tool|resource|method)/i.test(text)) return m.unavailable;
  if (/too large|exceeds .*bytes|size limit/i.test(text)) return m.excessive;
  if (/Studio session is required for the test channel/i.test(text)) return 'test — ' + m.session;
  if (/confirm/i.test(text)) return m.confirm + ' (confirm === true)';
  if (text.includes('TING_AGENT_TOKEN')) return m.agentToken + ' (TING_AGENT_TOKEN)';
  if (text.includes('TING_SESSION_COOKIE')) return m.session + ' (TING_SESSION_COOKIE)';
  if (text.includes('TING_API_TOKEN')) return m.token + ' (TING_API_TOKEN)';

  const field = text.match(
    /\b(?:gameId|projectId|draftId|releaseId|requestId|revisionId|sessionId|approvalId|componentId|widgetId|templateId|pageId|clientName|targetId|payloadSha256|channel|platform|category|locale|engine|brandName|template|activate|config|scene|project|operations|manifest|inventory|releaseName|releaseNotes|view|action|format)\b(?:\.(?:files|executable|workingDirectory|version|nodes|pages|width|height|schema|backgroundUrl|discordRpc|launcherExeName)\b)?(?:\[\d{1,6}\])?(?:\.(?:path|size|sha256|url|type|id)\b)?/,
  )?.[0];
  if (field) return m.invalid + ' «' + field + '»';
  return m[/invalid|missing|parameter|must be/i.test(text) ? 'invalid' : 'failed'];
}

export function engineSteps(locale = 'en') {
  const m = getLocalePack(locale).messages;
  const path = '/api/v1/publisher/drafts';
  return [
    '1. ' + m.scan,
    '2. ' + m.draft + ' POST ' + path + ' (game, channel, platform, requestId, inventory)',
    '3. ' +
      m.attach +
      ' (attach → /api/v1/publisher/uploads → measure → /api/v1/publisher/promotions → attach)',
    '4. ' + m.seal + ' POST ' + path + '/{draft} (action: "seal")',
    '5. ' + m.publish + ' POST ' + path + '/{draft} (action: "publish")',
  ];
}

export function localizeStarter(scene, locale, brand) {
  const loc = normalizeLocale(locale);
  if (loc === 'en') return scene;
  const words = getLocalePack(loc).starterCopy;
  if (!words) return scene;
  const [title, progress, play] = scene.nodes;
  if (!brand?.trim()) title.props.text = words[0];
  title.name = words[1];
  title.props.subtext = words[2];
  progress.name = words[3];
  progress.props.text = words[4];
  progress.props.subtext = words[5];
  play.name = words[6];
  play.props.text = words[7];
  return scene;
}

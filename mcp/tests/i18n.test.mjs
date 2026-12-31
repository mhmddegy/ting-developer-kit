import assert from 'node:assert/strict';
import test from 'node:test';
import { TING_TOOLS, SUPPORTED_LOCALES } from '../src/tools.mjs';
import { TING_RESOURCES } from '../src/resources.mjs';
import {
  normalizeLocale,
  localizeTool,
  localizeResource,
  localizeError,
  instructions,
  engineSteps,
} from '../src/i18n.mjs';

const FORBIDDEN_VENDOR_RE = /\b(?:Cloudflare|WebView2|WPF|8\s*MiB|Studio\s*[23]\.0)\b|\bR2\b/i;

const shape = (schema) => JSON.parse(JSON.stringify(schema, (k, v) => (k === 'description' ? undefined : v)));
function checkFields(schema, original, locale) {
  for (const [k, value] of Object.entries(schema.properties ?? {})) {
    assert.ok(value.description, `${locale}:${k}`);
    assert.doesNotMatch(value.description, FORBIDDEN_VENDOR_RE, `${locale}:${k} vendor leak`);
    if (locale !== 'en') assert.notEqual(value.description, original.properties[k].description, `${locale}:${k}`);
    checkFields(value, original.properties[k], locale);
  }
  if (schema.items) checkFields(schema.items, original.items, locale);
}

test('MCP locale fallback, 10 supported locales, region tags and translated diagnostics', () => {
  assert.equal(normalizeLocale(' zh-Hans-CN '), 'zh');
  assert.equal(normalizeLocale('ar_EG'), 'ar');
  assert.equal(normalizeLocale('fr-FR,de;q=0.9'), 'fr');
  assert.equal(normalizeLocale('pl-PL'), 'pl');
  assert.equal(normalizeLocale('sv-SE,de;q=0.9'), 'de');
  assert.equal(normalizeLocale('es;q=0,ar;q=1'), 'ar');
  for (const value of [null, undefined, {}, 'fi', '__proto__']) assert.equal(normalizeLocale(value), 'en');
  for (const locale of SUPPORTED_LOCALES) {
    const auth = localizeError('HTTP 401 Unauthorized — Bearer ting_stu_synthetic_test_only', locale);
    assert.match(auth, /401/);
    assert.doesNotMatch(auth, /synthetic_test_only/);
    const conflict = localizeError('HTTP 409 Conflict (revision_conflict) — stale baseRevision', locale);
    assert.match(conflict, /409/);
    const validation = localizeError('HTTP 422 Validation Failed — bad node', locale);
    assert.match(validation, /422/);
    const approval = localizeError('HTTP 202 approval_required — pending human sign-off', locale);
    assert.match(approval, /202/);
    assert.match(
      localizeError('Invalid parameter "inventory.files[2].path"', locale),
      /inventory\.files\[2\]\.path/,
    );
    assert.match(localizeError('Confirmation required: confirm === true', locale), /confirm === true/);
    if (locale !== 'en') assert.doesNotMatch(auth, /Unauthorized/);
  }
});

test('MCP catalogs preserve machine fields in ten languages without mutating defaults or leaking vendor terms', () => {
  const before = JSON.stringify(TING_TOOLS);
  assert.equal(SUPPORTED_LOCALES.length, 10);
  assert.deepEqual(SUPPORTED_LOCALES, ['en', 'de', 'es', 'it', 'ar', 'zh', 'ja', 'ko', 'fr', 'pl']);
  assert.equal(TING_TOOLS.length, 37);
  assert.equal(TING_RESOURCES.length, 10);
  for (const locale of SUPPORTED_LOCALES) {
    for (const tool of TING_TOOLS) {
      const localized = localizeTool(tool, locale);
      const english = localizeTool(tool, 'en');
      assert.equal(localized.name, tool.name);
      assert.deepEqual(shape(localized.inputSchema), shape(tool.inputSchema));
      assert.doesNotMatch(localized.annotations.title, FORBIDDEN_VENDOR_RE, `${locale}:${tool.name} title`);
      assert.doesNotMatch(localized.description, FORBIDDEN_VENDOR_RE, `${locale}:${tool.name} desc`);
      checkFields(localized.inputSchema, english.inputSchema, locale);
      for (const key of ['format', 'action']) {
        const field = localized.inputSchema.properties?.[key];
        if (field?.enum) assert.ok(field.description.endsWith('(' + field.enum.join(', ') + ')'), locale + ':' + tool.name);
      }
      if (locale !== 'en') {
        assert.notEqual(localized.annotations.title, english.annotations.title, `${locale}:${tool.name} title`);
        assert.notEqual(localized.description, english.description, `${locale}:${tool.name} desc`);
      }
    }
    for (const resource of TING_RESOURCES) {
      const translated = localizeResource(resource, locale);
      assert.equal(translated.uri, resource.uri);
      assert.doesNotMatch(translated.name, FORBIDDEN_VENDOR_RE, `${locale}:${resource.uri} name`);
      assert.doesNotMatch(translated.description, FORBIDDEN_VENDOR_RE, `${locale}:${resource.uri} desc`);
      if (locale !== 'en') {
        assert.notEqual(translated.name, localizeResource(resource, 'en').name, `${locale}:${resource.uri} name`);
        assert.notEqual(
          translated.description,
          localizeResource(resource, 'en').description,
          `${locale}:${resource.uri} desc`,
        );
      }
    }
    assert.match(instructions(locale, false), /confirm === true/);
    assert.match(instructions(locale, true), /HTTP/);
    assert.doesNotMatch(instructions(locale, false), FORBIDDEN_VENDOR_RE, `${locale} local instructions`);
    assert.doesNotMatch(instructions(locale, true), FORBIDDEN_VENDOR_RE, `${locale} shared instructions`);
    assert.equal(engineSteps(locale).length, 5);
    assert.match(engineSteps(locale)[4], /publish/);
    for (const step of engineSteps(locale)) {
      assert.doesNotMatch(step, FORBIDDEN_VENDOR_RE, `${locale} engine step`);
    }
    if (locale !== 'en') assert.notEqual(engineSteps(locale)[0], engineSteps()[0]);
  }
  assert.equal(JSON.stringify(TING_TOOLS), before);
});

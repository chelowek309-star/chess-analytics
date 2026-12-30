// i18n gate: detection logic + translation coverage.
// Languages Pass 3 gate: ALL six languages must have complete key coverage
// and must participate in browser auto-detection.
import { build } from 'esbuild';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const entry = path.join(os.tmpdir(), `i18n-entry-${process.pid}.ts`);
fs.writeFileSync(entry, `
export { translations } from '${path.resolve('src/i18n/translations.ts')}';
export { detectLanguage, languageFromTag, ALL_LANGUAGES, DETECTABLE_LANGUAGES } from '${path.resolve('src/i18n/detect.ts')}';
`);
const bundle = path.join(os.tmpdir(), `i18n-check-${process.pid}.mjs`);
await build({ entryPoints: [entry], bundle: true, platform: 'node', format: 'esm', outfile: bundle, logLevel: 'silent' });
const I = await import(`file://${bundle}?t=${Date.now()}`);

const keys = Object.keys(I.translations.ru);
assert.equal(new Set(keys).size, keys.length);
const coverage = {};
for (const lang of I.ALL_LANGUAGES) {
  const have = Object.keys(I.translations[lang] || {});
  coverage[lang] = have.length;
  for (const k of have) assert.ok(keys.includes(k), `${lang} has unknown key ${k}`);
}
for (const lang of I.ALL_LANGUAGES) {
  assert.equal(coverage[lang], keys.length, `${lang} must have complete coverage (${coverage[lang]}/${keys.length})`);
}
assert.deepEqual([...I.DETECTABLE_LANGUAGES].sort(), [...I.ALL_LANGUAGES].sort(), 'all six languages must be detectable');
// detection (allowlist = currently detectable; full list when passed explicitly)
assert.equal(I.detectLanguage(['en-US', 'ru']), 'en');
assert.equal(I.detectLanguage(['ru-RU']), 'ru');
assert.equal(I.detectLanguage(['uk-UA', 'en']), 'uk', 'uk detectable since Pass 3');
assert.equal(I.detectLanguage(['de-DE']), 'de', 'de detectable since Pass 3');
assert.equal(I.detectLanguage(['es-ES']), 'es');
assert.equal(I.detectLanguage(['fr-FR', 'es-ES']), 'fr');
assert.equal(I.detectLanguage(['ja-JP']), 'ru', 'unsupported language -> fallback ru');
assert.equal(I.detectLanguage(['de-DE'], ['ru', 'en']), 'ru', 'explicit allowlist still respected');
assert.equal(I.detectLanguage(['ua-UA'], I.ALL_LANGUAGES), 'uk', 'ua alias');
assert.equal(I.detectLanguage(undefined), 'ru');
assert.equal(I.detectLanguage([]), 'ru');
assert.equal(I.languageFromTag('en-GB'), 'en');
assert.equal(I.languageFromTag('ja-JP'), undefined);
console.log('I18N CHECK OK | keys:', keys.length, '| coverage:', JSON.stringify(coverage), '| detectable:', I.DETECTABLE_LANGUAGES.join(','));

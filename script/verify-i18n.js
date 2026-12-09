// Run in a fresh Node process so an unsuccessful mitigation cannot affect the audit.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Vue = require('vue');
const stripFormats = require('./strip-i18n-formats');

async function verify() {
  const entry = 'node_modules/vue-i18n';
  const { packages } = require('../package-lock.json');
  assert.deepEqual(Object.keys(packages).filter(p => /(^|\/)node_modules\/vue-i18n$/.test(p)), [entry]);
  assert.equal(packages[entry].version, '8.28.2');
  assert.equal(require('vue-i18n/package.json').version, '8.28.2');

  // Node normally loads the CommonJS build. Exercise the ESM code webpack uses.
  const source = fs.readFileSync(require.resolve('vue-i18n/dist/vue-i18n.esm.js'), 'utf8');
  const code = Buffer.from(stripFormats(source)).toString('base64');
  const { default: VueI18n } = await import('data:text/javascript;base64,' + code);
  Vue.use(VueI18n);
  const root = new Vue({ i18n: new VueI18n({ locale: 'zh', fallbackLocale: 'zh' }) });
  const messages = { zh: { title: '中文' }, en: { title: 'English' } };
  const child = new Vue({ parent: root, __i18n: [JSON.stringify(messages)] });
  assert.notEqual(root.$i18n, child.$i18n);
  for (const i18n of [root.$i18n, child.$i18n]) {
    assert.equal(i18n.mergeDateTimeFormat, undefined);
    assert.equal(i18n.mergeNumberFormat, undefined);
  }
  for (const locale of ['zh', 'en', 'zh']) {
    root.$i18n.locale = locale;
    await Vue.nextTick();
    assert.equal(child.$t('title'), messages[locale].title);
  }

  // Check every emitted chunk as well, including any unguarded second import.
  const dist = path.join(__dirname, '../dist');
  let found = false;
  for (const name of fs.readdirSync(dist, { recursive: true }).filter(n => n.endsWith('.js'))) {
    const js = fs.readFileSync(path.join(dist, name), 'utf8');
    assert(!/mergeDateTimeFormat|mergeNumberFormat/.test(js), 'Unsafe vue-i18n method in ' + name);
    if (js.includes('mergeLocaleMessage') && js.includes('8.28.2')) found = true;
  }
  assert(found, 'Expected vue-i18n 8.28.2 in the production build');
}

verify().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

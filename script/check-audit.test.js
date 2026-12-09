// Run after the production build with node --test script/check-audit.test.js.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const stripFormats = require('./strip-i18n-formats');

const advisory = {
  name: 'vue-i18n', dependency: 'vue-i18n', severity: 'high',
  url: 'https://github.com/advisories/GHSA-mp7h-j8pr-w35w',
};
const finding = {
  name: 'vue-i18n', isDirect: true, severity: 'high',
  nodes: ['node_modules/vue-i18n'], via: [advisory],
};

test('only the verified format-merger mitigation can exempt a high finding', t => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'i18n-audit-'));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const report = path.join(tmp, 'audit.json');
  const run = (findings, script = __dirname) => {
    const counts = { total: findings.length, info: 0, low: 0, moderate: 0, high: 0, critical: 0 };
    for (const v of findings) counts[v.severity]++;
    fs.writeFileSync(report, JSON.stringify({
      vulnerabilities: Object.fromEntries(findings.map(v => [v.name, v])),
      metadata: { vulnerabilities: counts },
    }));
    return spawnSync(process.execPath, [path.join(script, 'check-audit.js'), report,
      require.resolve('./audit-allowlist.json')], { encoding: 'utf8' });
  };

  const ok = run([finding]);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /1 high mitigated/);
  // A duplicate key collapses to one entry while the summary still reports two.
  assert.match(run([finding, finding]).stdout, /incomplete or inconsistent/);
  for (const change of [
    { name: 'other' }, { severity: 'critical' }, { isDirect: false },
    { nodes: [...finding.nodes, 'node_modules/other/node_modules/vue-i18n'] },
    { via: [{ ...advisory, url: advisory.url + '-other' }] },
    { via: [{ ...advisory, severity: 'critical' }] },
    { via: [advisory, { ...advisory, url: 'another-advisory' }] },
    { via: [advisory, 'other'] },
  ]) {
    assert.equal(run([{ ...finding, ...change }]).status, 1, JSON.stringify(change));
  }
  for (const severity of ['high', 'critical']) {
    assert.equal(run([finding, { name: 'other', severity, via: ['vue-i18n'] }]).status, 1);
  }

  // Exercise the real checker against isolated release files without changing dist.
  const scripts = path.join(tmp, 'script');
  fs.mkdirSync(scripts);
  for (const name of ['check-audit.js', 'verify-i18n.js', 'strip-i18n-formats.js']) {
    fs.copyFileSync(path.join(__dirname, name), path.join(scripts, name));
  }
  fs.symlinkSync(path.resolve(__dirname, '../node_modules'), path.join(tmp, 'node_modules'), 'junction');
  fs.mkdirSync(path.join(tmp, 'dist'));
  const lock = path.join(tmp, 'package-lock.json');
  const chunk = path.join(tmp, 'dist/vendor.js');
  fs.copyFileSync(require.resolve('../package-lock.json'), lock);
  fs.writeFileSync(chunk, fs.readFileSync(require.resolve('vue-i18n/dist/vue-i18n.esm.js')));
  const unsafe = run([finding], scripts);
  assert.equal(unsafe.status, 1);
  assert.match(unsafe.stderr, /Unsafe vue-i18n method/);
  const source = fs.readFileSync(chunk, 'utf8');
  assert.throws(() => stripFormats(source + ' '), /Unexpected vue-i18n/);
  fs.writeFileSync(chunk, stripFormats(source));
  assert.equal(run([finding], scripts).status, 0);
  const changed = JSON.parse(fs.readFileSync(lock, 'utf8'));
  changed.packages['node_modules/vue-i18n'].version = '8.28.1';
  fs.writeFileSync(lock, JSON.stringify(changed));
  assert.equal(run([finding], scripts).status, 1);
});

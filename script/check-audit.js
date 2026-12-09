// Checks `npm audit --omit=dev --json` output against an advisory allowlist.
//
// Usage: node script/check-audit.js <audit.json> <audit-allowlist.json>
//
// High and critical findings fail except for one verified vue-i18n mitigation.
// Other direct advisories must be allowlisted. Packages that are only flagged
// through another vulnerable package (no advisory of their own) pass when
// that package passes, because it is checked on its own entry.

const fs = require('fs');
const { spawnSync } = require('node:child_process');

function isI18nCandidate(name, finding) {
  const [via] = finding.via;
  return name === 'vue-i18n' && finding.name === name && finding.isDirect === true &&
    finding.severity === 'high' && Array.isArray(finding.nodes) &&
    finding.nodes.length === 1 && finding.nodes[0] === 'node_modules/vue-i18n' &&
    finding.via.length === 1 && via && via.name === name && via.dependency === name &&
    via.severity === 'high' && via.url === 'https://github.com/advisories/GHSA-mp7h-j8pr-w35w';
}

const [auditPath, allowlistPath] = process.argv.slice(2);
if (!auditPath || !allowlistPath) {
  console.error('usage: node script/check-audit.js <audit.json> <audit-allowlist.json>');
  process.exit(2);
}

let audit;
try {
  audit = JSON.parse(fs.readFileSync(auditPath, 'utf8'));
} catch (e) {
  console.log(`could not parse npm audit output: ${e.message}`);
  process.exit(1);
}
if (audit.error) {
  console.log(`npm audit failed: ${audit.error.summary || audit.message || JSON.stringify(audit.error)}`);
  process.exit(1);
}

const allowlist = JSON.parse(fs.readFileSync(allowlistPath, 'utf8')).advisories;
const advisoryId = (via) => (via.url || '').split('/').pop() || String(via.source);

const problems = [];
const reported = new Set();
const vulnerabilities = audit.vulnerabilities;
const counts = audit.metadata && audit.metadata.vulnerabilities;
if (!vulnerabilities || !counts || Object.keys(vulnerabilities).length !== counts.total ||
    ['high', 'critical'].some(level =>
      Object.values(vulnerabilities).filter(v => v.severity === level).length !== counts[level])) {
  console.log('incomplete or inconsistent npm audit report');
  process.exit(1);
}
let mitigated = false;

for (const [name, vulnerability] of Object.entries(vulnerabilities)) {
  const advisories = vulnerability.via.filter((via) => typeof via === 'object').map(advisoryId);
  const through = vulnerability.via.filter((via) => typeof via === 'string');
  advisories.forEach((id) => reported.add(id));

  const unlisted = advisories.filter((id) => !allowlist[id]);
  const label = [
    advisories.length ? advisories.join(', ') : null,
    through.length ? `via ${through.join(', ')}` : null,
  ].filter(Boolean).join('; ');
  console.log(`${vulnerability.severity.padEnd(8)} ${name}  ${label}`);

  if (isI18nCandidate(name, vulnerability)) {
    const check = spawnSync(process.execPath, [require.resolve('./verify-i18n')], { stdio: 'inherit' });
    if (check.status === 0) {
      mitigated = true;
      console.log('  verified vue-i18n 8.28.2: both format mergers removed from the build');
      continue;
    }
    problems.push('vue-i18n mitigation verification failed');
  }

  if (vulnerability.severity === 'high' || vulnerability.severity === 'critical') {
    problems.push(`${name} is ${vulnerability.severity}`);
  }
  if (unlisted.length) {
    problems.push(`${name} has advisories not in the allowlist: ${unlisted.join(', ')}`);
  }
}

for (const id of Object.keys(allowlist)) {
  if (!reported.has(id)) {
    console.log(`note: allowlisted ${id} (${allowlist[id].package}) is no longer reported; consider removing it`);
  }
}

const summary = `${counts.total || 0} findings (low ${counts.low || 0}, moderate ${counts.moderate || 0}, ` +
  `high ${counts.high || 0}, critical ${counts.critical || 0})`;

if (problems.length) {
  problems.forEach((problem) => console.log(`problem: ${problem}`));
  console.log(`${summary}; ${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`${summary}; ${mitigated ? '1 high mitigated, remaining findings allowlisted' : 'all allowlisted'}`);

// GHSA-mp7h-j8pr-w35w affects these two unused format mergers in 8.28.2.
// Remove them from the ESM build shared by root and component-local instances.
// Re-review the workaround if the upstream distribution changes.
const { createHash } = require('node:crypto');

module.exports = function stripI18nFormats(source) {
  const hash = createHash('sha256').update(source).digest('hex');
  if (hash !== '73c63c8f465d7547d2667a809a915d36a6caeb51d25585d71cb763971051ba99') {
    throw new Error('Unexpected vue-i18n ESM source. Review GHSA-mp7h-j8pr-w35w before upgrading.');
  }
  for (const method of ['mergeDateTimeFormat', 'mergeNumberFormat']) {
    const start = source.indexOf('VueI18n.prototype.' + method + ' = function ');
    const end = source.indexOf('\n};', start);
    if (start < 0 || end < 0) throw new Error('Cannot remove ' + method);
    source = source.slice(0, start) + source.slice(end + 3);
  }
  return source;
};

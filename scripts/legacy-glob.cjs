const modern = require('glob');
const { promisify } = require('node:util');

if (
  typeof modern.glob !== 'function' ||
  typeof modern.globSync !== 'function'
) {
  throw Error('Modern glob API unavailable.');
}

function sorted(entries) {
  return entries.sort((a, b) =>
    a.localeCompare(b, 'en')
  );
}

function normalize(options = {}) {
  const result = { ...options };

  // Legacy glob follows symlinks only when explicitly enabled.
  result.follow = options.follow === true;

  // Legacy callers expect string paths.
  result.withFileTypes = false;

  return result;
}

function legacyGlob(pattern, options, callback) {
  if (typeof options === 'function') {
    callback = options;
    options = {};
  }

  const result = modern
    .glob(pattern, normalize(options))
    .then(sorted);

  if (typeof callback === 'function') {
    result.then(
      files => callback(null, files),
      error => callback(error)
    );

    return;
  }

  return result;
}

Object.assign(legacyGlob, modern);

legacyGlob.sync = (pattern, options) =>
  sorted(modern.globSync(
    pattern,
    normalize(options)
  ));

legacyGlob.glob = legacyGlob;
legacyGlob.globSync = legacyGlob.sync;

legacyGlob[promisify.custom] = (pattern, options) =>
  legacyGlob(pattern, options);

module.exports = legacyGlob;

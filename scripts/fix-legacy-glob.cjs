const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

const consumers = [
  '@jest/reporters',
  'jest-config',
  'jest-runtime',
  'test-exclude',
];

const bridge = fs.readFileSync(
  path.join(__dirname, 'legacy-glob.cjs'),
  'utf8'
);

function walk(directory) {
  const result = [];

  for (const entry of fs.readdirSync(
    directory,
    { withFileTypes: true }
  )) {
    const file = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules') {
        result.push(...walk(file));
      }
    } else if (
      entry.isFile() &&
      /\.(?:js|cjs)$/.test(entry.name) &&
      entry.name !== 'ted-legacy-glob.cjs'
    ) {
      result.push(file);
    }
  }

  return result;
}

for (const name of consumers) {
  const directory = path.join(
    root,
    'node_modules',
    name
  );

  if (!fs.existsSync(directory)) {
    // Dev dependencies may be omitted in production installs.
    continue;
  }

  const manifest = JSON.parse(
    fs.readFileSync(
      path.join(directory, 'package.json'),
      'utf8'
    )
  );

  const expectedMajor = name === 'test-exclude'
    ? 6
    : 30;

  if (Number(manifest.version.split('.')[0]) !== expectedMajor) {
    throw Error(
      `Review compatibility bridge for ${name}@${manifest.version}; ` +
      `expected major version ${expectedMajor}`
    );
  }

  const bridgePath = path.join(
    directory,
    'ted-legacy-glob.cjs'
  );

  fs.writeFileSync(bridgePath, bridge, 'utf8');

  const searchRoot = fs.existsSync(
    path.join(directory, 'build')
  )
    ? path.join(directory, 'build')
    : directory;

  let patched = 0;
  let alreadyPatched = 0;

  for (const file of walk(searchRoot)) {
    const original = fs.readFileSync(file, 'utf8');

    const relative = path.relative(
      path.dirname(file),
      bridgePath
    ).replace(/\\/g, '/');

    const importPath = relative.startsWith('.')
      ? relative
      : './' + relative;

    const updated = original.replace(
      /require\((['"])glob\1\)/g,
      () => `require(${JSON.stringify(importPath)})`
    );

    if (updated !== original) {
      fs.writeFileSync(file, updated, 'utf8');

      patched++;
    } else if (
      original.includes('ted-legacy-glob.cjs')
    ) {
      alreadyPatched++;
    }
  }

  if (!patched && !alreadyPatched) {
    throw Error(
      `Legacy glob import not found in ${name}`
    );
  }

  console.log(
    `${name}: ${patched} patched, ` +
    `${alreadyPatched} already compatible`
  );
}

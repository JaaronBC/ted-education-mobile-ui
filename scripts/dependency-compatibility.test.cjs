const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createRequire } = require('node:module');
const { promisify } = require('node:util');

const glob = require('./legacy-glob.cjs');

test('modern glob supports legacy synchronous calls', () => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'ted-glob-')
  );

  try {
    fs.writeFileSync(
      path.join(directory, 'include.js'),
      ''
    );

    fs.writeFileSync(
      path.join(directory, 'exclude.js'),
      ''
    );

    assert.deepEqual(
      glob.sync('*.js', {
        cwd: directory,
        ignore: ['exclude.js'],
        nodir: true,
      }),
      ['include.js']
    );
  } finally {
    fs.rmSync(directory, {
      recursive: true,
      force: true,
    });
  }
});

test('legacy callback and promisify glob interfaces work', async () => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'ted-glob-')
  );

  try {
    fs.writeFileSync(
      path.join(directory, 'example.js'),
      ''
    );

    const callbackResult = await new Promise(
      (resolve, reject) => {
        glob('*.js', {
          cwd: directory,
        }, (error, files) => {
          if (error) reject(error);
          else resolve(files);
        });
      }
    );

    assert.deepEqual(
      callbackResult,
      ['example.js']
    );

    assert.deepEqual(
      await promisify(glob)('*.js', {
        cwd: directory,
      }),
      ['example.js']
    );
  } finally {
    fs.rmSync(directory, {
      recursive: true,
      force: true,
    });
  }
});

test('installed glob respects ignored files in brace-containing directories', () => {
  const directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'ted-glob-')
  );

  const nested = path.join(
    directory,
    'root{a,b}'
  );

  try {
    fs.mkdirSync(nested);

    fs.writeFileSync(
      path.join(nested, 'include.js'),
      ''
    );

    fs.writeFileSync(
      path.join(nested, 'exclude.js'),
      ''
    );

    const result = glob.sync('*.js', {
      cwd: nested,
      nodir: true,
      ignore: ['exclude.js'],
    });

    assert.deepEqual(result, ['include.js']);
  } finally {
    fs.rmSync(directory, {
      recursive: true,
      force: true,
    });
  }
});

test('SVG dependency uses a functioning patched CSS selector engine', () => {
  const requireSvg = createRequire(
    path.join(
      __dirname,
      '../node_modules/react-native-svg/package.json'
    )
  );

  const css = requireSvg('css-select');

  const requireCss = createRequire(
    requireSvg.resolve('css-select')
  );

  const { Element } = requireCss('domhandler');
  const parser = requireCss('css-what');

  const first = new Element('rect', {
    class: 'accent',
    id: 'first',
  });

  const second = new Element('circle', {
    class: 'ordinary',
    id: 'second',
  });

  assert.deepEqual(
    css.selectAll('.accent', [first, second]),
    [first]
  );

  assert.equal(
    parser.stringify(parser.parse('rect.accent')),
    'rect.accent'
  );

  assert.equal(
    css.is(second, '.accent'),
    false
  );
});

test('lockfile contains no vulnerable versions of repaired dependencies', () => {
  const lock = require('../package-lock.json');

  const versions = name =>
    Object.entries(lock.packages)
      .filter(([key]) =>
        key.endsWith('/node_modules/' + name) ||
        key === 'node_modules/' + name
      )
      .map(([, pkg]) => pkg.version);

  const globs = versions('glob');
  const parsers = versions('css-what');
  const matchers = versions('minimatch');

  assert.ok(globs.length > 0);
  assert.ok(parsers.length > 0);

  assert.ok(globs.every(v => v === '14.0.9'));
  assert.ok(parsers.every(v => v === '8.1.0'));

  assert.ok(
    matchers
      .filter(v => v.startsWith('11.'))
      .every(v => v === '11.0.12')
  );
});

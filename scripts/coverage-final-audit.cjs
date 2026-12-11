const fs = require('node:fs');
const path = require('node:path');

const input = process.argv[2];

const coverage = JSON.parse(
  fs.readFileSync(input, 'utf8')
);

const result = [];

for (const [filename, entry] of Object.entries(coverage)) {
  const relative = path.relative(process.cwd(), filename);

  const source = fs.existsSync(filename)
    ? fs.readFileSync(filename, 'utf8').split(/\r?\n/)
    : [];

  const snippet = location => {
    if (!location?.start?.line) return '';

    const start = Math.max(0, location.start.line - 2);
    const end = Math.min(
      source.length,
      (location.end?.line || location.start.line) + 1
    );

    return source.slice(start, end)
      .map((line, index) => `${start + index + 1}: ${line}`)
      .join('\n');
  };

  const statements = Object.entries(entry.s)
    .filter(([, count]) => count === 0)
    .map(([id]) => ({
      id,
      location: entry.statementMap[id],
      source: snippet(entry.statementMap[id]),
    }));

  const functions = Object.entries(entry.f)
    .filter(([, count]) => count === 0)
    .map(([id]) => ({
      id,
      name: entry.fnMap[id].name,
      location: entry.fnMap[id].loc,
      source: snippet(entry.fnMap[id].loc),
    }));

  const branches = [];

  for (const [id, counts] of Object.entries(entry.b)) {
    const info = entry.branchMap[id];

    counts.forEach((count, index) => {
      if (count !== 0) return;

      branches.push({
        id,
        index,
        type: info.type,
        line: info.line,
        location: info.locations[index],
        source: snippet(info.loc),
      });
    });
  }

  if (
    statements.length ||
    functions.length ||
    branches.length
  ) {
    result.push({
      file: relative,
      missingStatements: statements.length,
      missingFunctions: functions.length,
      missingBranches: branches.length,
      statements,
      functions,
      branches,
    });
  }
}

result.sort((a, b) =>
  (
    b.missingBranches +
    b.missingStatements +
    b.missingFunctions
  ) -
  (
    a.missingBranches +
    a.missingStatements +
    a.missingFunctions
  )
);

console.log(JSON.stringify(result, null, 2));
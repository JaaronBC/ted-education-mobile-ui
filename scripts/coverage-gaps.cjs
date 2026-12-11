// Read the actual Istanbul report without modifying coverage or source files.
const fs = require('node:fs');
const path = require('node:path');
const report = path.resolve(process.argv[2] || 'coverage/coverage-final.json');
const sourceRoot = path.resolve(process.argv[3] || '.');
if (!fs.existsSync(report)) {
  console.error(`Coverage report not found: ${report}`);
  process.exit(1);
}
const data = JSON.parse(fs.readFileSync(report, 'utf8'));
const totals = Object.fromEntries(['statements','branches','functions','lines'].map(k => [k,{covered:0,total:0}]));
const files = Object.entries(data).map(([file, entry]) => {
  const statements = Object.entries(entry.s);
  const functions = Object.entries(entry.f);
  const branches = Object.entries(entry.b).flatMap(([id, counts]) => counts.map((count,index) => ({id,index,count})));
  const lineHits = new Map();
  for (const [id,count] of statements) {
    const line = entry.statementMap[id].start.line;
    lineHits.set(line, Math.max(lineHits.get(line) || 0,count));
  }
  const counts = {statements:statements.map(([,n])=>n),functions:functions.map(([,n])=>n),branches:branches.map(x=>x.count),lines:[...lineHits.values()]};
  for (const [k,values] of Object.entries(counts)) {
    totals[k].total += values.length;
    totals[k].covered += values.filter(n=>n>0).length;
  }
  const gaps = {
    statements:statements.filter(([,n])=>n===0).map(([id])=>({id,location:entry.statementMap[id]})),
    functions:functions.filter(([,n])=>n===0).map(([id])=>({id,name:entry.fnMap[id].name,location:entry.fnMap[id].loc})),
    branches:branches.filter(x=>x.count===0).map(({id,index})=>({id,index,type:entry.branchMap[id].type,location:entry.branchMap[id].locations[index] || entry.branchMap[id].loc})),
    lines:[...lineHits].filter(([,n])=>n===0).map(([line])=>line).sort((a,b)=>a-b),
  };
  const missing = Object.values(gaps).reduce((sum,items)=>sum+items.length,0);
  return {file:path.relative(sourceRoot,file),missing,...gaps};
}).filter(file=>file.missing>0).sort((a,b)=>b.missing-a.missing || a.file.localeCompare(b.file));
const summary = Object.fromEntries(Object.entries(totals).map(([k,v])=>[k,{...v,percentage:v.total ? Number((100*v.covered/v.total).toFixed(4)):100}]));
console.log(JSON.stringify({summary,filesWithGaps:files.length,files},null,2));

// npm test: everything here runs in plain Node, in a few seconds. The slower voice checks are in tests/voice (see its README).
const fs = require('fs'), path = require('path');
const all = [];
global.test = (name, run) => all.push([name, run]);
for (const f of fs.readdirSync(__dirname).filter((n) => n.endsWith('.test.js')).sort()) require(path.join(__dirname, f));
(async () => {
  let bad = 0;
  for (const [name, run] of all) { try { await run(); console.log('ok   ', name); } catch (e) { bad++; console.log('WRONG', name, '\n     ', e.message); } }
  console.log(`${all.length - bad} of ${all.length} right`);
  process.exit(bad ? 1 : 0);
})();

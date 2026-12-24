// Tables: every value with the name of its column, whichever way the table reached her.
const assert = require('assert');
const { value, tell, prepare, expand, grids, blocksOf } = require('../src/main/read/table');
const { noteBlocks } = require('../src/main/read/note');
const { pick } = require('../src/main/read/pick');
const { wanted, decide } = require('../src/main/read/where');
const { readCommand } = require('../src/main/read/words');
const test = global.test;
const said = (blocks) => expand(blocks).map((b) => b.text);
const T = (...rows) => rows.map((r, n) => r.map((t) => ({ t, ...(n ? {} : { h: 1 }) })));

test('signs in a table are said, not dropped', () => {
  for (const [a, b] of [['✓', 'yes'], ['❌', 'no'], ['—', ''], ['-5%', 'minus 5%'], ['−$1,200', 'minus 1 thousand 200 dollars'], ['($1,200)', 'minus 1 thousand 200 dollars'], ['(4,500)', 'minus 4,500'], ['$1.50', '1 dollar and 50 cents'], ['$0.05', '5 cents'], ['RM 1,200', '1 thousand 200 ringgit'], ['$20.00', '20 dollars'], ['$10-20', '10 to 20 dollars'], ['$1/month', '1 dollar per month'], ['$1M', '1 million dollars'], ['2,010', '2 thousand 10'], ['$2,010', '2 thousand 10 dollars'], ['1.2M', '1.2 million'], ['$1.2M', '1.2 million dollars'], ['2026-12-24', '24 December 2026'],
    ['<5', 'less than 5'], ['≥ 10', 'at least 10'], ['★★★☆☆', '3 out of 5 stars'], ['10–20', '10–20'], ['10^6', '10 to the power of 6'], ['12 m^2', '12 m squared'], ['3/4', '3 slash 4'], ['✅ Done', 'Done'], ['±0.3', 'plus or minus 0.3'], ['.5', '0.5'], ['1,234,567', '1,234,567'], ['A\nB', 'A, B']]) assert.equal(value(a), b, a);
});
test('a note table: columns first, then each row with its column names', () => {
  const s = said(noteBlocks('# Prices\n\nThis week.\n\n| Fruit | Price | Stock |\n|---|--:|:-:|\n| Apple | $1.50 | ✓ |\n| [[Durian\\|King of fruit]] | | ❌ |\n\nThat was all.', 'Prices'));
  assert.deepEqual(s, ['Prices', 'This week.', 'A table with 2 rows and 3 columns: Fruit, Price and Stock.', 'Apple. Price: 1 dollar and 50 cents. Stock: yes.', 'King of fruit. Price: blank. Stock: no.', 'That is the end of the table.', 'That was all.']);
  assert(!said(noteBlocks('one | two\nand no line under it', 'x')).some((t) => /table/.test(t)));
});
test('merged cells and headings of two lines', () => {
  const t = tell([[{ t: 'Region', c: 0, d: 2, h: 1 }, { t: '2025', c: 1, s: 2, h: 1 }, { t: '2026', c: 3, s: 2, h: 1 }], [1, 2, 3, 4].map((c) => ({ t: c % 2 ? 'Q1' : 'Q2', c, h: 1 })),
    [{ t: 'North', c: 0, d: 2 }, ...[1, 2, 3, 4].map((c) => ({ t: String(c), c }))], [1, 2, 3, 4].map((c) => ({ t: String(c + 4), c })), [{ t: 'Asia', c: 0, s: 5 }], [{ t: 'South', c: 0 }, { t: '9', c: 1, s: 2 }, { t: '10', c: 3 }, { t: '11', c: 4 }]]);
  assert.deepEqual(t.rows.slice(2).map((r) => r.join(' ')), ['North. 2025 Q1: 1. 2025 Q2: 2. 2026 Q1: 3. 2026 Q2: 4.', 'North. 2025 Q1: 5. 2025 Q2: 6. 2026 Q1: 7. 2026 Q2: 8.', 'Asia:', 'South. 2025 Q1 to 2025 Q2: 9. 2026 Q1: 10. 2026 Q2: 11.']);
});
test('no headings: none are made up', () => {
  assert.deepEqual(tell([[{ t: 'Tea' }, { t: 'Milk' }], [{ t: 'Hot' }, { t: 'Cold' }]]).rows, [['Tea: Milk.'], ['Hot: Cold.']]);
  assert.equal(tell([[{ t: 'Name' }, { t: 'Age' }], [{ t: 'Ann' }, { t: '31' }]]).rows[0], null, 'words over numbers are headings');
});
test('a page: the table is read in its place, and skipped menus stay skipped', () => {
  const p = (t, i, z = ['main']) => ({ k: 'p', l: 0, t, links: 0, z, p: [1, 2, 10 + i], n: '', y: i * 50, h: 40 });
  const long = 'This paragraph is long enough to be real prose about fruit, and it ends the way that prose does.';
  const tr = (cells, tb, i, z = ['main']) => ({ k: 'tr', l: i, t: cells.join(' '), links: 0, z, p: [1, tb], n: '', y: 0, h: 20, tb, cap: '', cells: cells.map((t, c) => ({ t, c, s: 1, d: 1, h: i ? 0 : 1 })) });
  const page = prepare({ selected: '', blocks: [p('A' + long, 0), p('B' + long, 1), tr(['Fruit', 'Price'], 7, 0), tr(['Apple', '3'], 7, 1), tr(['Pear', '3'], 7, 2), p('C' + long, 5), tr(['Menu', 'Home'], 8, 0, ['nav']), tr(['x', 'y'], 8, 1, ['nav'])] });
  const s = said(pick(page, 'x').blocks);
  assert.equal(s.length, 7); assert.deepEqual(s.slice(2, 6), ['A table with 2 rows and 2 columns: Fruit and Price.', 'Apple: 3.', 'Pear: 3.', 'That is the end of the table.']);
});
test('words at places: a table is found, two columns of writing are not', () => {
  const at = (t, x, y, w = t.length * 0.01) => ({ t, x, y, w, h: 0.02 });
  const g = grids([at('Name', 0.1, 0.1), at('Unit price', 0.4, 0.1), at('Left', 0.7, 0.1), at('Blue pen', 0.1, 0.14), at('2.50', 0.45, 0.14), at('10', 0.72, 0.14), at('Ruler', 0.1, 0.18), at('7', 0.72, 0.18), at('Glue', 0.1, 0.22), at('1.10', 0.45, 0.22), at('0', 0.72, 0.22)]);
  assert.equal(g.length, 1);
  assert.deepEqual(said(blocksOf(g[0].rows)).slice(1), ['Blue pen. Unit price: 2.50. Left: 10.', 'Ruler. Unit price: blank. Left: 7.', 'Glue. Unit price: 1.10. Left: 0.']);
  // two lines of headings, and two numbers read as one piece
  const two = grids([at('Model', 0.1, 0.1), at('Score', 0.42, 0.1, 0.16), at('Cost', 0.72, 0.1, 0.16), at('DE', 0.4, 0.13, 0.05), at('FR', 0.55, 0.13, 0.05), at('DE', 0.7, 0.13, 0.05), at('FR', 0.85, 0.13, 0.05), ...['Big', 'Mid', 'Low'].flatMap((m, n) => [at(m, 0.1, 0.16 + n * 0.03), ...(n ? [at('24.6', 0.4, 0.16 + n * 0.03, 0.05), at('39.2', 0.55, 0.16 + n * 0.03, 0.05)] : [at('25.1 40.4', 0.4, 0.16, 0.2)]), at('7', 0.7, 0.16 + n * 0.03, 0.05), at('8', 0.85, 0.16 + n * 0.03, 0.05)])]);
  assert.equal(said(blocksOf(two[0].rows))[1], 'Big. Score DE: 25.1. Score FR: 40.4. Cost DE: 7. Cost FR: 8.');
  const sheet = grids([...['A', 'B', 'C'].map((t, i) => at(t, 0.2 + i * 0.2, 0.05, 0.01)), ...[['Name', 'Hours', 'Pay'], ['Aina', '12', '$20'], ['Ben', '8', '$25']].flatMap((r, n) => [at(String(n + 1), 0.05, 0.1 + n * 0.04), ...r.map((t, i) => at(t, 0.13 + i * 0.2, 0.1 + n * 0.04))])]);
  assert.deepEqual(said(blocksOf(sheet[0].rows)).slice(1), ['Aina. Hours: 12. Pay: 20 dollars.', 'Ben. Hours: 8. Pay: 25 dollars.'], 'letters and numbers of a spreadsheet are left out');
  const prose = [0, 1, 2, 3, 4, 5].flatMap((n) => [at('words that go on and on in the left column here', 0.08, 0.1 + n * 0.03, 0.4), at('and other words that go on in the right column', 0.52, 0.1 + n * 0.03, 0.4)]);
  assert.equal(grids(prose).length, 0);
});
test('asking for a table, and skipping one', () => {
  assert.deepEqual(wanted('read the table'), { table: 0, only: true }); assert.equal(wanted('read the second table').table, 2); assert.equal(wanted('read me table 3').table, 3);
  assert(!(wanted('read the table of contents') || {}).table && (wanted('read the table of contents') || {}).table !== 0);
  assert.equal(readCommand('can you read the table', false).want.table, 0); assert.equal(readCommand('skip the table', true).by, 'table');
  const l = (text, table = 0) => ({ text, table, first: true, kind: 'p', l: 9 }), lines = [l('a'), l('b', 5), l('c', 5), l('d'), l('e', 6)];
  assert.deepEqual(decide(lines, { table: 0, only: true }, { here: 3 }).on, [[4, 5]]); assert.deepEqual(decide(lines, { table: 1, only: true }).on, [[1, 3]]); assert(decide(lines, { table: 4, only: true }).ask);
});

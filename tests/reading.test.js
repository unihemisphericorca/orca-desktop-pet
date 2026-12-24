// What she reads when a few words were left selected.
const assert = require('assert');
const { Reader, leftover } = require('../src/main/read/reader');
const test = global.test;
const para = (i, y) => ({ k: 'p', l: 0, t: `Paragraph number ${i} of the story goes on for a good while, so that it is real prose, and then it stops.`, links: 0, z: ['main'], p: [1, 2], n: '', y, h: 40 });
const page = (selected, blocks = [0, 1, 2, 3, 4, 5].map((i) => para(i, 60 + i * 60))) => ({ selected, blocks, images: [], nodes: 58, height: 900 });

test('a double-clicked word is not all she reads', () => {
  assert(leftover(page('story'), 'can you read this', 900));
  assert(!leftover(page('story'), 'read the selected text', 900), 'you said so');
  assert(!leftover(page(para(1, 0).t), 'read this', 900), 'a whole sentence you can see was chosen on purpose');
  assert(leftover(page(para(9, 0).t, [...Array(9).keys()].map((i) => para(i, i * 60)).concat(para(9, 4000))), 'read this', 900), 'chosen far below, out of sight');
  assert(!leftover(page('Hello there', [para(0, 50)]), 'read this', 900), 'nothing more to read');
  assert(!leftover(page(''), '', 900));
});
const reading = async (selected, text) => {
  const helper = { ask: async (what) => (what === 'window' ? { title: 'A story', page: 'A story', url: 'https://example.com/a', web: true, doc: '' } : what === 'blocks' ? page(selected) : {}) };
  const voice = { speechEpoch: 0, style: { speed: 1 }, stopSpeaking() { this.speechEpoch++; }, make: () => new Promise(() => {}), send() {} };
  const logs = [], r = new Reader(voice, helper, { targets: async () => [{ pid: 1, owner: 'Brave Browser', name: 'A story', x: 0, y: 0, w: 1200, h: 900 }], changed() {}, log: (l) => logs.push(l), looking() {}, show() {}, ended() {}, partEnded() {} });
  await r.start({}, null, text);
  return { n: r.lines.length, logs: logs.join('\n') };
};
test('she reads the page, and her log says which app and how much, never the words', async () => {
  const a = await reading('story', 'can you read this');
  assert(a.n >= 6, `only ${a.n}`); assert(/Brave Browser/.test(a.logs) && /\d+ letters/.test(a.logs) && !/Paragraph/.test(a.logs));
  assert.equal((await reading(para(2, 0).t, 'read this')).n, 1);
});

test('a table on the page: columns are named wherever she begins, and it can be skipped or asked for', async () => {
  const tr = (cells, i) => ({ k: 'tr', l: i, t: cells.join(' '), links: 0, z: ['main'], p: [1, 2, 9], n: '', y: 200 + i * 30 - scrolled, h: 28, tb: 9, cap: '', cells: cells.map((t, c) => ({ t, c, s: 1, d: 1, h: i ? 0 : 1 })) });
  let scrolled = 0;
  const get = () => ({ ...page(''), blocks: [para(0, 60 - scrolled), para(1, 120 - scrolled), tr(['Fruit', 'Price', 'Stock'], 0), tr(['Apple', '-5', '✓'], 1), tr(['Pear', '3', ''], 2), tr(['Fig', '3', '✗'], 3), para(2, 400 - scrolled), para(3, 460 - scrolled)] });
  const helper = { ask: async (what) => (what === 'window' ? { title: 'A story', page: 'A story', url: 'https://example.com/a', web: true, doc: '' } : what === 'blocks' ? get() : {}) };
  const make = () => { const voice = { speechEpoch: 0, style: { speed: 1 }, stopSpeaking() { this.speechEpoch++; }, make: () => new Promise(() => {}), send() {} };
    return new Reader(voice, helper, { targets: async () => [{ pid: 1, owner: 'Brave Browser', name: 'A story', x: 0, y: 0, w: 1200, h: 900 }], changed() {}, log() {}, looking() {}, show() {}, ended() {}, partEnded() {} }); };
  const r = make();
  await r.start({}, null, 'read this');
  assert.deepEqual(r.lines.filter((l) => l.table).map((l) => l.text), ['A table with 3 rows and 3 columns: Fruit, Price and Stock.', 'Apple. Price: minus 5. Stock: yes.', 'Pear. Price: 3. Stock: blank.', 'Fig. Price: 3. Stock: no.', 'That is the end of the table.']);
  assert.equal(r.lines.find((l) => /^Pear/.test(l.text)).block, 4, 'she scrolls to the row she reads');
  r.jump(r.lines.findIndex((l) => /^Apple/.test(l.text))); r.skip('table');
  assert(!r.lines[r.at].table && /number 2/.test(r.lines[r.at].text));
  const t = make(); await t.start({ table: 0, only: true }, null, 'read the table');
  assert.equal(t.lines.filter((l) => l.on).length, 5); assert(/^A table/.test(t.lines[t.at].text));
  scrolled = 255;                                            // the headings and the first row are above the edge
  const m = make(); await m.start({}, null, 'read this');
  assert(/^(?:Apple|Pear)/.test(m.lines[m.at].text), m.lines[m.at].text);
});

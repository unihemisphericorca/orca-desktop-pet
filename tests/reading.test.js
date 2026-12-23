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

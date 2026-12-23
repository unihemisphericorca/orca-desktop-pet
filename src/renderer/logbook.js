// Her logbook window: a book you can leaf through, filled from what the main process gives: counts and dates.
const $ = (id) => document.getElementById(id);
// Rachel's pick, 23 December 2026, by the numbers in design/gallery. The scenes in pictures/ are look S2 (Boat watercolour).
// The animals here are paper lanterns; on the desktop they stay the realistic ones (style 1, Fjord at dusk).
const COVER = 'C13', INSIDE = 'P15', FONT = 'F10', PINS = 'T6', PAGES = 22, ANIMALS = 60, ECHO = 12;
const style = (n) => STYLES.find((s) => s.n === n), pick = (list, id) => list.find((x) => x.id === id);
// one she has not caught yet is only a shape in the ink of the page
const shapes = {};
function animal(id, known) {
  const c = Fish.draw(style(ANIMALS), id); if (known) return c; if (shapes[id]) return shapes[id];
  const s = document.createElement('canvas'); s.width = c.width; s.height = c.height; const g = s.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = style(PAGES).soft; g.fillRect(0, 0, s.width, s.height); return (shapes[id] = s);
}
const CROP = { herring: [0.24, 0.78], mackerel: [0.24, 0.76], salmon: [0.2, 0.78], lumpfish: [0.06, 0.88], seal: [0.27, 0.79] };
let book = null;
async function draw() {
  await Promise.all(['60px "Special Elite"', '700 60px "Caveat"'].map((f) => document.fonts.load(f))).catch(() => {});      // the cover title is measured, so its lettering comes first
  const data = await window.logbook.view();
  if (!data) return;
  if (book) { book.set({ data }); return; }
  book = OrcaBook.mount($('book'), {
    data, cover: pick(OrcaBook.COVERS, COVER), inside: pick(OrcaBook.INSIDES, INSIDE), font: pick(OrcaBook.FONTS, FONT), paint: paintOf(style(PAGES)), crop: CROP,
    fish: animal, scene: (id) => `pictures/${id}.webp`, pin: (p) => OrcaPins.draw(p.n, PINS, 200, { empty: !p.got, set: p.set }), end: ends(style(ANIMALS), style(ECHO), style(PAGES).ink)
  });
}
addEventListener('keydown', (e) => { if (book && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) book.turn(e.key === 'ArrowRight' ? 1 : -1); });
window.logbook.changed(draw);
draw();

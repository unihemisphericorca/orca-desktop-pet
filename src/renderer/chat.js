// The "say something" line: Enter sends, Esc closes.
const input = document.getElementById('t');

function open() { input.value = ''; input.focus(); }
window.chat.onShow(open);
window.addEventListener('focus', () => input.focus());

input.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') { window.chat.close(); return; }
  if (e.key === 'Enter' && !e.isComposing) {
    const text = input.value.trim();
    if (text) { window.chat.submit(text); input.value = ''; }
  }
});

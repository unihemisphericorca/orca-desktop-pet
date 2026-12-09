const list = document.getElementById('list');
async function draw() {
  const items = await window.memory.list();
  list.textContent = '';
  if (!items.length) { const e = document.createElement('li'); e.className = 'empty'; e.textContent = 'Nothing yet. Say "remember …" to her, and you decide each time.'; list.appendChild(e); }
  for (const m of items) {
    const li = document.createElement('li');
    const t = document.createElement('span'); t.textContent = m.text;
    const b = document.createElement('button'); b.textContent = 'Forget';
    b.onclick = async () => { await window.memory.forget(m.id); draw(); };
    li.append(t, b); list.appendChild(li);
  }
  document.getElementById('all').style.display = items.length ? '' : 'none';
}
document.getElementById('all').onclick = async () => { await window.memory.clear(); draw(); };
draw();

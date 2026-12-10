const $ = (id) => document.getElementById(id);
window.look.onShow((d) => {
  $('src').textContent = 'From: ' + d.source;
  $('img').src = d.preview;
  $('text').value = d.text || '';
  $('q').value = d.question || 'What do you think? Any ideas for me?';
  const notes = [];
  if (d.hidden) notes.push(`${d.hidden} thing${d.hidden > 1 ? 's' : ''} that looked secret ${d.hidden > 1 ? 'were' : 'was'} hidden.`);
  if (d.cut) notes.push('Long text was shortened.');
  if (!d.text) notes.push('No words were found.');
  $('note').textContent = notes.join(' ');
  $('send').focus();
});
const send = () => window.look.send($('text').value, $('q').value);
$('send').onclick = send;
$('cancel').onclick = () => window.look.cancel();
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') window.look.cancel();
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) send();
});

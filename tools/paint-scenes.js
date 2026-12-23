// Paints the legend scenes once and saves them as pictures: npx electron tools/paint-scenes.js [looks, e.g. S1,S2]
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path'), R = path.join(__dirname, '..');
const looks = (process.argv.slice(2).find((a) => /^S\d/.test(a)) || Array.from({ length: 10 }, (_, i) => 'S' + (i + 1)).join()).split(',');
app.setPath('userData', path.join(require('os').tmpdir(), 'orca-paint-' + looks[0]));
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false }); await w.loadURL('data:text/html,x'); const run = (c) => w.webContents.executeJavaScript(c);
  for (const f of ['src/renderer/prey.js', 'design/poses.js', 'src/renderer/scenes.js']) await run(fs.readFileSync(path.join(R, f), 'utf8') + ';1');
  await run('OrcaScenes.ready().then(()=>1)');
  for (const l of looks) for (const s of ['salmonhat', 'kelp', 'rub', 'wave', 'gift']) { const u = await run(`OrcaScenes.scene('${s}','${l}').toDataURL('image/webp',.84)`); fs.writeFileSync(path.join(R, 'design/gallery/scenes', `${l}-${s}.webp`), Buffer.from(u.split(',')[1], 'base64')); }
  console.log('painted', looks.join()); app.exit();
});

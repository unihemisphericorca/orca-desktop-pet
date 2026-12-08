// Redraws every icon file from the two drawings in assets/source.
// Run:  npx electron tools/make_icons.js
const fs = require('fs');
const path = require('path');
const { app, BrowserWindow } = require('electron');

const assets = path.join(__dirname, '..', 'assets');
const svg = (name) => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(assets, 'source', name)).toString('base64');

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false });
  await win.loadURL('data:text/html,<meta charset="utf-8">');
  // crop trims the empty margin that only macOS wants around an app icon
  const render = async (source, size, crop = 0) => {
    const url = await win.webContents.executeJavaScript(`new Promise((done, fail) => {
      const img = new Image();
      img.onload = () => {
        const c = document.createElement('canvas');
        c.width = c.height = ${size};
        const side = img.width - 2 * ${crop};
        const g = c.getContext('2d');
        g.imageSmoothingQuality = 'high';
        g.drawImage(img, ${crop}, ${crop}, side, side, 0, 0, ${size}, ${size});
        done(c.toDataURL('image/png'));
      };
      img.onerror = () => fail(new Error('could not read drawing'));
      img.src = ${JSON.stringify(source)};
    })`);
    return Buffer.from(url.split(',')[1], 'base64');
  };
  const save = (name, data) => fs.writeFileSync(path.join(assets, name), data);

  const icon = svg('icon.svg');
  save('icon-mac.png', await render(icon, 1024));
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const images = [];
  for (const size of sizes) {
    images.push(await render(icon, size, 100));
    save(`orca-${size}.png`, images[images.length - 1]);
  }
  save('icon.png', images[images.length - 1]);
  save('tray.png', await render(icon, 32, 100));

  // a Windows .ico is a small table of contents followed by the PNGs
  const head = Buffer.alloc(6 + 16 * sizes.length);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(sizes.length, 4);
  let offset = head.length;
  sizes.forEach((size, i) => {
    const at = 6 + 16 * i;
    head.writeUInt8(size % 256, at);
    head.writeUInt8(size % 256, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(images[i].length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += images[i].length;
  });
  save('icon.ico', Buffer.concat([head, ...images]));

  const tray = svg('tray.svg');
  save('trayTemplate.png', await render(tray, 18));
  save('trayTemplate@2x.png', await render(tray, 36));
  console.log('icons written');
  app.quit();
});

# Orca Desktop Pet 🐋

> This orca was a desktop pet built for fun, because of my love for orcas.

A small 3D orca that swims across your desktop on a transparent, click-through overlay.
She rests in the corners while you work, rolls now and then, and carries a Spotify card
when you click her.

![The orca swimming on a desktop](docs/screenshot.png)

> **Status of 1.2.0 (macOS support and fixes): syntax-checked only, not yet run.**
> If something fails, the Windows build in [Releases](../../releases) is still 1.1.2.
> Details: [development log](docs/DEVLOG.md).

## Controls

| Action | What happens |
| --- | --- |
| Click | She stays put and the music card appears |
| Click again, or right click | The card closes and she swims off |
| Double click | Barrel roll |
| Click and drag | Move her; she rests where you drop her for a while |
| Menu bar / tray icon | Skin, hide (focus mode), settings folder, Spotify, quit |

## Start her on a Mac, step by step

1. **Install Node.js 20 or newer** from <https://nodejs.org> (LTS). Check it in Terminal:
   ```bash
   node -v
   ```
2. **Download the project:**
   ```bash
   git clone https://github.com/unihemisphericorca/orca-desktop-pet.git
   ```
3. **Go into the folder:**
   ```bash
   cd orca-desktop-pet
   ```
4. **Install the building blocks** (into this folder only; needs internet the first time):
   ```bash
   npm install
   ```
   `npm` may report vulnerabilities, mostly because Electron 33 is old. Upgrading is on the
   to-do list; do it before sharing builds with anyone.
5. **Wake her up:**
   ```bash
   npm start
   ```
   She has no Dock icon. Look for the small orca in the **menu bar**.
6. **Put her to sleep:** menu bar orca → **Quit Orca** (or press Ctrl+C in Terminal).

### Make it a normal app (no Terminal needed afterwards)

```bash
npm run dist:mac
```

On an Intel Mac the app is `dist/mac/Orca Pet.app` (`dist/mac-arm64/` on Apple silicon).
Drag it into **Applications** and open it. To start her at login: **System Settings →
General → Login Items → +**.

An app you build yourself normally opens straight away. If macOS blocks a copy that came
from somewhere else, use **System Settings → Privacy & Security → Open Anyway**.
No Accessibility permission is needed.

## Windows

Download `OrcaPet.exe` from [Releases](../../releases) and double-click it. SmartScreen may
warn because the app is unsigned: **More info → Run anyway**. Quit from the tray icon.

## If something goes wrong

| What you see | What to try |
| --- | --- |
| `command not found: npm` | Install Node.js, then open a new Terminal window |
| Nothing appears | Check the menu bar icon is not set to hide her; read `orca.log` |
| `npm start` fails | Run `npm install` again and read the first error line |

`orca.log` is in the project folder when run from source, and in
`~/Library/Application Support/Orca Pet/` for the built Mac app.

## Spotify (optional)

The glass card can show what you're playing and control it. This needs your own Spotify
Client ID — about three minutes of setup, and it's free.

**Spotify requires this because the app never sees your password.** You log in on
Spotify's own website; the app just receives permission to read your playback. No client
secret is used or stored, which is the correct (and only sensible) pattern for a desktop
app — anyone can unzip an `.exe`, so shipping a secret in it would leak it.

### Step 1 — Create a Spotify app

1. Go to <https://developer.spotify.com/dashboard> and log in with your normal Spotify account.
2. Accept the developer terms if prompted.
3. Click **Create app**.
4. Fill in:
   - **App name:** `Orca Pet` (anything you like)
   - **App description:** `Desktop pet that shows what I'm listening to`
   - **Redirect URI:** `http://127.0.0.1:8888/callback`
     ⚠️ **This exact string.** No trailing slash, `http` not `https`, port `8888`.
     If it doesn't match character for character, Spotify refuses to redirect back and
     you'll sit on an error page.
   - **Which API/SDKs:** tick **Web API**
5. Save.

### Step 2 — Copy your Client ID

1. Open your new app → **Settings**.
2. Copy the **Client ID** (32-ish characters).
3. Ignore **Client secret** — this app doesn't use it. Never put it anywhere.

### Step 3 — Tell the app your Client ID

Create a file named **`spotify.json`**. On Windows put it in the **same folder as
`OrcaPet.exe`**; for the built Mac app put it in `~/Library/Application Support/Orca Pet/`
(menu bar → **Open settings folder**); from source put it in the project folder (the one with `package.json`):

```json
{
  "clientId": "paste-your-client-id-here"
}
```

There's a template in the repo: `spotify.json.example`.

### Step 4 — Connect

1. **Quit** the app from the tray (the orca icon → Quit Orca) and start it again — it reads
   `spotify.json` at launch.
2. Right-click the tray icon → **Connect Spotify…**
3. Your browser opens Spotify's consent page. Click **Agree**.
4. The browser shows **"Orca is connected"** — close that tab.

The token is saved as `spotify-token.json` next to your config, so you only do this once.
To revoke, use tray → **Disconnect Spotify**, and remove the app at
<https://www.spotify.com/account/apps/>.

### What works on which account

- **Free account:** the card can show the current track and artwork.
- **Premium:** the play/pause, next and previous buttons work. Spotify restricts playback
  control to Premium — on a free account the card will say **"Premium required"** rather
  than pretending the click worked.
- **Nothing playing:** the card says "Nothing playing" and never invents a track.

### Troubleshooting

| Symptom | Cause |
| --- | --- |
| Card says "Add spotify.json, then connect" | The file is missing or the key is spelled wrong |
| Browser shows `INVALID_CLIENT: Invalid redirect URI` | The Redirect URI in the dashboard isn't exactly `http://127.0.0.1:8888/callback` |
| Nothing happens on "Connect Spotify…" | Another program is using port 8888 — change the port in both `src/main/spotify.js` and the dashboard |
| Card says "Reconnect needed" | The refresh token expired or was revoked — Disconnect, then Connect again |
| Nothing visible happens | A dialog now explains the failure, and `orca.log` next to the exe has the details |

## What is in the folder

```
src/main/       the desktop window, menu bar icon, Spotify (runs in Node)
src/renderer/   the orca herself: page, 3D drawing, swimming logic
assets/         the 3D model and icons (assets/source/ keeps the untouched original)
tools/          Blender and debugging helper scripts
docs/           how it works, development log, screenshot
```

Want to understand or change her? Read **[How it works](docs/HOW-IT-WORKS.md)**.

## Credits

The orca model is **"Orca Killer Whale" by Lippanen** on Sketchfab, licensed
**CC BY 4.0** — attribution is required and is shown in the app's tray menu.

- Author: <https://sketchfab.com/jaakko.itapalo.edu>
- Source: <https://sketchfab.com/3d-models/orca-killer-whale-7c01c438ff03401d8e77127154c041c7>
- Licence: <https://creativecommons.org/licenses/by/4.0/>

The dorsal fin was gently rounded from the original mesh; the rest of the geometry is
untouched.

## Known limits

- One monitor only (the primary one).
- The mouth does not move: the model has no jaw bone.
- She floats above full-screen apps, so hide her before presenting or screen sharing.
- Unsigned build, so macOS or Windows may warn on first launch.

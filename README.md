# Orca Desktop Pet 🫍

> This orca was a desktop pet built for fun, because of my love for orcas.

A small 3D orca that swims across your desktop on a transparent, click-through overlay.
She rests in the corners while you work, rolls now and then, and carries a Spotify card
when you click her.

![The realistic orca model](docs/screenshot.png)

> **Tested (1.7.0, Electron 45) on one Intel MacBook Pro, macOS 26, two monitors side by side:** the
> menu actions, reminders, focus timer and screen crossing run without errors, and the built Mac app starts.
> Not tested: a real full-length focus session, open at login, Windows, other Macs, and long running.

## Talking to her

Press **Control + Option + T** (or the menu, **Type to her**) and type. She answers through her echo field, with her mood. She talks to her own small Hermes running in Docker on your Mac, which can only chat: no files, no commands, no tools. The first time, use the menu, **Settings**, **Mind and memory**, **Connect her mind**, and pick the `.env.orca` file from your Hermes folder; macOS keeps the key encrypted. Nothing you say is saved by the pet.

## Music by asking

With Spotify connected, say or type **"play some music"**, **"pause the music"**, **"skip this song"**, **"previous song"**, **"volume up"** or **"turn it down"**. If Spotify is closed, "play" opens it. Picking a particular song or artist is not supported yet. These are handled by the app itself and never sent to her brain. Controlling playback needs Spotify Premium. In a spoken conversation, headphones help: music from the speakers can be mistaken for you talking.

## Asking in your own words

When what you say is not one of the fixed phrases, her brain works out what you meant and the app does it: music and volume, **"play my chill playlist"** or **"change the playlist"**, **"swim to the middle of my laptop"**, **"go to sleep"**, **"dance"**, **"come here"**, **"have a look and give me ideas"** (you still see the preview first). While you talk to her she wakes and turns to you. For playlists, use **Reconnect Spotify…** once so she may read your playlist names. The names stay on your computer. Her brain can still miss a request now and then; say it again more simply.

## What she remembers

She remembers only what you approve. Say **"remember that my cat is called Miso"** and she asks first. She may also offer to remember something lasting you told her (a name, a goal); you can say no, and after three refusals she stops offering.

- Kept in one file on your Mac, in her own folder (`memory/memories.json`). Up to 40 short facts.
- Passwords, keys and card numbers are refused.
- Menu, **Settings**, **Mind and memory**, **Her memories…**: read everything she knows, forget one, or forget everything.
- It is given to her as plain facts before each chat. It is never sent anywhere except her own local Hermes.

## Her voice

She can speak her replies and listen to you. Everything runs on your Mac; nothing you say leaves it except the words that go to her own Hermes (see above).

1. In the pet's folder, run `npm run voice:install`. It lists the three files (about 140 MB: speaking, listening, and knowing when you stop talking), asks first, checks each against a fixed checksum, and installs them into the app's data folder. Restart the pet.
2. Menu, **Settings**, **Voice**, **Speak her replies**, turns her voice on or off.
3. Say **"Orca"** and what you want: "Orca, can you read this?", "Orca, stop". Every request starts with her name, also to interrupt her. Her microphone stays on for that, on this Mac only (menu, **Listen for "Orca"**, turns it off); nothing is saved. Or press **Control + Option + V** to talk without saying her name: she listens, answers aloud, then listens again. macOS asks once for microphone access. Her aura and waves show while she listens (macOS also shows its orange microphone dot).
4. To end: press the keys again, say **"bye"** or **"stop listening"**, or stay quiet. She also stops after 10 minutes or if you hide her. To cut her off mid-sentence, press the keys.

The sound is never saved. Speaking and listening each use a background worker, so she never freezes while thinking.

### If she does not hear her name

Menu, **Teach her how you say Orca**: say "Orca" five times in your normal voice, with a moment between each. She learns the sound of it, so the accent does not matter. She keeps only numbers about that one word, on this Mac, in `name-sound.json`; delete that file and she forgets.

### Reading what is on your screens

She looks over every window you can see, on all your screens, and reads the one your words are about: "Orca, what songs do I have in my playlist?" reads the playlist open in Spotify, scrolling along, even when you are typing somewhere else. "Can you read this?" still means the window in front. "What's on my screen?" names what she sees. Spotify gives apps no text, so she looks at its window to read it, on this Mac only, and keeps nothing.

### Tables

She reads a table the way you would explain it to someone who cannot see it: first how many rows and what the columns are called, then row by row, every value with the name of its column. "Durian. Price: 2 thousand 10 dollars. In stock: no." Ticks, crosses, minus signs, money and empty cells are said, not skipped. Merged cells and headings of two lines count where they belong. It works on web pages, Obsidian notes, PDFs, Word files and tables in a picture. Say **"Orca, read the table"**, **"read the second table"**, or **"skip the table"** while she reads.

In a PDF or a picture there are only words at places, so she works out the columns from how they line up. If she cannot be sure of the headings she reads the values without them, and in a picture an empty cell is "nothing seen".

## Letting her look at your screen

Only when you ask. Press **Control + Option + L** to show her the window you were just using, or use the menu (**Settings**, **Mind and memory**).

1. macOS asks once for Screen Recording. Allow it.
2. A window shows the picture and the words she read. Anything that looks like a password, key or card number is replaced with `[hidden]`. Edit or delete anything, and change your question.
3. Press **Send to her**. Only that text is sent, never the picture, and nothing is kept.

She refuses password managers, private windows, and sign-in or payment pages.

**Keeping permissions between rebuilds:** an unsigned app looks like a new app to macOS after every build, so it asks again. Run `bash tools/make-signing-cert.sh` once (makes a certificate only your Mac trusts), then build with `CSC_NAME="Orca Pet Local" npm run app:mac:signed`.

## Skins

Right-click the orca (or use the menu bar icon) → **Settings** → **Looks and tricks** → **Skin**. Your choice is remembered.

| Skin | Look |
| --- | --- |
| Realistic | Photo-style orca with softly glowing cyan seams |
| Skeleton | Cyber skeleton |
| Hologram | Translucent cyan and violet with scanlines |
| ASCII code | Drawn out of live terminal characters |
| Glass | See-through blown glass with bright edges, glints and frosted markings |

Her mouth stays shut while she swims. Click her and she faces you, opens her mouth and tilts
her head from side to side; click again and she closes it and swims off.

She also swims into the distance and back, and tips her nose up or down as she climbs or dives.

## Orca actions

Right-click her → **Actions**, grouped into Swim, Show off, Legendary, Just for fun and Rest. Just for fun also has **Echo message (preview)**, which shows how her words will look: rings of light like sound underwater, with the words floating inside. Nothing speaks through it yet.

| Action | What real orcas are doing |
| --- | --- |
| Breathe | Surfacing to take air |
| Spyhop and stare | Dives out of sight, then spyhops up from the bottom edge, huge and side-on, stares at you, slides back down tail first and swims in again from the side (on her own she only does a small spyhop) |
| Breach | Leaping clear, body bowed and belly up at the top, then falling back |
| Porpoise | Travelling fast in low leaps |
| Tail slap | Slapping with the flukes |
| Roll over, belly-up | Rolling at the surface and in play |
| Echolocate | Clicking and listening for echoes |
| Chase a fish | Hunting |
| Nap | Resting one half of the brain at a time |

### Legendary moves

Rare, strange, and all seen in the wild. She does one by herself about once in thirty tricks, and tells you about it the first time.

| Move | Seen where |
| --- | --- |
| Wears a salmon as a hat | Puget Sound, 1987 and 2024 |
| Dresses in kelp | Salish Sea, described in 2025 |
| Pebble massage | Johnstone Strait, Canada |
| Washes a seal off the ice | Antarctic Peninsula, 2009 |
| Brings you a gift | Several oceans, Norway included, 2004 to 2024 |

**Is it all real?** The hunts and legends are. [What Orca does, and what real orcas do](docs/REAL-ORCAS.md) lists every source and says plainly what is only play.

### Her hunts and her logbook

While you work, herring, mackerel, salmon, lumpfish and now and then a seal come by, by season as in Norway. She hunts them the way
Norwegian orcas do, and the catch hangs from her mouth before she swallows it. **Her logbook…** in the menu is a book you can leaf
through: pull a page by its edge, click it, or use the arrow keys. Treasures and milestones are enamel pins to collect;
the ones you have not earned yet wait as outlines. It holds dates, minutes and counts, and stays on your Mac.

**Two monitors:** she swims across, showing on both screens at once. Drag her to the shared edge, or choose **Actions → Swim to the other screen**.
She also visits on her own now and then.

Also: explore, sprint, glide, circle, dive, ascend and roll twice. Just for fun, and not real orca behaviour: figure-eight, corkscrew, backflip,
frontflip, dance, greet, happy, shy, yawn, proud, sulk, float, stretch and wake up.
The actions are silent.

## Moods

On by default (menu → Settings → Looks and tricks → **Moods**).

| When | She |
| --- | --- |
| 10 pm to 6 am | Naps and floats more, rests longer |
| Spotify is playing (if connected) | Dances and spins more often |
| You return after 5 minutes away | Nods hello |

## Follow my pointer

Menu → Settings → Looks and tricks → Swim → **Follow my pointer**. She reacts like a desktop pet:

| You | She |
|---|---|
| Move the pointer | Tilts her head ("oh?"), then swims after it in smooth curves; a long way off, she arches up and over like a breaching orca, on her back at the top |
| Move it in a circle | Swims the circle with you, belly up along the top |
| Lead her up and back | Loops over with her body following the path, so she is belly up at the top, then rolls upright once level |
| Stop | Coasts to a halt a little short, turns to face it and watches |
| Stay still for 14 seconds | Dozes off |
| Move again | Yawns, then follows |

**Click her** to stop. She also stops after 3 minutes, or when the pointer has rested for 90 seconds.
She stays on the screen she is on.

## Focus timer

Menu → Settings → **Timer and reminders** → 15, 25 or 50 minutes. She goes to a corner and naps, and the minutes left
show beside her menu bar icon. When time is up she celebrates, then reminds you to take a break.

## Reminders

Every 45 minutes (change or turn off under menu → Settings → **Timer and reminders**) she stops, looks at you, slowly
tilts her head and thinks about water, posture and a break. **Click her** and she swims on.
No reminders during a focus session, and being away for 5 minutes restarts the countdown.

## Hide her quickly

Press **Control + Option + O** to hide or show her, before a meeting or screen share.

## Controls

| Action | What happens |
| --- | --- |
| Click | She faces you, opens her mouth and tilts her head; the music card appears if a song is playing |
| Click again | She swims off |
| Right click | Menu: stop talking, read, type, listen, hide, settings, quit |
| Double click | Barrel roll |
| Click and drag | Move her; she rests where you drop her for a while |
| Menu bar / tray icon | The same menu |

## Make a normal Mac app

In the project folder (after `npm install`):

```bash
npm run app:mac
```

Drag `dist/mac/Orca Pet.app` into Applications and open it. In her menu, under Settings, tick **Open at login** if you
want her to start with your Mac. The app is not signed, so it is for your own computer. It keeps its
own settings: use **Open settings folder** to find where `spotify.json` goes. Build again after updating.
The first build may download a small icon tool from electron-builder.

## Start her on a Mac, step by step

1. **Install Node.js 22.12 or newer** from <https://nodejs.org> (LTS). Check it in Terminal:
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
Spotify's own website; the app just receives permission to see and control what is
playing, and to read your playlist names so she can switch to one. No client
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
(menu bar → Settings → **Open settings folder**); from source put it in the project folder (the one with `package.json`):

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
assets/         the two 3D models and icons
tools/          model shrinking, Blender preview and debugging scripts
docs/           how it works, sources about real orcas, development log, screenshot
design/         the gallery of looks for her logbook and prey
```

Want to understand or change her? Read **[How it works](docs/HOW-IT-WORKS.md)**.

## Credit and licence

Created by **Rachel** ([unihemisphericorca](https://github.com/unihemisphericorca)).
**If you use this project or build on its idea, please credit the author:**

> Based on Orca Desktop Pet by Rachel (https://github.com/unihemisphericorca/orca-desktop-pet)

Reusing the code or creative work requires that credit: see [LICENSE](LICENSE).
Tools used, with thanks: [NOTICE.md](NOTICE.md) (Hi3D, Claude, Three.js, Electron and more).

## Known limits

- One monitor only (the primary one).
- The jaw is moved by code, not bones, so the mouth corners may look soft.
- She hides when an app fills the screen, but not when you share your screen: hide her yourself then.
- Unsigned build, so macOS or Windows may warn on first launch.

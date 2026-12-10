# Development log

## 2026-12-10, version 1.22.0

- She understands requests in any wording: when a phrase is not one the app knows, her brain answers with an action tag and the app carries it out. Never from screen text
- Her body follows her mind: she wakes and turns to you when you speak, swims where you ask (including your laptop screen), sleeps, dances and does tricks
- Playlists by name ("play my chill playlist") or "change the playlist". Needs one Spotify reconnect. Playlist names are matched in the app and never sent to her brain
- "Have a look and give me ideas" opens the screen preview; you still choose what is sent
- Her instructions live outside this repo (Hermes `SOUL.md`, "Doing things")
- Tested: live brain with sample sentences, movement in a hidden window, playlist matching with a stand-in. Not yet: live Spotify playlists, two screens, a real voice

## 2026-12-10, version 1.21.0

- Music by asking understands more ways of saying it ("could you help me skip the song?"), adds volume up and down (Spotify, or the Mac if Spotify cannot), and opens Spotify if it is closed when you ask to play
- Choosing a particular song or artist is not supported yet

## 2026-12-10, version 1.20.2

- Quicker replies out loud: her voice loads while you talk or while she thinks, she waits 0.55 s of silence instead of 0.8 s, and a long first sentence starts at its first comma
- She talks a bit faster (1.18 instead of 1.05)
- Fix: her voice silently skipped words it did not know ("that's", "what's", numbers, curly apostrophes). They are now rewritten for speaking only
- Words now appear as she says them, piece by piece
- No more microphone, ear or "Listening…" signs: while she listens there are only her aura and waves
- Ask her, by voice or typing, to skip, go back, pause or play ("skip this song"). Uses your existing Spotify connection

## 2026-12-10, version 1.20.1

- Fix: the signed Mac app could not ask for the microphone (hardened runtime without the audio entitlement), so listening never worked there. Added `tools/entitlements.mac.plist`

## 2026-12-10, version 1.20.0

- Hands-free conversation: Control + Option + V starts it. She listens, answers aloud, then listens again by herself. The microphone is closed while she speaks
- It ends when you press the keys again, say goodbye ("bye", "stop listening", "that's all"), say nothing twice in a row, hide her, or after 10 minutes
- During a conversation she does not offer memories, so no box interrupts you ("remember that …" still asks)
- Tested with a stand-in microphone and brain; not yet with a real voice at the mic

## 2026-12-10, version 1.19.0

- Her memory, started small and yours. Say "remember that …" and she asks you first; she may also offer one at the end of a reply (at most once every 3 minutes, and she stops offering after 3 refusals). Every memory needs your yes
- Stored in one file in her own data folder (`memory/memories.json`, owner-only), up to 40 short facts. Passwords, keys and card numbers are refused. Offers are never taken from screen text she was shown
- Menu, **Her memories…**: see everything, forget one, or forget everything
- She is told the facts as a note before each chat, marked as facts and not orders. Her Hermes personality file was updated to match (the old one is kept as `SOUL.md.bak-before-memory`)

## 2026-12-10, version 1.18.0

- Looking at your screen, only when you ask: Control + Option + L (this window) or the menu (this window, or the whole screen)
- One picture is taken, the words are read on your Mac with macOS's own text reader (nothing installed), the picture is deleted, and a window shows exactly what she would receive. You can edit it. Only the words you approve are sent; the picture never is
- Skipped: password managers, private/incognito windows, sign-in and payment pages. Whole-screen looks are refused if a password manager or private window is open. Passwords, keys, card numbers and similar are replaced with [hidden]
- Fix found in testing: the text reader crashed on every real screen (wrong call arguments)
- Signed builds: `tools/make-signing-cert.sh` makes a local certificate, then `npm run app:mac:signed`. macOS then keeps the screen and microphone permissions across rebuilds

## 2026-12-09, version 1.17.0

- Her voice: she speaks her replies aloud (KittenTTS, voice 1) and her mouth moves with the sound. Menu: Speak her replies
- Listening: Control + Option + V, then speak. A sign shows while the microphone is on; it stops when you finish a sentence (or after 12 seconds of silence). What she heard is shown, then she answers. Nothing is recorded
- Everything runs on your Mac. The voice files (about 140 MB) are installed on request with `npm run voice:install`, which asks first and checks each download against a fixed checksum
- Talking over her stops her

## 2026-12-09, version 1.16.0

- Talk to her: Control + Option + T (or the menu, Talk to her) opens a small line next to her. Type, press Enter, and her answer comes back through the echo field, with her mood
- She is connected to her own chat-only Hermes on this Mac (127.0.0.1 only). Menu, Connect her mind: pick the .env.orca file once. The key is kept encrypted by macOS and never stored as plain text
- What you type and what she says is not written to the log, and not saved. She follows the conversation only while the app is open
- While she thinks, a few quiet rings appear. If she can't be reached she says so in her own words

## 2026-12-09, version 1.15.1

- Beat bars on the music card: a row of lit bars that bounce while a song plays and settle when paused. They are decoration, not the real audio (Spotify does not share it). The fish on the progress line stays
- The echo field is calmer: at most three rings of two lines, so five or six lines at once

## 2026-12-09, version 1.15.0

- Reminders (water, posture, break) now appear in the echo field: a glowing symbol and the words hanging in rings of light, until you click her
- The music card has no panel any more: words in the water, rings behind it that go livelier while a song plays, a fish swimming along the progress line, and the note in a liquid-glass disc
- Echolocation is three soft rippling ribbons; the fish she chases is a glowing pearl fish with a swaying tail and bubbles
- Removed the old white thought pill and the glass card styling

## 2026-12-09, version 1.14.1

- Echo field rings are softer: wavering, tapered ribbons with a soft bloom that spread slowly and irregularly, instead of crisp even arcs. The caption style is unchanged

## 2026-12-09, version 1.14.0

- The echo field: how her words will look. Thin rings of light spread from her head like sound underwater, with the words hanging inside them. No bubble, border or tail
- Look only: nothing speaks through it yet. Right-click her, Expressions, Echo message (preview) to see it
- Added sherpa-onnx-node for the coming voice (not used yet)

## 2026-12-09, version 1.13.0

- Glass skin

## 2026-12-09, version 1.12.2

- The whale emoji in the Spotify messages is now the orca emoji

## 2026-12-09, version 1.12.1

- After the stare she reverses down tail first, then swims back in from the side

## 2026-12-09, version 1.12.0

- Menu Spyhop is now a stare: she dives away, rises huge from the bottom edge showing only her
  front, and watches you. The small spyhop she does by herself is unchanged

## 2026-12-09, version 1.11.1

- Breach: body bowed and belly up at the top of the leap

## 2026-12-09, version 1.11.0

- Follow my pointer now reacts like a desktop pet: notices, chases, waits, dozes, wakes
- Her body follows the path she is guided on: long swims arch up and over, and turning back
  takes her over the top, belly up, until she rolls upright. The timed roll of 1.10.0 is gone
- Swims with momentum: strong beats, then a glide, and coasts to a stop
- The long arch is shaped like a breach: body bowed, belly up at the top
- Her back curves with the turn (`uArch` in the shader)
- Following now ends after 3 minutes, or 90 seconds of a resting pointer (was 1 minute)

## 2026-12-09, version 1.10.0

- Follow my pointer: she swims belly up for stretches while moving, and rights herself to stop

## 2026-12-09, version 1.9.2

- Icon redrawn as a flat leaping orca, glowing blue on navy; the menu bar uses the same shape

## 2026-12-09, version 1.9.1

- New, cuter app and menu bar icons, drawn in `assets/source`
  (`npx electron tools/make_icons.js` redraws every size)
- `npm audit fix`: cleared the critical `cross-spawn` warning. `tar` (high, build tool only)
  stays: its fix is only in tar 8, which electron-builder does not accept yet

## 2026-12-09, version 1.9.0

- Head reshaped toward a real orca: blunt rounded snout, slimmer tapered chin, smoother
  forehead and eye patches (realistic, hologram and ASCII skins)
- Tail stroke raised to about 0.2 body lengths top to bottom (it was 0.05 to 0.12); the head
  now answers with a small movement; flippers make small slow adjustments
- Head smoothing runs once when the model loads (about a quarter of a second in Node)
- Not rigged: she has no joints or bones, so this is an approximation of orca anatomy.
  The skeleton skin still draws bones inside the dorsal fin and flukes, which real orcas lack

## 2026-12-09, version 1.8.0

- Follow my pointer: started from the menu, stops on a click or after a minute

## 2026-12-09, version 1.7.0

- Electron 33.4.11 to 45.6.1. 36 s samples: 18% of one core and 418 MB from source, 25% and
  388 MB as the built app (1.6.0 was about 20% and 340 MB)
- Electron now fetches its engine in a separate step (`npm run engine`)
- Focus timer: she naps while you work and celebrates at the end
- Reminders: she stares, tilts her head slowly and thinks of water, posture and break until clicked

## 2026-12-09, version 1.6.0

- 20 more movement actions; menu grouped into Swim, Tricks, Expressions, Rest
- Tail slap moves only the tail (own bend in the shader)
- Moods (night, music, welcome back) and a hide shortcut, Control + Option + O
- Mac app build with "Open at login"
- Removed the particle and wireframe skins, unused routines and test code, and the log noise

## 2026-12-09, version 1.5.2

- Jaw looks more natural: closes under the upper lip, opens a little less wide

## 2026-12-09, version 1.5.0 (1.4.0 and its follow-ups)

- Actions menu with orca behaviours (`actions.js`)
- She does the quieter ones on her own while resting
- Mouth now closes fully; opens with a head tilt when clicked
- Crosses between monitors without being cut off: a temporary second window draws the part
  that has crossed, then the main window moves over
- Water effects tried, then removed (along with the bubble ring action): not liked.
  Only echolocation arcs, sleep z's and the fish are drawn
- Only the head tilts now (done in the shader); longer camera lens so she looks alike on both screens

## 2026-12-09, version 1.3.1 (first real run feedback)

- First run on the Intel MacBook Pro: she appears; the menu bar icon was not found
- Measured on 1.3.0: about 22-67% of one CPU core and 850 MB memory (snapshots)
- Textures 8192px to 2048px; Eco / Balanced / Smooth setting; lower default resolution
- Right-click menu; Mac template icon; music card only when a song is playing
- Depth: swims far and near, noses up and down when climbing; skin colours tuned
- New ASCII code skin
- Particle dots were drawn twice as big after the resolution change; fixed
- Measured 1.3.1 (Balanced, realistic skin, 36 s): about 20% of one core, 340 MB.
  The 1.3.0 copy running alongside: 28%, 867 MB. GPU load not measured separately.

## 2026-12-09, version 1.3.0

**Done**
- Two new models (realistic orca, skeleton); old Sketchfab model removed
- Five skins with a menu, remembered between starts; jaw opens when clicked
- Models shrunk from ~2 million triangles each with `tools/shrink_glb.py`
- Card now sits above the head, not the tail
- Licence requiring credit, and a thanks list

**Tested:** shaders compile and link in a browser; shrunk models and closed jaws checked in
test renders. **Not tested:** the app itself has not been run.

**Pending:** first real run, performance measurements, Electron upgrade, appearance sliders,
multiple monitors, full-screen detection.

## 2026-12-09, version 1.2.0

**Done (syntax-checked only, not yet run)**
- macOS support: menu bar app, Mac icon, settings folder, first-click handling
- Fixes: pearl skin toggle, contact shadow, Spotify buttons closing the card, drag release,
  drawn position vs. logical position
- Behaviour: real corner resting, stays where dropped, hide (focus mode), lower frame rate
- Project reorganised; generated `bundle.js` no longer committed

**Decisions**
- Keep Electron and Three.js.
- New look: realistic orca with subtle cyberpunk lines; hologram effects done in code.
- Keep the current model until the new one is approved.

**Pending**
- First real run on the Intel MacBook Pro, then CPU, GPU and memory measurements
- Upgrade Electron (33 is old)
- New realistic model and skeleton skin
- Appearance presets, settings panel, multiple monitors, full-screen detection
- Jaw rig for mouth and teeth

**Security notes**
- The Spotify token is stored as plain text; move to Electron `safeStorage`.
- Screenshots of the desktop must not be committed (`shot-*.png` is ignored).
- A future Hermes link should only send display states, never run commands.

**Performance measurements**
- None yet.

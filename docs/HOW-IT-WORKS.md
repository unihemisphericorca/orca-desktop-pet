# How it works (and how to change her)

## Two halves

An Electron app is two programs that pass messages:

- **Main process** (`src/main/main.js`): creates a see-through window the size of your
  screen, the menu bar icon, and talks to Spotify.
- **Renderer** (`src/renderer/app.js`): a web page that draws the orca with Three.js.
- **Preload** (`src/main/preload.js`): the only doorway between them, so the page cannot
  touch your files.

## Key ideas

| Idea | In plain words |
| --- | --- |
| Click-through | The window ignores your mouse unless the cursor is over her |
| State machine | She is always in one mode (swim, rest, face, drag, roll) with rules for switching |
| Steering | She has a heading and can only move nose-first, turning a little at a time |
| Vertex shader | A wave bends the model's tail on the graphics card, so no animation file is needed |
| Spring | Values ease toward a target instead of jumping |
| Raycast | A line from the camera through a pixel, used to place her and to detect clicks |

## Swimming like an orca

Orcas swim by beating their flukes up and down. Studies of toothed whales measure the movement
from top to bottom as about 0.17 to 0.25 of body length at the fluke tip and 0.02 to 0.06 at the
snout, with the beat getting faster (not much bigger) as speed rises
([Fish, 1998](https://rcremote.wcupa.edu/sciences-mathematics/biology/fFish/documents/1998JEBCompOdontocete.pdf),
[Fish and others, 2003](https://health-sciences.wcupa.edu/sciences-mathematics/biology/fFish/documents/2003MMS-Stabilization.pdf)).
The wave in `shaders.js` follows those numbers. Some menu actions (dance, shy, sulk) are
playful inventions rather than orca behaviour.

## Things you can tweak

All in `src/renderer/app.js`. Save, then run `npm start` again.

| Change | Look for |
| --- | --- |
| Swimming speed | `CRUISE` |
| How fast she turns | `TURN_RATE` |
| Size | `targetPx` (appears twice) |
| Rest duration | `rand(20, 60)` in `goRest` |
| Skin colours | `src/renderer/shaders.js` |
| Jaw hinge and angle | `MODELS` in `skins.js` |
| Frame rate | `FPS` |
| Orca behaviours | `src/renderer/actions.js` |
| What she does on her own, by mood | `OWN_ACTIONS`, `NIGHT_ACTIONS`, `MUSIC_ACTIONS` |
| Hide shortcut | `HIDE_KEYS` in `src/main/main.js` |
| Sonar arcs, sleep z's, fish | `src/renderer/fx.js` |

## What changed in 1.2.0, and why

| Change | Why |
| --- | --- |
| Mac settings saved in Application Support | An app should not write inside itself |
| Panel window that accepts the first click | Clicking her should not steal focus from your work |
| Pixel position converted with a raycast | The old fixed numbers drew her away from where the logic thought she was |
| Pointer held during a drag | A fast drag could leave her stuck |
| Pearl toggle, shadow, card buttons | Each had a small code error |
| 30 fps at rest, none while hidden | Less battery and fan use (see DEVLOG for measurements) |
| `src/main` and `src/renderer` folders | Each half in its own place |

## How the new models got in (1.3.0)

1. **Pictures first.** Hi3D made four views of each design, checked before paying for 3D.
2. **3D.** Hi3D turned the views into models of about 2 million triangles each.
3. **Shrinking.** `tools/shrink_glb.py` merges nearby points, leaving about 96,000 and
   134,000 triangles: `python3 tools/shrink_glb.py in.glb out.glb 240`
4. **Jaw.** The models were made mouth-open. The shader picks the points below a line from
   the hinge and rotates them up to close the mouth. No bones needed.
5. **Skins.** All skins share `deform()` in `shaders.js`, so they swim identically.

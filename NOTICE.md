# Credits and thanks

**Orca Desktop Pet** was imagined, designed and directed by
**Rachel** ([unihemisphericorca](https://github.com/unihemisphericorca)), out of a love for orcas.

Using the project or its idea? Please credit:

> Based on Orca Desktop Pet by Rachel (https://github.com/unihemisphericorca/orca-desktop-pet)

## What was used, with thanks

| What | Used for |
| --- | --- |
| [Hi3D](https://www.hi3d.ai) | Reference images and both 3D models (realistic orca and skeleton). Created with Hitem3D |
| Nano-Banana image models (Google), through Hi3D | Concept and reference views |
| [Claude](https://claude.com) by Anthropic | Coding help, model shrinking tool, shaders and documentation |
| [Three.js](https://threejs.org) (MIT) | 3D rendering |
| [Electron](https://www.electronjs.org) (MIT) | The desktop window and menu bar app |
| [esbuild](https://esbuild.github.io) and [electron-builder](https://www.electron.build) (MIT) | Building the app |
| [meshoptimizer](https://github.com/zeux/meshoptimizer) format by Arseny Kapoulkine (MIT) | `tools/shrink_glb.py` re-implements its decoder |
| [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx) (Apache-2.0) | Runs her voice on your Mac, offline |
| [KittenTTS](https://github.com/KittenML/KittenTTS) nano model (Apache-2.0), packaged by k2-fsa | Her speaking voice |
| [NeMo Parakeet TDT 110M](https://huggingface.co/nvidia/parakeet-tdt_ctc-110m) by NVIDIA (CC-BY-4.0), packaged by k2-fsa | Her listening (speech to text) |
| [Silero VAD](https://github.com/snakers4/silero-vad) (MIT) | Knows when you stop talking |
| [Kokoro-82M](https://huggingface.co/hexgrad/Kokoro-82M) v1.0 model (Apache-2.0), packaged by k2-fsa | Her clearer speaking voice (downloaded, not shipped) |
| [Parakeet TDT 0.6B v2](https://huggingface.co/nvidia/parakeet-tdt-0.6b-v2) by NVIDIA (CC-BY-4.0), packaged by k2-fsa | More accurate listening (downloaded, not shipped) |
| English word list from [Kokoro](https://github.com/hexgrad/kokoro) / misaki (Apache-2.0) | `assets/voice/lexicon-us-en.txt.gz`, how her voice pronounces words |
| [Special Elite](https://fonts.google.com/specimen/Special+Elite) by Brian J. Bonislawsky, Astigmatic (Apache-2.0) | The typewriter lettering in her logbook |
| [Hermes Agent](https://github.com/NousResearch/hermes-agent) by Nous Research | The chat-only brain she talks through (separate, runs in Docker on your Mac) |
| [Spotify Web API](https://developer.spotify.com) | Optional music card (not endorsed by Spotify) |

Thank you to everyone who builds and shares these.

## Earlier versions

Versions up to 1.2.0 used **"Orca Killer Whale" by Lippanen**
([source](https://sketchfab.com/3d-models/orca-killer-whale-7c01c438ff03401d8e77127154c041c7),
[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), with the dorsal fin gently rounded.
It is no longer part of the project, but remains in the Git history and old releases, where
this credit still applies. Thank you, Lippanen, for giving the first version its orca.

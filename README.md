# ASHFALL

A playable browser volcano-boarding game, adapted from the supplied **“The volcano game: the prompts and how it was built”** brief by [wood](https://x.com/woodxbt). Ride a black volcanic slope, outrun the ash front, and jump onto the rescue ship.

Built with **Three.js**, **Jolt Physics / WebAssembly**, and **Vite**. All scenery, the rider, shaders, and environmental sound are generated locally. The production build makes no requests to third-party servers.

## Run

Requires Node.js 22.12+ or a compatible newer version.

```sh
npm install
npm run dev
```

Open **http://127.0.0.1:5189**. The development server also binds to the local network; use your computer’s LAN address on a phone connected to the same network.

```sh
npm run build
npm run preview
```

Deploy the generated `dist/` folder to a static host. Relative asset paths support subdirectory hosting. Serve the files over HTTP/HTTPS; opening `index.html` directly from disk does not load ES modules and WebAssembly correctly.

## The ride

- **3.6 km full descent** and **1.1 km rush** routes, with crater rim, bomb fields, lava channels, white forest, turquoise tube, abandoned village, and coastal launch.
- Gravity-driven speed, carving, braking, charged jumps, spins, flips, grabs, near misses, and village rail grinds.
- An independently advancing, ray-marched ash volume with internal lightning. Being engulfed gives you two seconds to escape.
- Heat boost refills near lava and on rails. Three seconds of sustained lava exposure burns the board.
- A final ship landing, rescue bonus, and an option to continue to another descent with the score carried forward.
- Five boards, four suit colours, and three lighting presets, unlocked through total distance and saved with route records in this browser.
- Keyboard, standard gamepad, and touch controls. Input sources remain independent when a controller disconnects.
- Filtered volcanic rumble, ash friction, breathing, and landing sounds. Sound starts only after interaction; toggle it in the top corner.

## Controls

| Action | Keyboard | Standard gamepad | Touch |
| --- | --- | --- | --- |
| Carve | A / D or ← / → | Left stick | ← / → |
| Tuck | W or ↑ | Right trigger | TUCK |
| Brake | S or ↓ | Left trigger | BRAKE |
| Jump | Hold Space, release | Hold A / cross, release | Hold ↗, release |
| Boost | Shift | B / circle | BOOST |
| Spin in air | A / D | Left stick horizontal | ← / → |
| Flip in air | W / S | Left stick vertical | TUCK / BRAKE |
| Grab | G | X / square | GRAB |
| Pause / resume | P or Escape | Start / menu | Ⅱ / Keep riding |
| Restart | R | Pause menu | Pause menu |

## Implementation

The rendered height grid is also the Jolt triangle collision mesh. An arcade board controller drives a dynamic sphere proxy against that surface at **60 fixed physics steps per second**. The renderer interpolates simulation poses. Physics and scenery shift together every kilometre to keep local coordinates small. Hidden terrain chunks are culled; dust and track buffers are reused.

The rider is a procedural articulated model. Boots are fixed to the board, limbs connect through computed joints, and the pose blends between tucking, carving, grabbing, and landing. Terrain, lava crust, ocean reflection, sky, and volumetric ash use custom shaders. Assets and dependencies are bundled into the static site.

This is a first playable interpretation of the brief. The cinematic production targets—full Jolt ragdolls, physical buoyant slabs, actual tube-wall collisions, roof riding, half-resolution depth-composited cloud shadows, a musical score, and a seamless cable-to-next-island sequence—are not implemented. Slabs and goats are animated scenery; another island currently reuses the route through the rescue screen. Performance on physical phones and the brief’s ten-minute/1080p benchmark have not been certified.

## Verification

```sh
npm test
npm run test:browser
```

The browser suite uses installed Google Chrome via Playwright. If Chrome is unavailable, install a Playwright Chromium build and remove `channel: 'chrome'` from `playwright.config.js`.

Tests cover terrain continuity, stage boundaries, lava classification, save validation, complete rescues on both routes, coordinate shifts, continuation scoring, charged jumps, pause and restart, gear locks, sound preferences, browser persistence, mobile portrait/landscape layouts, touch steering, gamepad disconnection, and absence of third-party asset requests. Screenshots are written to the ignored `artifacts/` directory.

## Source map

- `src/main.js` — simulation loop, chase, scoring, camera, and menus.
- `src/world.js` — scenery, terrain, shaders, hazards, and particle pools.
- `src/physics.js` — Jolt setup, terrain collision meshes, fixed-step board proxy.
- `src/rider.js` — articulated rider, board, contact shadow, and poses.
- `src/input.js` — independent keyboard, touch, and gamepad state.
- `src/audio.js` — environmental Web Audio sound, with no music assets.
- `src/core.js` — route math, lava fields, unlocks, formatting, and save validation.
- `src/style.css` — responsive game interface.

# ASHFALL

A playable browser volcano-boarding game, adapted from the supplied **“The volcano game: the prompts and how it was built”** brief by [wood](https://x.com/woodxbt). Ride a black volcanic slope, outrun the ash front, and jump onto the rescue ship.

Built with **Three.js**, **Jolt Physics / WebAssembly**, and **Vite**. Scenery, the rider, and shaders are procedural. The original instrumental soundtrack is generated with Sound and bundled locally. The production build makes no requests to third-party servers.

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
- Rock gardens with alternating gaps, targeted lava bombs, transverse lava fissures, floating basalt, forest obstacles, a physical half-pipe floor, village roofs, and the bus. Holding straight into the first rock garden ends the run.
- Gravity-driven speed, speed loss under hard carving, charged jumps, deliberate spins and flips, grabs, landing alignment, near misses, and village rail grinds. Tricks and near misses multiply the distance score.
- An independently advancing ash volume, ray-marched at half resolution and composited using scene depth, with internal lightning. The light turns brown as the front approaches. Being engulfed gives you two seconds to escape.
- Heat boost refills near lava and on rails. Contact with lava starts a three-second board burn. Jump the fissures or land on basalt slabs.
- Jolt-driven falls with separate board and connected rider parts. The floating slabs are dynamic bodies supported by restoring forces, so landing off-centre tips them.
- A final ship landing, a slide over the deck toward the catch cable, a camera turn, and a steam transition into the next island with distance and score carried forward. The rescue no longer opens an end-of-run dialog.
- Five boards, four suit colours, and three lighting presets, unlocked through total distance and saved with route records in this browser.
- Keyboard, standard gamepad, and touch controls. Input sources remain independent when a controller disconnects.
- Filtered volcanic rumble, ash friction, breathing, landing sounds, and a slow percussion score that grows near the ash. The last jump leaves breathing prominent. Sound starts only after interaction; toggle it in the menu. The music file loads only when sound is enabled.

## Controls

| Action | Keyboard | Standard gamepad | Touch |
| --- | --- | --- | --- |
| Carve | A / D or ← / → | Left stick | ← / → |
| Tuck | W or ↑ | Right trigger | TUCK |
| Brake | S or ↓ | Left trigger | BRAKE |
| Jump | Hold Space, release | Hold A / cross, release | Hold ↗, release |
| Boost | Shift | B / circle | BOOST |
| Spin in air | G + A / D | X / square + horizontal stick | GRAB + ← / → |
| Flip in air | W / S | Left stick vertical | GRAB + TUCK / BRAKE |
| Grab | G | X / square | GRAB |
| Look back | Q | Left bumper | LOOK |
| Pause / resume | P or Escape | Start / menu | Ⅱ / Keep riding |
| Restart | R | Pause menu | Pause menu |

## Implementation

The renderer and Jolt use the same sampled height data. Each 64-unit terrain section contains three 64 × 64 heightfields. Adjacent sections share positions and matching boundary normals. The game prepares terrain ahead of the rider and activates nearby collision bodies. Completed route sections remain in a bounded cache and are reused on the next island or restart. A route change also reuses its prepared sections.

The arcade board controller drives a rounded box at **60 fixed physics steps per second**. The renderer interpolates simulation poses. Physics and scenery shift together every kilometre to keep local coordinates small. Dust and track buffers are reused. Repeated props are instanced, and roofs are merged by material. Shader programs are prepared asynchronously for the same render-target configuration used during play. The live menu scene can render while the WebAssembly download is still pending. An adaptive pixel budget reduces rendering resolution if the device cannot keep up.

The rider is a procedural articulated model with cloth and worn-knee detail, a reflective visor, breathing mask, pack and rope, five animated fingers on each glove, and a scratched wood-and-steel board. Boots stay fixed to the board. Two-bone leg poses and damped hips blend between tucking, carving, grabbing, and landing. A crash transfers the visible parts into connected Jolt bodies. Constraints keep an explicit reference until they are removed, so restarting after a fall safely releases them.

Terrain, drifting lava crust, ocean reflection, sky, and volumetric ash use custom shaders. A low warm sun casts real object shadows against blue ambient light; nearby lava adds local warm light. The ash pass ray-marches a 3D noise volume into a half-resolution target and respects the scene depth before compositing. Terrain and island silhouettes use height-based surfaces rather than repeated cones.

The attachment contains the design brief, without the original game source, models, or reference frames. This implementation uses its own procedural assets. Anatomical joint limits, detailed full-body cave-ceiling collisions, a true volumetric sunlight shadow, heat-distortion refraction, fully simulated winch payout, and wordless vocal layers in the score remain incomplete. The tube bank has heightfield collision, while the overhead cave remains scenery. Floating slabs use spring-supported buoyancy rather than a fluid solver. The next island reuses the authored route; this is a continuous score journey rather than a new island generator. Physical phone latency and the brief’s 2 cm contact tolerance are not certified. Measured desktop results and their limitations are documented in [PERFORMANCE.md](PERFORMANCE.md).

## Verification

```sh
npm test
npm run test:browser
node scripts/benchmark.mjs http://127.0.0.1:5189 final
node scripts/restart-check.mjs
node scripts/soak.mjs 600
```

The browser suite uses installed Google Chrome via Playwright. If Chrome is unavailable, install a Playwright Chromium build and remove `channel: 'chrome'` from `playwright.config.js`.

Tests cover terrain continuity, stage boundaries, lava and slab classification, obstacle footprint and jump clearance, traversable rock-garden gaps, save validation, failure when holding straight, repeated ragdoll cleanup, skilled rescues on both routes, coordinate shifts, automatic island continuation, charged jumps, pause and restart, gear locks, lazy music loading, browser persistence, real emulated touch events in portrait/landscape, gamepad disconnection, and absence of third-party asset requests. The driving helper sends normal keyboard events; it does not teleport the rider or bypass collisions. Screenshots and machine-specific benchmark data are written to the ignored `artifacts/` directory.

## Source map

- `src/main.js` — simulation loop, chase, scoring, camera, and menus.
- `src/world.js` — streamed terrain sections, instanced scenery, hazards, and particle pools.
- `src/materials.js` — terrain, lava, sky, water, rock and island surfaces.
- `src/ash-pass.js` — half-resolution volumetric ash and depth compositing.
- `src/course.js` — authored obstacle layout and collision footprint tests.
- `src/physics.js` — Jolt heightfields, collider cache, floating slabs, board and ragdolls.
- `src/rider.js` — articulated rider, board, contact shadow, and poses.
- `src/input.js` — independent keyboard, touch, and gamepad state.
- `src/audio.js` — environmental Web Audio sound and adaptive score mix.
- `public/audio/` — the original locally bundled soundtrack and credits.
- `src/core.js` — route math, lava fields, unlocks, formatting, and save validation.
- `src/style.css` — responsive game interface.

# Performance and gameplay verification

Measured locally on 30 December 2026 using headless Google Chrome on macOS. These numbers describe this test machine, not every browser or phone.

## Earlier ten-minute run (before the Flow revision)

`node scripts/soak.mjs 600` drove the full route at 1920 × 1080 with sound enabled, using normal keyboard events for steering, charged jumps and heat boost. The run lasted **600.042 seconds**. Pixel ratio remained **1.0**, so adaptive resolution did not reduce the 1080p render size.

After the first 60 seconds:

| Measurement | Observed |
| --- | --- |
| P95 animation-frame interval, across roughly 15-second windows | 16.7–16.8 ms |
| Renderer geometries | 235 throughout |
| Renderer textures | 22 throughout |
| Chrome-reported JavaScript heap | 35.3–47.0 MiB, with garbage collection |
| Runtime JavaScript / WebAssembly errors | 0 |
| Largest measured terrain-section preparation | 11.4 ms |
| Largest measured collision-cache update | 2.5 ms |

The sampled rescue counter records ten rescue transitions across the journeys, with a maximum of five consecutive rescues. Two restart actions also exercised the fall cleanup. The initial harness recorded the same result twice before its next animation frame; the harness now waits for the restarted ride before resuming input.

The run had two startup long tasks, 59 ms and 128 ms. Those occurred while preparing the scene. The animation-frame measurements do not measure physical input-to-display latency or full GPU / process memory. The heap observations show bounded usage in this run, rather than proving the absence of every possible leak.

Raw observations are saved locally in the ignored `artifacts/soak-10min.json` and `artifacts/soak-summary.json` files. Final follow-up fixes preserve held controls through rescue, buffer short jump releases, correct camera following, allow the live scene to appear before physics is ready, and adjust the first Rush gap. The rendering passes, volume target size, cache bounds, and full-route geometry budget remain the same as the long run.

## Earlier difficulty and route checks (superseded by Flow)

- Holding tuck without steering fails at the first rock garden, around 311 m in the measured attempt. The earlier prototype could finish by holding tuck down the empty centre.
- A driving helper using steering, jumps and boost completed all seven stages on the full route and Rush, landed on the ship, and continued automatically to the next island.
- Four alternating keyboard / dialog restarts after ragdoll falls completed without runtime errors. The measured simulation-reset work was approximately 0.3–1.1 ms. This is CPU reset work, not a hardware latency measurement.
- Route changes cache their terrain and collision data. Repeated changes are checked against a one-second ceiling in the browser suite.

## Current Flow revision

The old first rock wall and instant failure on every collision have been removed. The default Flow ride has an open main line, optional pennant-marked kickers, automatic landing alignment, recoverable scrapes, accumulated lava heat that cools after escape, and an area checkpoint. Eruption remains a separate option with faster ash and fatal fast head-on impacts. Three per-island goals award Bronze/Silver/Gold; medals and separate style records are saved locally.

The earlier ten-minute observations above are retained as historical measurements, not claimed as a ten-minute certification of the revised terrain shader and game rules. The revised build passes 12 logic checks and all 12 browser scenarios: deliberate held tricks, a real rock scrape, a novice passing the former first wall, cooling after brief lava exposure, checkpoint continuation without duplicate distance, both seven-stage rescues, instant restart, save/audio, touch layouts, gamepad disconnection, cached routes and slow physics loading. The final checkpoint scenario was rerun successfully after deleting a temporary diagnostic HTML page caused Vite to reload the development tab during its first attempt. Production build validation also succeeds. A separate nine-second 1920 × 1080 static-build sample, with sound off and pixel ratio 1.0, measured a 16.8 ms P95 frame interval, 252 ms navigation-to-ready and no runtime errors. This is an unthrottled localhost sample, not another ten-minute soak or a cold-network guarantee. Its raw output is `artifacts/flow-final-metrics.json`.

## What changed

The original implementation built the full triangle collision route and hundreds of individual props before playing. This version prepares nearby heightfield sections, instantiates repeated props, prepares shader programs asynchronously, caches route data and reuses effect buffers. The score loads only after sound is enabled.

The old benchmark already reached a P95 of about 16.8 ms on this desktop. The objective was therefore to add the missing challenge and scenery while keeping frame pacing stable and preventing scene-preparation stalls from recurring at each transition. It would be misleading to describe the change as a large FPS increase on this machine.

A final static-build smoke test served the game from `/ashfall/`, including its WebAssembly and locally decoded soundtrack. The separate 1080p static benchmark measured 235 ms from navigation to ready, with a 16.7 ms P95 frame interval and no runtime errors. This was an unthrottled localhost run with browser / driver caches available, not a cold mobile-network guarantee. The earlier 371 ms observation used the development server, so the two startup numbers are not an isolated before/after comparison.

## Reproduce

```sh
npm run dev
npm test
npm run test:browser
node scripts/restart-check.mjs
node scripts/benchmark.mjs http://127.0.0.1:5189 final
node scripts/soak.mjs 600
```

The browser suite emulates touch in portrait and landscape. Physical phone GPU performance, device disconnect latency, and the brief’s exact contact tolerances remain unmeasured.

# Arrow Puzzle
Version 1.4 · AMOLED black only · dependency-free static PWA

## Changes in 1.4
- Arrow touch zones extend to the full square of each occupied grid cell. Adjacent zones do not overlap; empty or cleared cells and taps outside the board are ignored. Both taps and long presses use the larger zones.
- App icons are now root-level PNG files rather than an icons subfolder to simplify GitHub Pages upload.
- The offline worker caches core gameplay assets even when optional icons are missing; it verifies the cache and reports failure or a timeout instead of checking forever.
- Upload index.html, app.mjs, manifest.webmanifest, sw.js, icon-192.png and icon-512.png to the existing repository root (or upload all extracted files). Reload while online and check Settings for Arrow Puzzle v1.4. Keep the same URL and do not clear browser data.

## Changes in 1.3
- Renamed to Arrow Puzzle; app title and install manifest use the new name.
- Errors counter counts blocked arrow taps; saved per level and difficulty. New levels and restarting reset the count. Old saves start at zero because previous versions did not track errors.
- Zoom out, fit, and zoom in replace Undo in the bottom center; the board can use the freed space.
- Level cleared dialog displays the error count, with only the Next level button.
- Press and hold any arrow for 400 ms to preview a dashed directional guide to the edge of the board. Release to dismiss without removing the arrow or counting an error. Dragging or pinching cancels the preview.
- Update all files at the same URL, reopen online, and check Settings for Arrow Puzzle v1.3. Existing saves remain compatible.

## Changes in 1.2
- Dense level generator fills every cell of the rectangular board, avoiding large holes even in Expert.
- New puzzles retain varied orthogonal paths and a guaranteed solution order.
- Existing moves are preserved using the original generator. Untouched levels and all subsequent levels automatically use the new dense generator. Restart upgrades the current board, discarding its moves only after confirmation.
- To update, overwrite all deployed files at the same URL, reopen the app online, and verify Settings shows the latest version. Do not clear site data.

## Changes in 1.1
- Rapid taps no longer cancel existing escape animations.
- Corrected animation timing when browser frame timestamps predate a tap.
- Faster final escape (165 ms) and a one-shot completion fallback, including if the browser stalls animation frames.
- Existing level seeds and saved-progress format are unchanged.
- To update, overwrite all deployed PWA files at the same URL, then close the app and reopen/reload while online. Check Settings for the latest version. If the old version is still visible, reload again after a few seconds. Do not clear site data (that would remove saved progress).

## Play
Tap an arrow to make it slide in the direction of its head. It escapes only if its path to the edge is clear. Curved arrows follow their own path as they slide out. Clear all arrows to advance. Blocked taps do not cost lives. Drag to pan, pinch or use +/- to zoom, and use FIT to recenter. Hint highlights an available arrow. Restart resets the current attempt. Hold an arrow to preview its exit direction.

Four difficulties have separate saved progress. Each level is generated deterministically from its difficulty, level number and generator version. There is no level download or runtime dependency.

## Install on iPhone
1. Extract this ZIP. Upload the files (including both PNG icon files) to any static HTTPS host, without changing relative paths. Serve .mjs files with a JavaScript MIME type.
2. Open the hosted URL in Safari. Open Settings in the game and verify "Offline cache: ready." If necessary, reload while online.
3. Use Safari's Share menu → Add to Home Screen (enable Open as Web App if offered).
4. Open Arrow Puzzle from its new icon while still online, then check the cache status again. Try opening it with Airplane Mode enabled.
5. Continue playing offline. Export a JSON save occasionally as browser storage can be cleared.

The PWA requires HTTPS or localhost for service workers. Double-clicking index.html is not a supported installation method. No server-side code or account is needed. The package is not publicly hosted.

## Test on Windows
With Python 3 installed, double-click Start_Local_Test.bat or run:
    py -3 -m http.server 8080 --bind 127.0.0.1
Open http://localhost:8080/ in your browser. The local test server is intentionally bound to the PC; an iPhone needs an HTTPS-hosted copy to install and cache the PWA.

## Battery settings
- Only pure black backgrounds, with adjustable arrow brightness.
- Balanced (default): canvas resolution limited to 2×, animation capped at 60 FPS.
- Battery saver: 1× resolution, animation capped at 30 FPS. Disable animations for the lowest rendering overhead.
- Sharp: native canvas pixel ratio, animation capped at 60 FPS.
- Optional grid dots are disabled by default.
- No recurring render loop, timers, analytics, network polling, advertising, audio, background level generation, screen wake lock or external fonts.
- Only animate or repaint when something changes; stationary arrows and moving arrows use separate canvas layers.
- The actual refresh rate is controlled by the browser/OS. Actual power usage has not been measured on an iPhone.

## Files
- index.html, style.css: native HTML/CSS interface
- app.mjs: event-driven rendering, touch and save management
- engine.mjs: deterministic generator and collision/dependency engine
- manifest.webmanifest, sw.js, icon-192.png, icon-512.png: installation and offline cache
- test-engine.mjs: optional Node.js verification; run node test-engine.mjs 250
- test-animation.mjs: optional dependency-free simulated animation regression test; run node test-animation.mjs; use --legacy, --restart, or --saved-errors to verify old-save migration and error count persistence

## Validation
1,000 generated levels (250 per difficulty) checked for determinism, bounds, non-overlap, orthogonal path geometry, self-clear exits, reverse-order and arbitrary legal-move solvability, and saved-board reconstruction.
Canvas-backed simulated UI tests covered startup, blocked and valid taps, save, undo, completing a level, next level, difficulty, zoom/fit, and no queued idle animation frames. Mock service-worker tests verified cache asset paths and offline response selection.
Version 1.4: simulated full-cell corner taps, empty/out-of-bounds taps, cache success, missing icons, failure and timeout; test-cache.mjs checks service worker installation and navigation under a GitHub Pages subpath.
Version 1.3: simulated long-press, cancel, pinch/drag, error counting, persistent counts, and completion reset checked; zero idle frames/timers retained.
Version 1.2: 1,000 dense levels validated with 100% cell coverage; 100 old boards compared exactly against v1.1; migration tests passed for advancing and restarting.
Version 1.1 adds simulated timing regressions for rapid taps, early frame timestamps, stalled frames on the final move, and zero idle timers/frames. Browser executable was unavailable in the build environment; on-device Safari installation, real touch gestures, and battery measurement remain unverified.

When updating the application, change the cache version in sw.js. Preserve engine.mjs VERSION (save schema), the legacy generator and its seed behavior so old progress stays reproducible.

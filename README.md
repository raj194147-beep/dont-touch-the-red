# DON'T TOUCH THE RED!

A fast, addictive, zero-dependency neon arcade mobile mini-game built with vanilla HTML5 Canvas, CSS, JavaScript, and procedural Web Audio API sound effects.

## Play Locally

Open [index.html](index.html) directly in any modern browser, or serve statically:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`.

## Project Structure

- `index.html` — Mobile-first semantic layout, HUD, menus, Game Over viral card, and modal container.
- `style.css` — Modern neon arcade styling (`#030306` deep black, electric blue orb, bright red obstacles, gold coins, safe-area insets).
- `manifest.json` — PWA manifest for Android/iOS home-screen installability.
- `js/data.js` — Difficulty configs (`CHILL`, `HYPER`, `INSANE`), unlockable orb skins, achievements, funny game-over roasts, and deterministic UTC daily challenge generator.
- `js/storage.js` — Safe `localStorage` persistence (per-difficulty best scores, coin bank, skins, achievements, daily streak, audio settings).
- `js/audio.js` — Procedural Web Audio API SFX and dynamic synthwave BGM (tempo scales gently every 10 seconds).
- `js/leaderboard.js` — Leaderboard-ready architecture with `LocalLeaderboardProvider` active offline and a drop-in `RemoteLeaderboardProvider` REST adapter.
- `js/game.js` — High-FPS DPR Canvas simulation with attract-mode AI, fair pattern spawner (`bar`, `gate`, `orb`, warned `shard`), coin magnetism + combo streaks, near-miss spark bonuses, hitstop, shake, and shatter particles.
- `js/ui.js` — Overlay & modal controller, Web Share / clipboard fallback, and `?challenge=1&score=...&diff=...&name=...` friend-challenge link parser/builder.
- `js/main.js` — Bootstrap entrypoint.

## Connect a Global Leaderboard Later

To switch from offline local rankings to a live REST backend (Supabase, Firebase, Cloud Run, etc.), attach `RemoteProvider` after boot:

```js
window.DTTR.leaderboard.useProvider(
  new window.DTTR.leaderboard.RemoteProvider('https://your-api.example.com')
);
```

Expected endpoints:
- `GET /scores?diff=normal&limit=10` → `[{ name, score, time }]`
- `POST /scores` → `{ diff, name, score, time, coins }`

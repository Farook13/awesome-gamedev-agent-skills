# Tests

Two real suites — no mocks of the game logic itself.

| Suite | What it proves |
|---|---|
| `game-test.mjs` | Boots the actual `game.js` in jsdom with only the WebGL **renderer** stubbed. Drives the real UI (clicks), starts missions, spawns waves, fires the real hitscan, kills zombies, loses lives → game over, retries, pauses, advances waves, reaches mission-complete, spawns and kills the L20 boss → victory, applies multiplayer snapshots, and checks every panel renders + the save persists. |
| `mp-test.mjs` | Boots the real `server.js` and connects **three independent WebSocket clients** that act as three separate players: room create/join, bad-code rejection, host-only start, wave announcements, snapshots, position sync, damage caps, range anti-cheat, server-side zombie damage, kill credit/scoring, mission completion, room cleanup on disconnect. |

## Run
```bash
cd wild-frontier
npm install
./tests/run-all.sh
```

`game-test` needs `jsdom`; `mp-test` needs `ws`. The renderer is stubbed only
because Node has no GPU — every other line of `game.js` is the shipping code,
including `index.html` and `style.css`.

## Known limitation
This does **not** verify WebGL rendering, GPU performance, or two physical
phones on a real network. Those still require a browser build and devices.

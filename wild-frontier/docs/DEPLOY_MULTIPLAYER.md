# Deploying the multiplayer server

`server.js` is a plain Node + `ws` WebSocket server. No database is required —
rooms live in memory, which is exactly what private co-op rooms need.

## Local network (same Wi-Fi)
```bash
cd wild-frontier
npm install
PORT=8080 node server.js
```
Find your machine's LAN IP (`ipconfig` / `ifconfig`), then in the game:

```
Server URL: ws://192.168.1.50:8080
```

Open that port in your firewall. Both phones must be on the same Wi-Fi.

## Public host (play with friends anywhere)
Any Node host works. Example with Render:

1. Push this repo to GitHub.
2. New → **Web Service** → Node environment.
3. Build command: `cd wild-frontier && npm install`
4. Start command: `cd wild-frontier && node server.js`
5. Copy the public host, e.g. `wild-frontier.onrender.com`.
6. In the game, use **`wss://wild-frontier.onrender.com`** (note `wss`, not `ws`).
   Render terminates TLS for you; Render also needs a health check — set it to
   `/` or disable it (the server is WebSocket-only, so an HTTP health check will fail
   unless your platform allows that).

Railway / Fly.io / a VPS with Caddy or nginx all work the same way. On a VPS you must
put TLS in front (`wss://`) — browsers block insecure WebSockets on HTTPS pages.

## What the server guarantees

| Rule | Behaviour |
|---|---|
| Rooms | 4-letter code, max 4 players, in-memory, auto-deleted when empty |
| Authority | Zombie spawn, movement, attack, player HP, waves, score all server-side |
| Damage | Capped per weapon (pistol 60, rifle 40, shotgun 140, sniper 260, MG 40, melee 90) |
| Range | Shots from > 60 m from the target are dropped |
| Start | Only the host can launch; guests get the level from the lobby |
| Reconnect | Down players respawn with 100 HP until lives run out |
| Restart | Disconnect everyone → room is deleted; host again to create a new code |

## Verifying it yourself
```bash
cd wild-frontier
./tests/run-all.sh      # runs the 3-client protocol suite against a real server
```
That suite covers create/join, bad codes, host-only start, snapshots, position sync,
damage caps, range rejection, zombie damage, kill credit, mission completion and
room cleanup.

## Caveats
- Scale-out requires sticky sessions or a Redis pub/sub layer; one process = many rooms.
- No accounts, matchmaking queue, or persistent stats yet — rooms and scores are
  per-session. The `save` system stays local to each player.
- Not yet validated on two physical devices over mobile data.

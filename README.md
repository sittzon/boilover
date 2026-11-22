# Boilover

64 steam-powered kettles, six rounds, one Golden Whistle.

An original knockout obstacle party game for the browser, built on
[fieldkit](engine/README.md). No dependencies, no build step, installable as a PWA.

```sh
npm start            # http://localhost:8080, and the LAN addresses it prints
```

Node 22 or newer. Nothing to install.

## Playing

| Mode | |
| --- | --- |
| Play | Online show. Starts when everyone in the lobby has pressed OK. |
| Solo show | The whole show on your device, also offline. Pick the bots, press OK. Retry a round when you go out. |
| Private party | A room with a five-character code and an invite link. Starts when everyone has pressed OK. |
| Practice a round | Any of the six, with the field it has in a show. |

| | Keyboard and mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Move | WASD | Left stick | Left thumb |
| Look | Mouse | Right stick | Drag on the right |
| Jump | Space | A / Cross | Jump |
| Steam blast | Shift, E or click | X, B or a trigger | Blast |
| Emote | 1-4 | D-pad | Menu |
| Skip (solo) | Enter | Y / Triangle | Skip button |

## Lobbies and bots

- Every lobby waits until everyone in it has pressed OK, however long that takes, then counts three seconds. Someone
  joining, taking OK back, or a change of bots stops the count.
- The host (whoever has been there longest) picks no bots, 1-63 of them, or fill to 64. A change clears the OKs. The
  choice is remembered for lobbies that player opens.
- Online needs two kettles in all, so with no bots it waits for a second person. Solo can be played all alone.
- A dropped connection is waited for: 15 seconds in a public lobby, three minutes in a party.
- With no bots, none ever takes over: whoever drops out mid-show stands still for 45 seconds and is then out. With
  bots on, a bot takes over.
- Practice starts at once, with the field that round has in a show.

## Languages

English and Swedish. Settings has the choice; Automatic follows the browser. It switches at once, also mid-round,
and players with different languages share rooms: only keys and numbers cross the wire.

To add a language: copy `client/i18n/en.js`, translate the values, register it in `client/i18n/index.js` and give it
an `<option>` in `public/index.html`. `npm test` fails on a missing key, and
`node tools/playtest/language.js shots <code>` finds leftover English and text that does not fit.

## The show

| # | Round | Kind | Through, of 64 |
| --- | --- | --- | --- |
| 1 | Morning Rush | Race: whisks, belts, vents, pistons, ladles | 42 |
| 2 | Clockwork Crossing | Race: cogs, rafts, lifts, the great wheel | 30 |
| 3 | Spillway | Race: four glazed chutes downhill | 20 |
| 4 | Lazy Susan | Survival: turning plates that fall, dumpling cannons | 14 |
| 5 | The Tempest | Survival: lightning takes the islands | 8 |
| 6 | Hot Plates | Final: first to fill the gauge on the lit hobs | 1 |

A show takes five to six minutes. A smaller one follows the same curve down to a final of about the square root of
the show, never fewer than two, so with a handful of kettles some rounds send everyone through.

## Layout

```
engine/    fieldkit, as a git subtree (see Engine)
shared/    runs identically on the server, in the page and in the solo worker
  levels/    the six rounds, as code
  game/      rooms, rounds, rules, matchmaking
  bots/      house kettles: they only press buttons, and dry-run jumps on the real physics
server/    HTTP, WebSocket, hardening
client/    the browser game
  render/    the WebGL2 renderer and its shaders
  game/      prediction, interpolation, cameras, effects
  i18n/      every word the game shows, per language
public/    HTML, CSS, icons, the model pack
tools/     Blender asset build, browser playtests
test/      tests, bot soak, 64-client load test
```

The URL tree mirrors the file tree, so the client's modules also load in Node.

## Engine

`engine/` is a git subtree of fieldkit, with its full history. A clone of this repository has all it needs to run.
To exchange engine changes you also need the fieldkit repository, here expected next to this one. Run these from the
root of this repository, with everything committed. Once in each clone, first make pulls merge:

```sh
git config pull.rebase false
```

Then:

```sh
git subtree pull --prefix=engine ../gridline-engine main    # bring engine changes into the game
git subtree push --prefix=engine ../gridline-engine main    # send changes made in engine/ back
```

- Never rebase over an engine update (`git pull --rebase`, `--rebase=merges`, `git rebase`): it replays engine files
  into the root of the game. The setting above covers a plain `git pull` only. If a rebase has started, run
  `git rebase --abort`.
- Never squash an engine update, neither with `--squash` nor when merging its branch or pull request (on GitHub:
  "Create a merge commit"). It loses the link to fieldkit, so pushes back are rejected and later pulls can conflict.
- Pull before you push: a push is rejected while fieldkit is ahead.
- A push to a checked-out `main` needs `receive.denyCurrentBranch=updateInstead` in the fieldkit checkout and no
  uncommitted changes there. It updates that checkout's files at once. Without that setting, push to another branch
  name and merge it there.

## How the netcode works

- The server steps at 60 Hz and sends 20 snapshots a second, as deltas.
- Every input is stamped with the tick it is for. The client runs a few ticks ahead and steers that lead by
  how early the server says its inputs arrive.
- Obstacles are pure functions of the tick, so none of them is sent. The client predicts against exactly the pose
  the server will use.
- Players riding a moving deck are drawn on the deck as shown, not where it was when the snapshot left.
- The server decides everything that matters: positions, blasts, falls, who goes through.

Change anything in `shared/` that affects movement or messages, and bump `VERSION` in `shared/config.js`: older
clients are then told to update themselves.

## Graphics

| Preset | What it adds |
| --- | --- |
| Low | Reduced resolution, simple lighting, contact shadows, far detail levels |
| Medium | Full lighting and reflections, shadow map, 2x MSAA |
| High | HDR, 4x MSAA, bloom, sharper shadows |
| Ultra | Light shafts, 4K shadow map, longer detail and draw distance |

Automatic picks a preset for the device, then moves resolution and an eight-step ladder of effects to hold the
frame rate. On touch devices that cannot hold 60 it settles on a steady 30.

## Adding a round

1. Copy a module in `shared/levels/`, lay it out with the builder, give the bots a route (`L.node`) or perches.
2. Add it to `ROUNDS` and `THROUGH` in `shared/levels/index.js`. The last in the list is the final, whatever its kind.
3. `node test/soak.js 10 <index>` shows whether bots finish it, how long it takes and where they fall.

## Assets

Every mesh, icon and palette entry comes from `tools/blender/`:

```sh
npm run assets                       # needs Blender 5 on the PATH
```

Music and sound effects are synthesised at run time.

## Testing

```sh
npm test                                         # game and engine
npm run soak -- 20                               # every round, 20 seeds, 64 bots
npm run loadtest -- 64 60 40 10 1                # clients, seconds, one-way ms, jitter ms, rooms
node tools/playtest/smoke.js                     # real input, parties, offline (needs Chrome)
node tools/playtest/render-check.js             # every preset and effects level really draws
node tools/playtest/tour.js shots high 1280x720  # screenshots of every screen and round
node tools/playtest/full-show.js shots solo      # title to podium
node tools/playtest/perf.js                      # frame rates on throttled profiles
```

## Deploying

```sh
docker build -t boilover . && docker run -p 8080:8080 boilover
```

Serve it over HTTPS: installing, offline play, wake lock and clipboard need it away from localhost. The proxy must
pass WebSocket upgrades on `/ws`.

| Variable | Default | |
| --- | --- | --- |
| `PORT` | 8080 | |
| `MAX_ROOMS` | 24 | Rooms at once, 64 players each |
| `MAX_PER_IP` | 80 | Sockets per address (a LAN party shares one) |
| `TRUST_PROXY` | off | `1` behind a proxy that overwrites X-Forwarded-For |
| `ALLOWED_ORIGINS` | any | Comma separated |
| `LOBBY_SECONDS` | 3 | The count after the last OK |
| `STATS_TOKEN` | off | Opens `/api/stats` to tools on the same machine that send it |
| `DEV` | off | `1` reads files from disk on each request |

`/api/stats` answers 404 unless `STATS_TOKEN` is set, and then only to a request from the server's own machine (in
Docker: from inside the container) that carries it:

```sh
curl -H "X-Boilover-Stats: $STATS_TOKEN" http://localhost:8080/api/stats
```

Rooms live in one process. To go beyond one machine, put matchmaking in front of several.

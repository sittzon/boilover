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
| Practice a round | Any of the eighteen, with the field it has in a show. |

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
- Practice starts at once, with the field that round has in a show, and the host's last difficulty.

## Difficulty and falling off

The host also picks how hard the show is, and whether anyone can fall off. Both clear the OKs, like the bots, and
are remembered for lobbies that player opens. The game is aimed at children of five to seven, so **Easy** is the
default.

| | Easy | Medium | Hard |
| --- | --- | --- | --- |
| Moving parts | 55% speed | 78% | full |
| Knocks | 72% as hard | 86% | full |
| Time limit | x1.5 | x1.25 | as set |
| Bots | 72% pace, half the care, rarely shove | 86% pace | as tuned |
| Gentle courses | wide jelly strips, tall kerbs, fewer obstacles | narrower, more | narrowest, most |

The twelve gentle courses lay out more (or narrower) when it is harder; every other round is the same layout, slowed.
Falls in survival rounds keep their timing at every level: that is the round's clock.

**Nobody falls off** (off by default): drop three metres below your last firm footing and you are put straight back
on it, no checkpoint. Survival rounds cannot work that way, so a show without falling swaps Lazy Susan and The
Tempest for two more courses.

## Languages

English and Swedish. Settings has the choice; Automatic follows the browser. It switches at once, also mid-round,
and players with different languages share rooms: only keys and numbers cross the wire.

To add a language: copy `client/i18n/en.js`, translate the values, register it in `client/i18n/index.js` and give it
an `<option>` in `public/index.html`. `npm test` fails on a missing key, and
`node tools/playtest/language.js shots <code>` finds leftover English and text that does not fit.

## The show

Six rounds, drawn afresh for every show:

| # | Round | Through, of 64 |
| --- | --- | --- |
| 1-3 | Three obstacle courses, all different. An easy show opens on two of the gentle ones. | 42, 30, 20 |
| 4 | Lazy Susan (survival: turning plates that fall, dumpling cannons), or a course if nobody falls off | 14 |
| 5 | The Tempest (survival: lightning takes the islands), or a course if nobody falls off | 8 |
| 6 | The final: a fourth course, and the first over the line wins | 1 |

Hot Plates (first to fill the gauge on the lit hobs) is a timed points round, so it stays out of shows; it can still
be played from Practice.

The obstacle courses:

| Course | | Gentle |
| --- | --- | --- |
| Morning Rush | whisks, belts, vents, pistons, ladles | |
| Clockwork Crossing | cogs, rafts, lifts, the great wheel | |
| Spillway | four glazed chutes downhill | |
| Jelly Jump | jelly strips that throw you from island to island | yes |
| Biscuit Bridges | biscuit hills, a plank bridge under ladles, sugar cubes | yes |
| Teacup Twirl | slowly turning saucers with cups riding on them | yes |
| Waffle Tower | ramps up a stack of waffles, a walled syrup slide down | yes |
| Toaster Hop | toast lifts with slopes beside them, crumb belts | yes |
| Bubble Wash | a plate-rack slalom, bouncing soap bubbles, the draining board | yes |
| Picnic Parade | sprinkle bumpers, a hamper lid with a spoon, jelly, wobbly jellies, bubbles, belts to the line | yes |
| Sunday Brunch | the plate rack, a turning saucer, toast lifts, the ladle bridge, sugar cubes | yes |
| Cocoa Creek | two cocoa slides, marshmallow lifts, jelly up to the high bank, bubbles, twin saucers | yes |
| Rolling Pin Hill | rolling pins down the flour hill, turning cookies, butter pats, gumdrops on the dough slide | yes |
| Fruit Ferry | turning citrus slices, lemon rafts over the juice, strawberry lifts, the great orange, the fountain | yes |
| Candy Cane Lane | drifting gumdrops, lollipop spinners, swinging gumballs, candy belts | yes |

The last three are laid out differently for each difficulty, not only slowed: easy keeps a safe way through every
section (a clear lane between the rolling pins, cookies set into a tray, a plank with kerbs beside the rafts, one
lollipop), and harder adds lanes, gaps, stirrers and swings.

![The six gentle courses: Jelly Jump, Biscuit Bridges, Teacup Twirl, Waffle Tower, Toaster Hop, Bubble Wash](docs/courses.jpg)

A show takes five to six minutes. A smaller one follows the same curve down to a final of about the square root of
the show, never fewer than two, so with a handful of kettles some rounds send everyone through.

## Layout

```
engine/    fieldkit, as a git subtree (see Engine)
shared/    runs identically on the server, in the page and in the solo worker
  levels/    the eighteen rounds, as code, the gentle courses' shared pieces, and the difficulty tuning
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

`engine/` is a git subtree of [fieldkit](https://github.com/sittzon/fieldkit), with its full history. A clone of this
repository has all it needs to run. To exchange engine changes, run these from the root of this repository, with
everything committed. Once in each clone, first make pulls merge:

```sh
git config pull.rebase false
```

Then:

```sh
git subtree pull --prefix=engine https://github.com/sittzon/fieldkit.git main    # bring engine changes into the game
git subtree push --prefix=engine https://github.com/sittzon/fieldkit.git main    # send changes made in engine/ back
```

- Never rebase over an engine update (`git pull --rebase`, `--rebase=merges`, `git rebase`): it replays engine files
  into the root of the game. The setting above covers a plain `git pull` only. If a rebase has started, run
  `git rebase --abort`.
- Never squash an engine update, neither with `--squash` nor when merging its branch or pull request (on GitHub:
  "Create a merge commit"). It loses the link to fieldkit, so pushes back are rejected and later pulls can conflict.
- Pull before you push: a push is rejected while fieldkit is ahead.
- If fieldkit's history is ever rewritten again, a plain pull finds no common base. Re-link instead, as the commit
  "Re-link the engine subtree to fieldkit on GitHub" did: merge the rewritten twin of the last commit pulled with
  `-s ours --allow-unrelated-histories`, set `engine/` to its files, and end the message with `git-subtree-dir`,
  `git-subtree-mainline` and `git-subtree-split` lines so that pushes continue the new history.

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

Automatic picks a preset for the device, then fieldkit's quality governor (`engine/quality/`) holds the frame rate.
It paces frames to an even divisor of the display's refresh, up to the cap (60, or 120 on an Ultra machine), and
works out what holds frames back: on phones it gives up effects first, then resolution; on desktops a little
resolution, then effects. Only when that is not enough does it drop a frame-rate tier, say 60 to 30. Every step back
up is a trial, undone if it costs frames, and a step that rebuilds shaders or shadow maps waits until nobody is
steering. Where a device settled is remembered (per device, preset and GPU), so the next session starts near it.
A fixed preset keeps its resolution and effects; a fixed frame rate is never moved. With a 60 cap, a 90 Hz screen
runs an even 45 and a 144 Hz one 48, rather than an uneven 60.

## Adding a round

1. Copy a module in `shared/levels/`, lay it out with the builder, give the bots a route (`L.node`) or perches.
2. Add it to `ROUNDS` in `shared/levels/index.js`. A race joins the courses `playlist` draws from, finals included; give it a `slot`
   (where in a show it fits, for practice) and `gentle: true` if an easy show may open with it. Use `L.pick(easy,
   medium, hard)` for layout that changes with the difficulty; speeds, knocks and time scale on their own.
3. `node test/soak.js 10 <index>` shows whether bots finish it, how long it takes and where they fall
   (`DIFFICULTY=0` for easy).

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

## Inspector

`/inspector.html` (`npm run dev` and open http://localhost:8080/inspector.html) puts the game's own renderer,
animation and levels on a bench. Drag turns the view, right-drag pans, the wheel zooms, WASD / QE moves; P pauses,
`.` steps one frame, and the speed goes down to 0.1x. F follows what was clicked (a kettle, a solid, a prop, the model)
as it moves: turning and zooming keep following it, panning or flying lets go. The address keeps the view and its settings, so a reload or a
pasted link comes back to the same place.

| View | |
| --- | --- |
| Kettle | Enamels, trims and hats; one kettle, every hat, every enamel or a crowd of 64; detail level forced near, mid or far. Every move (idle, walk, run, jumps, long fall, landing, blast and recharge, stunned, launched, sliding, cheering, the four emotes) is fed through `animate()` as a round would, with the shader's inputs live beside it. Manual hands those inputs to sliders. The collision capsule, a metre grid, the round's light. |
| Levels | Any round at any seed, difficulty and falling off, at any moment of its clock. Overlays: collision shapes coloured by what they do, the bots' route, checkpoints, spawns, perches, the kill plane, solid numbers. Click a solid, prop or kettle for what it is (a solid's shape, size, flags and motion); double-click to aim the camera there. Drive drops a kettle on the real physics (WASD, Space, F to blast, R to the checkpoint). |
| Models | Every prop in the pack, near and far detail, tints, bounds, vertex and triangle counts. |

It is a page of its own: the service worker neither downloads it for offline play nor answers for it.

## Deploying

```sh
docker compose up -d --build
```

With [OrbStack](https://orbstack.dev) that serves it at https://boilover.orb.local, and on port 8090 for phones on the
same network (`http://<this machine>:8090`). `BOILOVER_PORT` picks another port; the variables below can go in a
`.env` file next to `docker-compose.yml`. It restarts with Docker unless stopped (`docker compose down`). The server
compresses its files before it listens, so it takes about 15 seconds to come up.

Without compose:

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

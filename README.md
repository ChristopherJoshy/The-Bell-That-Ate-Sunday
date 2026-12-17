# The Bell That Ate Sunday

The tower bell struck thirteen. Saturday became Monday, and Pip’s best friend Nell vanished with Sunday.

Seven birthdays later, a swallow brings Pip a letter, still warm and dusted with flour. Nell is inside Sunday. She needs Pip to ring the bell.

![Pip faces a clockwork crow on the High Aqueduct as a tram passes the clocktower at sunset.](docs/high-aqueduct.webp)

A desktop browser adventure about finding a missing day. Follow Nell’s letters through ten side-scrolling rooms, climb down to four overhead districts, and make three seconds count.

## Your first journey

- **Follow the post.** Head right from Belfry Row. Press **E** beside a red mailbox to read Nell’s next clue.
- **Read Nell’s map.** Press **M** to find Pip’s red marker. Dotted arcs show jumps between roofs. Choose **World map** to see how rooms and districts connect, then **Area map** for a closer look. Press **M** again to close the map.
- **Visit the owl.** The first trip east from Belfry Row takes you straight into **Lantern Market**, the city’s only market. Walk right to the owl’s stall before the fountain and press **E** to trade gears.
- **Cross a bridge.** Walk all the way across either bridge to reach the first rooftop above that district. From the market, both lead to **Lantern Roofs**. Press **E** at the ladder to climb back down.
- **Wake the four fountains.** Set linked clocks to midnight or repeat a bell melody. Once two fountains are awake, you can travel between them.
- **Borrow three seconds.** Press **K** to replay your last three seconds as an echo. It can hold a pressure plate or repeat a strike while you move on.

![Pip between the owl’s striped stall and the brass-ringed fountain in Lantern Market.](docs/lantern-bazaar.webp)

## Play locally

Use Node.js 22.12 or later and a desktop browser with WebGL 2. From the project root, run

```sh
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Open [the game on your computer](http://127.0.0.1:5173/). Choose **New Game** to read the opening at your own pace. **Continue** resumes a saved journey directly.

Progress stays in the browser profile that created it. Use the same address and port each time. A local game, a deployment preview and a production site each have separate saves.

## Controls

| Action | Keyboard | Standard gamepad |
| --- | --- | --- |
| Move on roofs or walk through town | WASD or arrow keys | Left stick or D-pad |
| Jump higher | Hold Space | Hold A |
| Climb a ledge | Hold toward the ledge | Hold toward the ledge |
| Drop from a ledge | S or ↓ | Down |
| Dash | Left Shift | B |
| Strike | J | X |
| Call an echo | K | Y |
| Read, trade, descend a ladder or wake a fountain | E | RB |
| Open or close Nell’s map | M | Back / View |
| Pause or save and quit | Esc | Start / Menu |

**Settings** lets you remap keys, adjust music and effects separately, toggle captions, and reduce camera motion or bright flashes.

## Deploy on Vercel

Import `ChristopherJoshy/The-Bell-That-Ate-Sunday` as a new Vercel project. Keep the repository root as the project directory and use these settings.

| Setting | Value |
| --- | --- |
| Framework preset | Vite |
| Node.js | 22.x |
| Install command | `npm ci` |
| Build command | `npm run build` |
| Output directory | `dist` |

The build includes the models, textures and fonts. Serve it at the site root so paths such as `/models/pip.glb` resolve. To check the production build locally, run `npm run build` followed by `npm run preview` and open the address Vite prints.

## Development checks

Run `npm test` for the simulation tests and `npm run build` for TypeScript checks and the production bundle. The browser checks use disposable Chrome profiles against the development server above. Set `CHROME_PATH` to the Chrome executable if needed. Video exports require FFmpeg on your path.

| Command | What it checks |
| --- | --- |
| `node tools/districts.mjs` | District lighting with motion on and off, plus 1080p scene captures |
| `node tools/travel.mjs` | Cross both bridges, descend ladders, unlock two fountains, travel, reload and verify the map and return trip |
| `node tools/puzzles.mjs` | Clock and melody puzzles, hints, reset, pause art and startup recovery |
| `node tools/journey.mjs` | Story route, Heart Bell purchase in Lantern Market, left bridge crossing and Continue. Add `--film` to export a recording with game audio. |
| `node tools/mantle.mjs` | Ledge poses and parallax travel |
| `node tools/lightcheck.mjs` | Cast shadows and local lighting on matched frames |
| `node tools/screens.mjs` | Menus, area and world maps, gamepad input and the mobile notice |
| `node tools/recovery.mjs` | Backup saves, inaccessible storage and interrupted loading |
| `node tools/playthrough.mjs --1080` | Frame intervals during play. Omit `--1080` for a recorded 720p smoke test. |

The journey script controls simulation time. Use the separate playthrough check for real browser frame timings.

See [world design and LDtk authoring](docs/world.md) for the room layout and level tools. To rebuild Pip in Blender, run `blender -b --factory-startup -P tools/pip.py`.

The game ships with ready-to-use textures. The optional FFmpeg command `node tools/pack.mjs relics aprons` requires the original PNG sheets in `sources/game/`. These raw sheets are excluded from the repository.

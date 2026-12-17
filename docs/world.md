# The Bell That Ate Sunday

## The promise

Every Saturday night, the great bell buys the city another week without aging. It takes Sunday in exchange. Pip repairs the clockwork. Nell, the squirrel who bakes Pip a birthday cake each year, has spent seven celebrations inside those missing days. She slips a teaspoon between two teeth of the clock. For the first time in living memory, the bell stutters.

Pip’s echo repeats the last three seconds of movement and attacks. Use that tiny piece of borrowed time to be in two places at once. A crow can learn to ignore a decoy after two dives that miss Pip. A pressure plate will always believe it. The Warden keeps the mechanism running. Once it falls, let the player walk the last stretch to Nell. The payoff is breakfast with a friend and the chance to grow old together.

Write each clue as something its author saw, tasted or touched. The first note should leave a question. The last should make the answer personal. Keep jokes in the owl’s sales patter and give Nell the last line. Optional notes reward curiosity. Players can follow the main story without finding either secret.

## The playable route

| Room ID | Place | What the player learns |
| --- | --- | --- |
| 0 | Belfry Row | Follow the gears up the roofs. Find Nell’s note and the door to 8. |
| 1 | Lantern Market | Visit the owl, dodge a crow and spot flour on the tower steps. |
| 2 | High Aqueduct | Dash across the broken span. Leave an echo on one plate and run to the other. |
| 3 | Drowned Cathedral | Follow the rising arches to the choir book and the door to 9. |
| 4 | The Sluices | Chain a jump and dash above the falls. Use the second pair of plates. |
| 5 | Pendulum Walk | Cross the long central gap and learn what the seven candles mean. |
| 6 | Thirteenth Hour | Read the Warden’s windup. Jump its charge and waves, then strike during recovery. |
| 7 | Sunday Garden | Follow the last arch of gears to Nell and speak to her. |
| 8 | Swallow Orchard | Climb to the childhood initials hidden above Belfry Row. |
| 9 | The Sugarworks | Trace the cakes back to the bakery above the cathedral. |

The main route connects rooms 0 through 7 in both directions. Each gate blocks travel to the right until solved. The Warden guards the exit to 7. The third roof in Belfry Row has a door to Swallow Orchard at (20, 3.5). At the top of the Drowned Cathedral, the door to The Sugarworks sits at (24.5, 7.25). Either boundary in a secret room brings Pip back to the corresponding edge of the parent room.

Three breaks in the street span 6.5 units. The High Aqueduct introduces the midair dash after the broken main, from X 23 to 29.5. The second crossing spans the spillway in The Sluices from X 22.25 to 28.75. Pendulum Walk repeats the move between the two raised piers from X 22.5 to 29, followed by a climb. Hold jump, then dash near the highest point of the gear arc. A precise late jump can also reach the far lip and trigger a pull-up.

## Building a room

1. Choose a sightline, an action and a clue. Keep the landing visible from takeoff. Each roof forms a solid block down to Y −5. Leave open space between buildings so a missed jump leads to a fall. The minimum roof width is 2 units and the minimum gap is 1.5. Keep the spawn, return and checkpoint areas clear.
2. Test the route out and back. Give players a safe first attempt at each move, then combine it with a decision. Use gear arcs to suggest launch points. Keep purchases optional and leave enough room to prepare a three-second echo on solid ground.
3. Paint behind the route. The city uses copper, warm clouds and swift dark swallows. The cathedral and springs use blue masonry, jade light and pale drifting fish. Keep the boss’s bright clock face clear of the charge telegraph. Save the richest blossom pink for the gardens. Pip’s red scarf and the turquoise echo should remain easy to follow.
4. Match sound to the space. Let footsteps and a threat cue cut through the market. Give the cathedral’s bell tails time to decay. Check the same jump with audio muted, then with reduced motion. Keep critical cues visible in both passes.
5. Run `npm test` and `npm run build`. The motor tests in `tests/rooms.test.ts` derive takeoffs and landings from the roof edges. They cross each room in both directions and check that every gear can be reached. Play both approaches, falls and checkpoint reloads.

## Browser playthrough

Run `npm run dev` and then `node tools/journey.mjs` in another terminal. The default Vite URL is `http://127.0.0.1:5173/`. Pass a different URL as the first argument if needed. Set `CHROME_PATH` if Chrome is installed outside the standard Windows location.

The script starts a fresh browser profile, clicks New Game, reads the eight letters, buys a Heart Bell, explores both branches, uses three midair dashes and solves both gates. It fights the Warden, collects all 150 gears, speaks to Nell and checks Continue after a reload. Screenshots and a JSON report go to `artifacts/journey/`. The script controls the frame clock and samples rendering during traversal. Measure frame rate separately in a normal browser session.

## LDtk editing

`src/rooms.ts` owns the playable geometry. From the project root, use Node 22.6 or newer with native TypeScript stripping. The bridge needs no extra packages.

```sh
node --experimental-strip-types tools/world.ts export
node --experimental-strip-types tools/world.ts review
```

Export checks the round trip, then creates `artifacts/everwild.ldtk`. Open the project in [LDtk](https://ldtk.io/) and edit the Gameplay entity layer. Save a working copy outside the generated artifacts directory. A changed export is protected from replacement unless you explicitly run `export --force`.

Review reads the default project or a supplied copy, for example `node --experimental-strip-types tools/world.ts review "my-edit.ldtk"`. It writes a candidate array to `artifacts/rooms-reviewed.json` after validation. Compare it against an unedited review, then apply the intended changes manually in the typed room list. The game never loads the review file. A failed review leaves any previous candidate in place.

- **Coordinates** use 60 pixels per game unit. Level-local pixel X is `60 × x`. Pixel Y is `1200 − 60 × y`. Roof pivots mark their top left. Coins use the center. All other points use the feet. The four-pixel editor grid is a guide. Existing values can land between grid lines.
- **Editable** positions include roofs, gears marked Coin, crow origins, notes, doors, both plates, gates and NPCs. Keep roof bottoms at pixel Y 1500 when resizing. All 53 platforms use Roof. The legacy Ledge definition has no instances. Edit a note’s Message field to change its wording. The owl, Nell and gate components sit at game Y zero. The gate follows plate A then plate B from left to right.
- **Fixed** markers include Start, Entry, Return and Warden. These reflect positions in the game logic. Room dimensions, style, name, door targets and entity identities stay fixed during review. Reordering in the editor is safe. Adding, removing or changing an entity’s type requires a source edit. Preserve existing coin and crow indices to protect saved progress.
- **Limits** follow the single-file [LDtk 1.5.3 schema](https://github.com/deepnight/ldtk/blob/master/docs/JSON_SCHEMA.json). The main rooms adjoin horizontally. Secret rooms float above their parent, with TargetRoom on the door describing the connection. Moving a level on the canvas has no gameplay effect. Keep the Gameplay layer at zero offset. The bridge covers layout and notes. Art, audio, combat timing and the illustrated map remain separate. A successful review checks structure and bounds. Traversal and pacing still need playtests.

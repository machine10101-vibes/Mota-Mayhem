# Mota Mayhem

Play: [machine10101-vibes.github.io/Mota-Mayhem](https://machine10101-vibes.github.io/Mota-Mayhem/)

A cannabis-farming game rendered as cartoon 3D pixel art (voxels), played from an overhead third-person camera.
This first slice focuses on graphics: a fully fenced backyard with a house and porch, greenhouse, shed, raised beds,
and props, a voxel hero based on the reference sprite, and a small plant / water / harvest loop.

## Run

```bash
npm install
npm run dev      # http://localhost:5173/Mota-Mayhem/
npm run build    # production build in dist/ (GitHub Pages base /Mota-Mayhem/)
```

## Controls

Desktop

| Action | Keys |
| --- | --- |
| Move / run | WASD or arrows / Shift |
| Plant, water, harvest | Space (or F) next to a bed plot |
| Rotate / zoom camera | Q, E or drag / mouse wheel |
| Pixel size | `[` and `]` |
| Toggle help | H |

Phone and tablet: tap to start. Left stick moves, **RUN** sprints, **ACT** (or the on-screen prompt) plants, waters, harvests, opens doors, clones, sells, and buys, drag the yard to look around, pinch to zoom, **?** toggles help. The farmer icon opens the character menu. The backpack icon opens the inventory. **1** and **2** cycle the seed strain, and the strain chips do the same.

## Gameplay

A new grow starts with 10 Blue Dream seeds, 10 Granddaddy Purple seeds, and 4 seeds each of Green Crack, Gorilla Glue #4, Long Island Skunk, UW Purple, and DJ Short Blueberry. One outdoor grow box is open, the wooden bed closest to the porch on the west side, with four plots. The other five boxes are locked. The voxel MOTA logo, a green leaf inside a purple and cyan ring, floats over each locked box, and over the locked mother, the locked tube row, and each locked upstairs veg room. Walk up and spend 80 MOTA to open another grow box. Plant in an open plot, or plant a vegged clone if you have one. Each plant grows through sprout, seedling, vegetative, flowering, and ready. A sprout opens as two round seed leaves with one small serrated pair between them, and the seed shell still on one tip. A harvest returns one seed of that strain. Clones skip ahead to vegetative and keep the mother's
strain. Keep soil watered: dry plants slow down and accumulate stress. In vegetative growth, top the plant once and then tie the branches out. In flower, lollipop the lowers. Doing all three lifts the harvest grade one step. Every living plant carries a card: a blue water bar, a growth bar that shifts white, gold, or amber with the trichomes, and three squares for top, train, and lollipop. Dry plants droop and turn tan, a topped plant bushes out, and trained branches lean between two stakes. A flowering plant can take a bloom feed if you are carrying nutrients. Harvest grade (A, AA, AAA, AAAA) starts from how consistently you watered. The finished plant then ripens: clear trichomes are early, cloudy and cloudy-with-amber are the pick, and mostly amber is late. Picking outside that window drops the grade. Open the shed door, walk in, hand-trim the wet flower, hang it to dry, jar it, and burp the jar while it cures. Skipping the burp or leaving a hang too long drops the grade.
Cured flower lands in the jars.

Open the house from the porch. A new game opens one mother pot, the front hydroponic tube row (four cups), and the four vegetative pots in the downstairs veg room. The second mother and the back tube row are in the rooms and unlock for MOTA. Plant a seed you are
holding and that plant grows into a mother, then stays there for cuttings. The clone room is straight ahead.
Cuttings root in tube-style hydroponic lines: an NFT tube, a reservoir, and a pump, with a net cup at each
site. Water a mother, take a cutting, wait for it to root, move it into veg, then
carry the finished clone out to a bed or the warehouse.

Stairs in the mother room climb to a second story the same depth and width as the rooms below. The west upstairs room is an extra veg room. The center upstairs room is now the Genetics Lab, unlocked for 140 MOTA; the east room is the supply office and is open from the start. Harvest a finished plant to read its genetics, then use the lab console to cross two different cultivars. The hybrid inherits blended flower speed, veg speed, stature, and frost traits. Each cross adds one trial seed. Plant it in one of the four breeding pots; when the seed crop matures, collect four seeds of that hybrid. Hybrid profiles, genetic readings, seeds, and breeding crops are saved with the garden. Old saves convert plants that were in the former center veg room into seed crops so their progress is retained. Use the computer there to spend MOTA on seeds, nutrients, and root cubes. Nutrients feed a mother or a veg pot. Root cubes speed a tube that is still rooting. The upstairs floor stays hidden until you are on the stairs, so the ground-floor grow rooms stay visible from above.

At the porch farm stand, press Space or tap Trade to check prices. The buyer posts a new order each morning. The requested jars stay reserved, even before you have enough to fill the order. Deliver pays the listed amount, including the bonus, and awards 35 reputation. The other jars can be sold separately. Choose quantities by grade or use Select all, review the total, then press Sell selected. Prices round once for each grade in the sale. Selections clear at dawn when the prices and order refresh.

The stand also offers a mixed four-seed pack for 16 MOTA when you have fewer than four seeds. It favors cultivars you have the fewest of. Flower time follows the cultivar: DJ Short Blueberry finishes fastest, then Green Crack and UW Purple, with Gorilla Glue #4 the slowest. Vegging a mother or a clone uses that same pace. Growth, drying, and curing run slower than the first builds: a full seed-to-ripe pass takes several minutes, and a hang or a cure takes about a minute and a half. The east lot
sells a warehouse for 520 MOTA. Buying it opens the gate. Inside are nine indoor pots under 18/6 veg lights. Flip the switch inside to 12/12 when a plant is waiting, and it flowers a little faster than the yard. Ripening pauses if you flip the lights back, and the plant holds its water until 12/12 is on again.

The farmer icon on the title screen and while you play, and the C key, open the character menu: skin, hair, hat,
shirt, overalls, and boots, with a live preview. The backpack icon opens the bag. Each pocket shows the same model used in the yard, at a small size: a flat cannabis seed for each pack, a vegetative plant for a clone, the shed bud for wet flower, the cure jar, the green feed bottle, and the root cube. Tap a seed pocket to choose that strain. Both panels stay closed until that icon is clicked. **NEW GROW** resets the farm to the starter seeds and keeps
the look. Create an account with email and a password before the grow starts. After that account is open, Connect wallet links a Klever wallet to it. The character, MOTA, seeds, nutrients, root cubes, clones, beds, mothers, hydro tubes, veg pots, shed, and warehouse are saved in
this browser under that account. The game is connected to the Mota Mayhem Supabase project in `public/supabase.json`. Creating an email account signs the player in and writes that account's email plus the whole garden to that database. Later progress is saved to the same row. If the project still asks them to confirm the email, the garden is written when they sign in after confirming.

## Visual polish\n\nThe yard includes small hand-placed voxel flora and pebble clusters along its perimeter to soften long fence lines without blocking paths or beds. Sparse pollen motes drift through the outdoor scene, and a restrained warm contrast pass deepens the palette. The title account panel and in-game panels use layered translucent surfaces, with clear hover, active, and keyboard-focus feedback.\n\n## How the look is built

- `src/voxel.js` - voxel mesher with face culling, baked per-vertex ambient occlusion, per-voxel colour jitter,
  and spatial chunking for frustum culling.
- `src/character.js` - the hero (bucket hat with leaf, plaid shirt, leaf-pocket overalls, boots), animated rig.
- `src/living-plant.js` builds five botanical growth stages with curved leaf blades, branching stems, flower clusters and surface frost. Matching plants share indexed geometry.
- `src/plants.js` builds the inventory seeds. Harvested flowers use the same geometry generator as living plants.
- `src/strains.js` - seven base strains and saved hybrids. `src/save.js` writes the grow to local storage under the email account. `src/wallet/` checks the email sign-in and a connected Klever wallet. `supabase/` holds the garden tables and the grower function.
- `src/countryside.js` - seasonal scenery materials, rain and snow, creek, footbridge and distant pines. The bridge is scenery beyond the playable fence.
- `src/world.js` - backyard: ground, fence, house, porch, beds, shed, greenhouse, props, trees.
- `src/main.js` - full-resolution picture with multisampled edges, a soft sky gradient, and depth outlines. `[` and `]` switch back to the chunky pixel scale. Entering the grow calls the browser's fullscreen mode on the tap or key that starts play, with no extra options the browser might reject. A later tap asks again if the bar is still up.


## Grower reputation

Harvested flower earns reputation based on its final grade. Completing daily buyer orders and creating hybrids also build reputation; harvesting a hybrid seed crop adds a smaller boost. Five grower ranks run from Seedling to Mota Legend. Reaching a new rank awards a one-time MOTA bonus for that rank. The HUD reputation meter shows the current tier and progress to the next milestone. Reputation and rank progress are saved with the garden.

The interface now uses a shared glass-and-pixel treatment, clearer focus/hover feedback, and a brighter, more saturated world-lighting pass while preserving the optional chunky-pixel render mode.


## Buyer network

Daily orders are now tied to your grower reputation. The Local Shop is the starting client; reputation milestones unlock the Greenhouse Co-op, Craft Collective, Night Market, and Royal Reserve. Higher-tier clients pay larger daily order bonuses. A client is locked in when that day's order is generated, so earning a new tier upgrades the next day's client rather than changing an active contract. Existing saves keep their current order and receive a compatible default client if they predate the buyer network.


## Weekly Grower League
The grower league adds a seven-day harvest competition against three named rival growers. Harvesting higher-grade flower earns 12–42 points; reach the 120-point weekly harvest goal for a 60 MOTA bonus, stacked with the 180 / 90 / 35 MOTA podium prizes. Standings update as you work, and the previous week's result pays automatically at the first dawn of the next week. Week rollover is tied to the in-game day, and league week, score, and paid-week state are included in saves.


## Living yard conditions

The outdoor yard now follows a repeating in-game weather pattern. Morning showers on selected days automatically refill water in active outdoor grow beds, while indoor and warehouse plants remain on their own care schedule. The HUD displays the day's conditions and explains whether rain will help the yard, so players can plan their rounds around the weather.


## Weather and weekly competition updates

The seven-day weather cycle now changes outdoor bed water use: cloudy weather slows soil drying by 8%, showers refill active outdoor beds at dawn and slow drying by 18%, breezy days increase water use by 10%, and warm days increase it by 25%. Clear days use the normal rate. These conditions apply to outdoor grow beds; indoor and warehouse plants keep their own care schedule. The weather HUD and Field Notes explain the current effect. The weekly Grower League advances at the start of each new seven-day week, settles the previous standings once, pays the podium reward, and resets the new week's score.


The west-yard glasshouse is an unlockable expansion for 520 MOTA. Buying it opens the existing glass structure and activates four additional grow pots. Glasshouse crops use less water and grow 5% faster than outdoor beds; the expansion and all four crop states persist in local and account saves. Older gardens default to the glasshouse being locked.


## Moon Garden

The Moon Garden is a second unlockable outdoor environment built around a moonwell courtyard, cool stonework, crescent arch, and lantern flowers. Unlock it for 360 MOTA at its sign beside the courtyard. Once the glasshouse is unlocked, owning the Moon Garden gives its crops a further 10% growth boost and reduces their water use from 0.74 to 0.68. The unlock is saved with the garden; older saves start with the Moon Garden locked. The courtyard is walkable from the yard; its raised moonwell, lantern plinths, and crescent supports have solid collisions, and the moonwell casts a soft blue glow after dark.

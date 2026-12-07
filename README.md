**▶ Play it in your browser: [dark-fantasy-ps1.netlify.app](https://dark-fantasy-ps1.netlify.app/)** (desktop, or a phone or tablet with touch controls)

# Hollowmere: The Long Dusk

[![Hollowmere's title screen: the game's name over the village square at dusk, with Blackspire Keep on its hill behind](media/title.png)](https://dark-fantasy-ps1.netlify.app/)

A small third-person PS1-style game, dark fantasy but bright and easy to read. You are a knight in Hollowmere, a timber-framed village on the shore of a black mere, stuck in endless dusk since the bells of Blackspire Keep fell silent. The keep stands over it on a hill. The skulls of fifteen lost souls lie scattered across the valley, eyes still glowing: gather them all and their spirits are freed, the bells ring again, dawn comes back and the keep's great doors open. The dead walk the land outside the village, and the world runs on to the horizon beyond the valley. A real physics engine (Rapier) runs under the PS1 picture.

The renderer follows David Colson's "Building a PS1 style retro 3D renderer" (https://www.david-colson.com/2021/11/30/ps1-style-renderer.html) and what the PS1 hardware actually did. The aim is that a frame could pass for a PS1 game, not a modern game with a retro filter.

## Run it

It's TypeScript with no build step: `bun start` (or `bun serve.ts 8181`) serves the folder with caching off and transpiles `.ts` modules on the fly. three.js and Rapier load from a CDN. Open http://localhost:8181. Add `?play=1` to skip the title screen. `bun run typecheck` runs the TypeScript checker.

To play on a phone or tablet, run `bun run lan` (or `bun serve.ts 8181 --lan`) instead. It prints an address to open on any device on the same Wi-Fi. Without `--lan` the server only answers this computer, and even with it, only this computer can save test pictures.

| Input                                                                                    | Keys                                        | Gamepad                                           | Touch                                                               |
| ---------------------------------------------------------------------------------------- | ------------------------------------------- | ------------------------------------------------- | ------------------------------------------------------------------- |
| Move                                                                                     | WASD                                        | left stick / d-pad                                | thumb anywhere on the left half: a stick appears under it           |
| Jump (hold for higher); in water, climb out when CLIMB shows                             | Space                                       | × (Cross)                                         | ✕ JUMP                                                              |
| Dash roll (once more in the air; you can't be hit while rolling); in water, hold to dive | Shift or K                                  | ○ (Circle)                                        | ○ ROLL (hold to dive)                                               |
| Camera                                                                                   | mouse (click to lock, or drag) / arrow keys | right stick, L1 / R1                              | drag on the right half                                              |
| Sword: click again to chain a three-hit combo; in the air, a spin slash                  | left click, F or J                          | △ (Triangle), or □ when nobody is near to talk to | △ SWORD                                                             |
| Talk                                                                                     | E                                           | □ (Square)                                        | □ TALK, or a quick tap on the picture (also turns to the next line) |
| Pause (the Knight's Condition screen)                                                    | Esc / P                                     | Start                                             | START key cap, top right (again to go back)                         |
| Flip pause pages                                                                         | ← → (or A / D, Q / E)                       | L1 / R1                                           | SELECT (shows while paused)                                         |
| Music                                                                                    | M                                           |                                                   |                                                                     |

**On a phone or tablet** (`touch.ts`):

- The touch controls appear by themselves on a touch screen. Add `?touch` to the address to try them with a mouse.
- They're drawn like the HUD, as hard-edged pixel art scaled up without smoothing:
  - the face buttons are dark caps in bevelled grey rims with the glyphs in their colours;
  - the stick is a grey thumbstick in a dithered, see-through well;
  - START and SELECT are the HUD's grey key caps.
    Pressed, a button sinks a pixel and its bevel flips.
- The buttons are easy to hit by feel:
  - They're about 60 px across on a typical phone, above the 44-point minimum.
  - The whole diamond is live: a touch between buttons goes to the nearest one.
  - A thumb can slide from one button onto another (roll, then slide onto ✕ to jump).
  - START and SELECT have a tap area well past the cap.
- There are no words on the buttons. The title screen shows a small HUD panel saying what each one does, and the pause screen lists them. In play, the button you need blinks gold: ✕ for something to climb or a line to read on, □ when someone is there to talk to.
- Held sideways, the picture is 4:3 with bars at the sides, and the stick and buttons sit on the bars.
- Held upright, a 4:3 picture would be a thin strip, so the picture grows taller, up to square (320×320 inside). It keeps the same view across and sees more above and below, and it sits between the START key and the controls below it.
  - The skull counter and hearts stay at the top; prompts, dialogue and the boss bar follow the bottom. The title and pause screens keep their 4:3 layout in the middle.
  - Square is the limit on purpose. Much taller widens the camera's vertical angle so far that the picture looks stretched. It's `frame.tall` in `ps1.js` (height:width, `0` for always 4:3).
- Tapping to start goes full screen where the browser allows it, and on a phone turns it sideways.
- Switching to another app pauses the game.
- No accidental zooming: iPhone Safari ignores a page's "no zoom" setting, so double taps, finger drags and pinches are stopped in code. If a zoom still gets through, the page resets itself to 1:1.
- Sound works on phones:
  - it starts with the first tap;
  - it plays even with an iPhone's silent switch on (iOS 16.4 and later);
  - if the phone suspends it (a call, another app, the screen locking), it comes back on the next touch.
  - the sea and wind are mixed much softer. A phone's small speaker can't play the deep drone, so their noise used to come across as loud static. The sea is now a low rumble everywhere, and on phones both are under half as loud again.

The number keys switch each PS1 feature on and off, so you can compare (listed on the pause screen's System page): `1` vertex snap, `2` affine textures, `3` 15-bit colour with dither, `4` 320×240 vs full resolution, `5` 30 vs 60 fps, `6` the CRT look (on by default; see below).

## The valley

- **Hollowmere:**
  - A cobbled square with a fountain (a skull sits on top), Mira's bread stall, benches, iron lanterns and a notice board under a narrow slate roof.
  - Timber-framed houses all round, with roofs in crimson, blue slate, plum and verdigris. They have lit windows with window boxes, a lantern by every door, and chimneys putting out chunky PS1-style smoke. The Crooked Crow tavern has a swinging tankard sign.
- **Two houses you can walk into:**
  - The doorways are round-arched, and the hinged door leaves are arched to match. Walk into a door and it swings open, then springs shut.
  - The bakery stands on the south side of the square, facing it. Inside: a brick oven with a fire in its mouth, a counter, shelves of bread, stools, cups, sacks and lanterns. (It once stood north of the square; its furniture is laid out for that spot and set down half-turned by `halfTurn` in level.js.)
  - Tam's cottage has a fireplace, a quilted bed, a bookshelf, a chest, a candlelit table and a rug.
- **The Grand Stair:**
  - The main way up to the keep. A paved avenue runs north from the square, between the cottage and the teal-roofed house, to a forecourt behind the houses. There the Pilgrim Gate stands over the foot of the stair: two banner towers joined by a battlemented arch, with a torch on each tower.
  - Three wide flights of twelve steps climb straight up the hill's face to the keep's south gate. They run between sloping stone balustrades, with pedestals at every flight's ends.
  - Each landing has braziers on its corner walls and banners on poles. At the top a terrace leads to the gatehouse: two stone knights stand there, and so does the Last Warden.
  - Green shoulders of hill with firs roll up on either side.
- **The old granary** (climb the crates to its roof), the stone stairs up to the mill terrace and the mill with its torn sails.
- **The black mere:**
  - A grey shingle shore with reeds, dead trees and nets drying on racks.
  - A jetty with crates, barrels and a moored boat you can climb into. Old Tam fishes off the end.
  - Drowned stones lead out into the water, with a skull on the last.
- **The old graveyard** on the west hill: railings, leaning headstones, crosses and tombs, a crypt with columns, candles and ossuary niches, glowing mushrooms, drifting wisps. Bram the gravedigger stands by the gate.
- **The bluff road:** from the graveyard it climbs gently up the high bluff west of the keep, past a gibbet with a hanging cage, to the great bridge.
- **The great bridge:** a stone viaduct 24 m long over the Black Gorge.
  - Three arches on two battered piers, with ringed voussoirs.
  - A flagged deck between parapets with braziers, and a gate arch with banners at the bluff end.
  - It runs straight into the keep's west gatehouse.
  - The gorge floor below has rocks, dead trees, glowing mushrooms and wisps. You can walk in from its mouth by the graveyard and look up at the arches.
- **Blackspire Keep:**
  - **Outside:** 48 × 42 m of curtain walls on the hilltop, machicolated (a corbelled band under the merlons), buttressed and slit. A wall-walk runs all the way round behind an inner parapet.
  - **Towers and gates:** a round tower at each corner with a verdigris spire, a bronze ring and a flag. The south gatehouse has a pointed arch, the portcullis drawn up, banners and braziers. The west gatehouse is where the bridge comes in.
  - **The courtyard:** two grand stairs up to the wall-walk. Each has two flights and a landing with a brazier; a smooth masonry side runs from the courtyard up to a coping that follows the steps; a blind arch sits under the first flight; and a top landing, level with the wall-walk and open to it, has a parapet across its end. Also in the courtyard: a bell tower with the cracked bell hanging in its open belfry, a well, braziers, a hay cart, a weapon rack and a training dummy.
  - **The keep:** 24 × 21 m and 24 m to its battlements, with corner turrets, a spire tower, lit lancets, a stained-glass rose window and banners. Stone knights flank its great doors, which stay shut until the end.
  - **The great hall inside:** six pillars with torches, a carpet up to a dais and a high-backed throne, braziers, a chandelier of candles, banners and a long table. It's a room like the cottages, so the camera looks in from above while the keep's upper body fades away.
- **The villagers** (built in `people.ts` like the era's segmented people, now dressed for Hollowmere):
  - Mira the baker: a linen coif, a cream chemise with rolled sleeves, a laced red bodice, a floury apron over a long plum skirt. She strolls round her stall in the square.
  - Old Tam: a red knitted cap, a grey beard, a belted wool tunic with a patch. He sits fishing off the jetty and tugs his rod now and then.
  - Bram the digger: a dark cowl, a patched tunic and a mud-caked leather apron, his spade held upright in his hand like a staff. He walks the graveyard fence and in through its gate.
  - The Last Warden: a steel kettle hat, mail sleeves, a crimson tabard with Hollowmere's gold bell, a spear. He paces the terrace at the top of the stair.
  - Osric the Stargazer, out on the landing before his tower (below): a tall starry pointed hat, a long white beard, a robe of night with silver stars and gold trim, a gnarled staff with a crystal. He practises magic in the open where you can see him, and stops to talk when you come near.
  - The walkers pause at their stops (turning to their stall or down the stair), stop and turn to you when you come within 4 m, and are moving capsules you bump into.
- **Banners of cloth:** Hollowmere's gonfalon hangs between two posts in the square, on the way from the fountain to the avenue, and a pair flank the way in just inside the keep's gate, one to each side, so the courtyard stays in view (`cloth.ts`).
  - It's a verlet cloth of about 200 points with stretch, shear and bend links, stepped twice a frame, in a gusty breeze off the mere. Each bit of cloth feels the wind by how squarely it meets it, plus a ripple that runs down it.
  - Walk or roll through it and it slides round you. Swing at it and the blade sweeps it along at its own speed, so it whips and swings, with a soft fwump.
  - It's lit on both faces, so its folds catch the moonlight. Crimson and gold, a silver bell under a crescent moon, a swallowtail hem with gold tassels.
- **The story:** the four villagers tell it.
  - The bells stopped and Lord Corvane sealed the keep.
  - The dusk never lifted, and the dead of the long night can't rest; their glowing skulls lie all over the valley.
  - Place names slide in on banner cards as you arrive.

## The Stargazer's Tower

`tower.ts`. Out in the shallows below the mill terrace stands an old tower that is nothing like the timber houses. A path from the mill runs down to the terrace's edge, where a bench looks out at the tower, and a stone bridge carries you out from there over the beach and the water to a landing at its door.

- **Outside:**
  - **The bridge:** an abutment in the terrace, three piers with cutwaters standing in the water, and round arches between them. Its parapets and their copings run unbroken along the bridge, across the front of a wide paved landing at the door, and down the landing's sides to the tower. There are lanterns at the bridge's head and on the landing's front corners. A skull waits on the deck over the middle arch (Osric owns up to it).
  - An eight-sided stone drum, 9 m across, on a tall foundation rising out of the water. The foundation has a ledge round it and rocks at the waterline. The drum is buttressed, with tall lit lancets, an arched oak door with a stone sill, and a glowing star over the door.
  - A narrower upper drum leaning a little, with round windows glowing violet, cyan, rose and gold.
  - A plank balcony on brackets with a railing and a brass telescope on a tripod trained on the moon.
  - A tall plum roof whose tip bends over crooked, with a gold crescent moon on its vane and glowing motes drifting up off it.
  - Glowing crystals (cyan and rose) crowd the ledge round its foot.
- **Inside** (walk in through the door, a physics leaf like the cottages'): flagstones, a beamed ceiling, two bookcases with candles, a shelf of glowing potions, a desk under the east window (an open book, candles, a skull, a stool, a rug), a cauldron on three legs over a little fire, a crystal ball on a pedestal, a ladder up to a hatch.
- **Lighting:** it's baked apart from the valley. The outside is lit like everything else; the inside only by its own candle-gold, cauldron-green and crystal-blue light, on a violet ambient. Its walls fade like the cottages' when the camera looks in (fade groups 16 to 20; the PS1 shader now has 24).
- **Osric's magic** (main.ts):
  - Out on the landing, a rune circle turns and pulses under his feet, inked in violet-magenta over a dark outline so it shows on the pale paving; three orbs (cyan, rose and gold) circle him, shedding sparks; three open books drift round him, their covers flapping.
  - Inside, a small brass orrery turns over the room round a glowing sun; candles float under the ceiling; the cauldron glows green and bubbles; the potions and the crystal ball glow.
  - Every few seconds he casts: his staff's crystal flares, sparks spiral up, the circle flashes and a chime rings.
  - When you come near he lowers his staff and turns to you. Talking to him casts a mending charm that restores your life (at most every 30 s), and he has hints about the skulls.

## Beyond the valley

`far.ts` builds a backdrop that runs out to about 900 m all round, so the world never stops at the cliffs or the edge of the mere. None of it can be reached. It's built the way PS1 games built their backdrops: big flat-shaded triangles, texture windows, light baked into vertex colours, and a long fog tail that fades it in layers.

- **The ground:** a ring mesh round the valley's own height field (23 rings by 256 steps, about 11,000 triangles). The first ring tucks just under the valley's edge, then it blends out into the far landscape over 70 m. About 2,000 low-poly firs stand on it, five triangles each.
- **North, behind the keep:** a wooded valley. The gorge runs on up it to a tarn under the Weeping Falls, a bright scrolling waterfall pouring off a ridged rock massif, with mist at its foot. Snow-capped peaks stand behind.
- **North-east:** Duskmourne, a far castle on a rock spire, with lit windows, verdigris roofs and a violet beacon burning on its tallest tower.
- **East:** the plateau rolls on into farm country: patchwork fields, farmsteads with lit windows, three windmills with turning sails, and woods.
- **South:** the mere opens into a lake 250 m across.
  - Sword Isle: a colossal sword driven into a rock, cyan runes still burning down the blade.
  - A ruined chapel on an islet, with a broken causeway striding off across the water.
  - Two ships with stern lanterns: one crossing the lake, one at anchor.
  - A town climbing the far shore: lit windows, a church spire, a quay with lamps.
  - The Lantern Bearer on a headland: a colossal hooded statue facing the valley. One arm is raised to hold a great iron fire basket burning over the lake, and the other lies across its breast. A keeper's hut stands behind it.
- **West:** high moor, a ruined watchtower with a beacon fire, and a ring of standing stones round a faint teal glow.
- **Fog:** the PS1 depth cue now has a tail (`setFog(color, near, far, { a, near, far })`). The near fog only reaches 55%, and the rest builds slowly out to 1,150 m, so far hills fade in layers like the painted ranges in the sky. The camera's far plane is 1,600 m.
- **New atlas tiles:** `snow`, `canopy` (forest seen from afar) and `fields` (a patchwork of wheat, green crop, plough and lavender).

## The dead

`enemies.ts`: the dead have risen in the long dusk. There are none in the village; they wait outside it.

- **Grave thralls:** skeletons with notched swords, some with a rusty kettle helm, a buckler or a teal grave-shroud. They wander near home and rattle when they spot you. They shamble over with a free hand reaching for you, then raise the sword with their eyes flaring (your cue to roll) and cut. Three hits. In the graveyard, three lie under the turf and claw their way up when you come close.
- **Gloom bats:** big purple bats that hang in the air, circle you, then swoop. One hit.
  - Their wings are a real bat's frame (upper arm, forearm, three fingers) with the membrane stretched between, rebuilt every frame. The bones are thin fins standing out of the membrane.
  - The beat: a quick, fully spread downstroke and a slower, half-folded upstroke, with the hand lagging the arm so it runs out along the wing like a wave. On a swoop the wings sweep back into a dive.
  - The body rides each beat, pitches into dives and back for climbs, and banks into turns. The head watches you, the jaw (with fangs) opens to screech and bite, and the legs and tail membrane trail.
- **Shadows:** every one of them casts a blob shadow; a bat's shrinks as it climbs, so you can read its height.
- **Barrow brutes:** hulking armoured dead, 2.6 m tall, with a horned helm, a glowing eye slit and a stone maul. They're slow, with a long wind-up and a ground slam that throws you from 2.6 m and scatters props. Eight hits. Only the overhead chop, or every third hit, staggers one. Their name and life show along the bottom while you fight them. One bars the way onto the great bridge; one stands before the great hall's doors.
- **Where they are:**
  - the graveyard (3 thralls under the turf)
  - the bluff road (2 thralls, a bat and a brute)
  - the gorge floor (2 thralls and a bat)
  - round the Grand Stair (2 bats)
  - the keep's courtyard (3 thralls, a bat and a brute)
  - the wooded ridge east of the hill (a thrall)
- **How they're made:** rigid segmented bodies like the PS1's. Every part is its own low-poly mesh on a joint, flat shaded, and all three kinds share one hand-painted 128 px page (16 cells, cut to 12 colours each; the rib cage, rags, shroud and wing edges are cut-outs). Poses are eased channels, like the knight's. Thralls and brutes are kinematic capsules on Rapier's character controller (steps, slopes, walls, props), and a ray ahead keeps them off ledges and out of deep water.
- **Behaviour:** they only think while you're within 70 m and stay on a 24 m leash round home. When you leave, they walk back and heal. One you destroy stays destroyed: a place you've cleared stays cleared. They stand still while you talk to someone.
- **Breaking them:** a hit flashes them white and knocks them back. Destroyed, they fall apart: every part flies off, bounces, settles and sinks away.
- **At dawn** (the finale) they all crumble, and they don't come back.

## Life

- **Health:** the knight has eight points of life, shown as a row of red embers under the soul meter. A thrall's cut or a bat's swoop takes one; a brute's slam takes two.
- **Getting hit:** a hit throws him back with a red flash, a shake and a short freeze. He's safe for 1.2 s after (he blinks). Rolling dodges any blow. The first time you're hit, a tip says so.
- **Healing:** a life ember (a glowing red crystal) gives back three points. Every brute drops one, other dead often do, and about one in five smashed pots, urns, pumpkins and crates hides one. Each skull you take also mends two points.
- **Taking an ember:** come within 4.5 m and it comes to you, the way a gem flies to a little dragon. It pops up, curls round in an arc, is pulled harder and harder, shrinks into you with a burst of sparks and a chime, and a ripple of light runs along the life bar. You can take them at full health too.
- **Falling:** at no life left he sinks to one knee, the picture goes dark red ("You have fallen"), and he rises again where the game began, in the village square, with full life.
  - Every skull he'd gathered goes back to where it lay, and the count returns to zero ("3 SKULLS LOST"). After the bells have rung there's nothing left to lose.
  - The dead he put down stay down; the rest give up the chase and go home.
  - Falling off the world isn't death: that puts him back on the last safe ground.

## The skulls

Fifteen bone-white low-poly skulls with dark sockets and glowing eyes, each turning slowly in a pulsing halo. A faint beam of light stands over each one, so you can pick them out across the valley. The beam fades out 14 m up and goes when the skull is taken. The counter at the top left is the soul meter: one bone skull, a bar that fills, and the count.

## When every skull is found

A short cutscene, letterboxed and captioned:

- **The bells:** the skulls' spirits spiral up from the knight and fly to the keep's spire. The camera cuts to the keep as the cracked bell swings and tolls. A beam of light climbs from the spire, and the crows scatter.
- **Dawn:** a flash, and the sky turns to dawn. A sun rises in the east, the fog turns warm, and the lighting and tint shift to morning over three seconds.
- **The doors:** the camera cuts into the courtyard as the keep's great doors swing open onto the lit hall.
- **Afterwards:** back to the knight with "The bells ring again / Dawn returns to Hollowmere". It stays dawn, the beam stands over the keep, and the score returns in D major. Lord Corvane's ghost now sits on his throne in the great hall, translucent and blue, to thank you.
- **The villagers:** each one calls out to you the first time you come near, and they have new things to say: Mira's dawn loaf, a bite on Tam's line at last, Bram's quiet graves, the Warden's helmet, Osric's new inks.
- **The fountain:** when you come back to the square, a faceted crystal of morning light (white, gold and rose) grows over the fountain, with fifteen soul motes in the skulls' colours circling it. Flowers open round the basin's rim, water lilies float on the basin, and small blossoms float in the top bowl.

## Colour and light

Dark fantasy, but bright and readable. The mood comes from the shapes, the colours and the glow, not from darkness:

- The sky is a dusk gradient (deep blue to violet to a magenta and peach glow at the horizon) with stars, a big silver moon, thin clouds and two ranges of mountains (a second, dawn sky is swapped in at the finale). The fog is a lifted violet, pushed far back (55% by 170 m, then a long tail out to 1,150 m), so the keep stands out against the sky from the square and the far lands fade in layers.
- The bake lights everything strongly. The moon comes from the north-west with ray-cast shadows, a blue sky light fills in, and a peach afterglow from the south lights faces turned away from the moon. Every lantern, brazier, torch and the crypt candles leave warm pools on the ground round them (`W.lights`). Windows glow full-bright.
- The textures stay in the mid-to-bright range with saturated hues: teal moss grass with heather, warm cobbles, cream plaster between oxblood beams, slate-blue castle stone, crimson and gold banners, verdigris spires, teal water.

## The knight

`hero.ts`. Sir Aldric is about 1.84 m tall, in dark steel plate with gold trim. He wears a faceted great helm with a proud brow, an eye slit his eyes glow through, and a pointed visor coming to a prow. A red horsehair crest runs over the top, and a plume streams back from it. He has layered pauldrons, gauntlets, tassets, knee cops, pointed sabatons, a cream scarf, a teal cloak with a gold border, and a longsword at his left hip.

- **The mesh:** one low-poly mesh (about 1,600 triangles) on 17 bones. Every vertex is tied to exactly one bone with no blending, skinned on the CPU, and the plate is flat shaded so every facet catches the light. Two hand-painted 256×256 pages: one for the armour and cloth, one for the helm, crest, plume and eyes.
- **Eyes:** a separate unlit plate in the slit, with six moods (neutral, blink, determined, surprised, joy, effort) swapped by uv.
- **Cloth and springs:** the plume is three stiff verlet hanks that arc back and stream when he runs. The scarf tails and the cloak (a 7×9 verlet cloth) collide with his body. The scabbard swings on a spring and kicks out of the leg's way.
- **Animation (`HeroAnim`):**
  - Movement: walk and run cycles matched to speed, leaning, banking into turns and skids.
  - Idle: breathing and weight shifts, with his left hand resting on the sword hilt (solved numerically to sit on the grip). Now and then he stretches, shades his eyes, taps a foot, checks his gauntlet or shrugs.
  - Air and water: jumps, landings, rolls, pushing, swimming, diving, climbing out, and a cheer when he takes a skull.
  - Sword: a guard stance while the blade is out, and four swings (forehand, backhand, overhead chop, air spin) as eased key poses laid over the movement (`ATTACKS` in hero.js). Each swing ends in the pose the next one starts from, so a combo flows.

## The sword

- **Swinging:** click to swing. Click again during a swing to chain the next: forehand, backhand, then an overhead chop that hits twice as hard and slams the ground with dust and a shake. Clicks are buffered, so you don't have to time them. In the air, the swing is a spin slash all round him that hangs for a moment.
- **Aim:** each swing lunges a step forward. Hold a direction to swing that way; with no direction held he turns to the nearest thing in front of him.
- **Hitting things:** every prop in the blade's arc is hit once per swing. Breakables lose hit points and burst into shards with their own sound; the rest are knocked flying, harder for light things. The blade rings off walls with sparks.
- **Feel:** a short hit-stop on every hit (50 ms, 70 ms when something breaks), camera shake, sparks and coloured chips, and a ribbon of blade light along the swing. The sword comes out of the scabbard when he swings and goes back after three quiet seconds.
- **Villagers:** swing near one and they call out to you in a speech panel (they don't take damage).
- **Trees:** every tree in the valley can be felled (`trees.ts`). A swing makes it shudder and spit wood chips and leaves; three hits (the overhead chop counts double) and it creaks and topples away from you, speeding up as it leans. It lands with a thud and a shake, and breaks into logs: rolling, floating physics props you can push and knock about. A stump stays. The sword's auto-aim finds trees too, but always prefers an enemy.
- **Breakables:** pots, sacks and small crates (1 hit), stools and mid-sized crates (2), barrels (3), and pumpkins (round the village, in the graveyard and by the mill) and glazed urns (on the stair landings, in the courtyard and great hall, and by the crypt), 1 hit each. Big crates don't break, but you can knock them about.

## Water

The mere is physical for the knight and for props.

- **Swimming:** he floats chest-deep with the helm out, and rides higher and flatter once he's swimming along. Each stroke gives a push, and drag holds him back.
- **Diving:** hold dive to go under. The picture tints teal and sways, fog closes in, sound goes muffled, and bubbles rise.
- **Climbing out:** a CLIMB prompt shows when a ledge is in reach (the jetty, the boat, a stone), and jump pulls him up. On land he pulls up onto ledges he just misses.
- **The water's surface:** one sheet out to the horizon, in 4 m cells round the valley that grow a little each step outward, so the texture never jumps from fine to smeared at a seam. The bed under it is the same mossy rock in the valley and beyond, darkening with depth, so there's no line where one ends.
- **Fish** (`fish.ts`):
  - Seven schools of little silver fish with an orange stripe circle the shallows round the jetty. Each follows a leader, scatters from a swimmer, and keeps to water deep enough for it. Now and then one leaps clear with a splash going out and coming back in.
  - Three big golden carp drift from spot to spot near the bed.
- **The shark:** it circles further out, its dorsal fin cutting the surface and leaving a wake of rings. Swim within 14 m and a low pulse sounds as it starts to stalk you, circling closer; then it charges, jaw open, and bites (one point), and backs off for a few seconds before it comes round again.

## Inside houses (the camera)

- **Camera:** each room has a weight that builds as the knight nears the doorway. The camera rises to look down into the room from its best side, pulls back and narrows its view.
- **Walls:** every wall and the roof is its own fade group, dissolving with PS1 screen-door stipple. Door leaves fade with their wall.
- **The Stargazer's Tower** is round, so it works a little differently:
  - You count as inside anywhere within its wall.
  - Each of its eight faces fades once the camera passes it, along with the bookcases, shelf, ladder and buttresses against it.
  - The camera settles on the door's side, so it's already behind you as you walk in, looking across the room.
- **Light:** interiors are lit by their fires, candles and lanterns, with a little cold moonlight through the windows (which look out at the night from inside).

## Interface

`hud.ts`, styled after late-90s PlayStation RPG and action menus:

- **In play:** a MediEvil-like soul meter (a bone skull, a gold-and-iron bar that fills with cold light, and the count), the life embers under it (they pulse when you're down to two), and a brute's name and life bar along the bottom while you fight one. During the finale: letterbox bars and a caption.
- **Prompts and dialogue:** prompts use PlayStation face-button glyphs next to the keyboard key (on a touch screen, just the glyph of the matching on-screen button). Dialogue sits in a framed panel with the speaker's name on a tab; villagers' remarks when you swing near them use the same panel without stopping play.
- **Pause:** a "Knight's Condition" screen in the style of the era's status pages. It has a stats panel, a Profile panel on its own tab, skulls and play time along the bottom, and L1 / R1 tabs. The knight himself turns slowly on the right: he and a leather-and-swirl backdrop are rendered on their own layer. The second page, System, lists the controls and the PS1 switches.
- **Title and cards:** the title screen and the place-name cards are framed banners.
- **Loading:** the world takes a few seconds to build (longer on a phone or a first visit), so `index.html` shows "NOW LOADING" with stepping dots under the soul meter's little bone skull, which bobs and has glowing soul-blue eyes. It is drawn in a tiny pixel font by an inline script, so it appears at once and needs nothing else to load. It fades out as the first frame is drawn. If the game fails to load, it reads "LOAD FAILED / TAP TO RETRY" (the skull's eyes turn red), and a tap reloads the page. The first frame always comes after one update, so it opens straight on the title camera.

## Sound

All synthesised in `audio.ts`:

- **Score:** a slow D-minor drone, FM bells picking out a phrase over it, and a cracked bell tolling up at the keep every half minute. After the finale the score plays in D major.
- **Ambience and effects:** wind, water near the shore, crows near the keep, and glassy chimes for each skull. The sword has a whoosh pitched for each swing, hits by material (splinter, squelch, crash, thud), a clang off stone and a sheathing scrape. The dead: a bone rattle, a hiss when a thrall spots you, a brute's growl, a bat's screech, their swings, the scrape of one clawing out of a grave, bones clattering, the maul's slam. The knight hurt, falling (a toll), and the chime of a life ember. (`audio/music.mp3` from the harbour version is no longer used.)

## Physics

Rapier 0.21.0 (`@dimforge/rapier3d-compat`, loaded from jsDelivr) runs at 60 Hz under the 30 fps picture, in `physics.ts` and `player.ts`:

- **The world:** the terrain height field (184 m square) is a triangle mesh. Every wall, merlon, step, post and tree trunk is a fixed box or cylinder.
- **The knight:** a capsule (1.74 m) on Rapier's kinematic character controller, 80 kg. Steps up to 0.45 m, slopes up to 50°, pushing by speed and mass ratio, and riding on moving things.
- **Props:** crates, barrels, a 9-crate stack, earthenware pots, pumpkins and urns, a leather ball, loaves, stools, chairs, cups and sacks. Props carry hit points and a shard type, and `breakProp` bursts any of them into cached shards (it also runs when something lands on them hard enough).
- **Buoyancy:** floating bodies sample the same waves the water shader draws.
- **Joints:** the house doors, the hanging signs and the moored boat (the little rope bridge from the harbour version has gone; the code for it is still in physics.js).

## How the PS1 look is made

Most of this is in `ps1.js`:

- **Picture:** a 320×240 render target (up to 320×320 on a phone held upright) with sharp-bilinear upscaling. Vertices snap to the pixel grid.
- **Textures and colour:** affine texture mapping via `uv × w`, a real depth buffer, per-vertex fog, and a 15-bit frame with the PS1's 4×4 dither table.
- **Light:** the level is pre-lit, with light baked into vertex colours. Moving things are lit like the GTE: an ambient plus three directional lights (the moon, the afterglow, warm bounce).
- **Atlas:** one 512×512 atlas of 64×64 tiles, painted in code and cut to 16 colours each. Each polygon picks a tile and repeats inside it, like the texture window. Cut-out tiles (branches, railings, banners, the portcullis, the torn sails) use "colour 0 is see-through".
- **Blending:** water is B/2 + F/2, shadows B − F, and fire, skull halos and the beam B + F.
- **CRT (on by default, key `6`):** the demo video's final look with a gentler curve and slightly dimmer whites, done in the last pass as the picture is scaled to the screen. Each of the game's rows gets a scanline, and bright rows swell over their gaps. The colour smears sideways more than the brightness and lands a hair to the right. The lights glow (bright parts blurred at half size), and the whites ease off just short of pure white. The corners darken, and the tube curves gently. The middle of each edge stays put, so nothing the HUD draws by an edge is lost. The scanlines fade out when the window is too small for them to show cleanly. The settings are `CRT` at the top of `ps1.js`.
- **Overlapping surfaces:** the vertex snap moves corners up to half a pixel without changing their depth, so two surfaces a few centimetres apart flicker against each other at a distance. Paving is the ground itself (the avenue and forecourt, see `paved()` in level.js), and anything laid over the ground or another floor sits at least 15 cm clear of it (the ground is sunk under the great hall's floor and the fountain's basin).

## Files

The game's modules live in `apps/dark-fantasy/src/`, over four packages: `@df/core` (three-free contracts), `@df/render` (the PSX renderer, materials, meshes, textures, the bake), `@df/sim` (the collision world, Rapier bodies, water, cloth) and `@df/runtime` (input, audio, runners, the hero rig, props, HUD, the world boot). `serve.ts` stays at the root and transpiles `.ts` on the fly. The list below predates the package split; names are bare.

- `ps1.js`: the material, the CLUT texture cut, and `Frame`.
- `textures.ts`: the atlas painters (including the three slate colours and verdigris), the dusk sky, and `FOG_COLOR`.
- `level.ts`: the geometry builder; the terrain (the hill, the Grand Stair's cut, the gorge, the bluff and its road); the half-timbered houses with arched doorways; the graveyard and gibbet; `grandStair`, `castle` (walls, towers, both gatehouses, the courtyard stairs, the bell tower), `keepHall` and `bridge`; the enterable houses and their furniture; the light bake (moon, sky, afterglow, lantern and fire pools); and the collision world. `CY`, `HALL`, `KEEP`, `BRIDGE`, `STAIR`, `DAWN` are exported for main.ts.
- `player.ts`: the knight on the character controller, the sword attacks and their hit tests, the blob shadow and the follow camera.
- `hero.ts`: the knight's mesh, pages, skinning, animation (including the sword swings) and cloth, and the sword.
- `physics.ts`: the Rapier world (in `@df/sim`); `props.ts`: the props over it (`@df/runtime`, extended by the game's `props.ts`).
- `enemies.ts`: the dead: their painted page, segmented models, state machines, poses, hits and falling bones.
- `tower.ts`: the Stargazer's Tower: its stone drums, roof, balcony, door, inside and furniture, colliders, room record and the spots main.ts hangs the magic on.
- `trees.ts`: the fellable trees: each built and baked on its own, shudder, fall, logs and stump.
- `fish.ts`: the schools, the carp and the shark.
- `cloth.ts`: the cloth banners: the verlet cloth, the wind, the knight and the blade pushing it, the painted banner.
- `far.ts`: the lands beyond the valley: the ring terrain, the lake bed, the firs, and the landmarks (with their beacons, the Lantern Bearer's fire, sails, ships and the falls).
- `people.ts`: segmented PS1 people (with `baker`, `fisher`, `peasant`, `robe` and `guard` outfits for the villagers).
- `hud.ts`: the interface.
- `touch.ts`: the touch controls (the stick, the camera drag, the face buttons, START and SELECT) and their pixel art.
- `audio.ts`: the score, ambience and effects.
- `main.ts`: setup, input, where the dead are placed, life embers, falling (and rising again in the square), the skulls, villagers and their lines, crows, chimney smoke and wisps, the bell, the keep's doors, the ghost, the finale (and the dawn it brings), place cards, the pause view, and the loop.
- `media/title.png`: the title screen at the top of this README (the game's own 320×240 frame, scaled up 4× with square pixels).
- `work/`: contact sheets of test views and the demo-video build (kept out of the repo).

## Testing from the console

- **Commands:**
  - `game.go(x, z, yawDegrees)` puts the knight on the highest surface there. Inside a house that's the ceiling, so walk in through the door instead.
  - `game.step(n)` runs n 60 Hz steps and draws.
  - `game.view(x, y, z, tx, ty, tz)` sets a fixed camera.
  - `game.toggle(1..6)` switches a PS1 feature.
  - `game.enemies` (its `list`, `set(f, state)`, `dawn()`, `calm()`) and `game.far` reach the dead and the far lands.
- **Stills:** `POST /png/<name>` with a PNG body writes `work/<name>.png`.
- **Places:**
  - square `go(1.9, 8, 180)`
  - foot of the Grand Stair `go(0, -25.5, 180)`
  - the bakery's door `go(-5.7, 4.5, 0)`
  - the bridge `go(-45, -96, 90)`
  - graveyard gate `go(-28, -8, -90)`
  - bluff road `go(-60, -30, 180)`
  - castle terrace `go(-10, -56, 90)`
  - courtyard `go(0, -76, 180)`
  - jetty `go(2, 18, 0)`

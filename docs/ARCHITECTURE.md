# Ant Colony: architecture

Plain JavaScript ES modules, three.js (WebGL2), Vite, Electron for the Windows build. No downloaded art or audio: every
mesh, texture and sound is made in code.

    src/sim/      the game itself. No drawing, no DOM. Runs in node for balance tests.
    src/render/   three.js drawing modules. They only READ the sim.
    src/ui/       DOM overlay: HUD, tags, menus, tutorial.
    src/audio/    WebAudio synthesiser: music and effects.
    src/main.js   glue: game states, loop, saving. src/input.js: mouse, touch, keys, gamepad.
    dev/          one small test page per module.   tools/ command line helpers.

## Positions
`zone 0` = ground, position `(x, y)` where y is the distance g from the cut face (0..36), x -30..30.
`zone 1` = nest, position `(x, y)` is the real x,y on the cut face: y is -36..0 on `lawn`/`greenhouse`, 0..36 on `oak`/`house` (map.up).
`src/render/space.js` turns these into world positions (`toWorld`, `groundH`, `NEST_D`). Camera always looks towards -z.
Lawn maps: grass goes away from the viewer (z<0) and the soil cut face is the plane z=0, y<0, recessed rooms go back to z=-NEST_D.
Up maps: the ground is in front (z>0) and the trunk/wall face is the plane z=0, y>0, also recessed to z=-NEST_D.
1 unit = a bit less than one worker ant (a worker is ~1.25 long, head to tail). Gravity is -y everywhere.

## Render modules
Each exports a class: `constructor(ctx)`, `update(sim, view, dt)`, `dispose()`.
`ctx = {scene, map, sim, renderer, quality:'low'|'medium'|'high', stage}`. Add your meshes to ctx.scene.
`view = {time, dt, camera, rig, lawnness 0..1 (1 = looking over the ground), night 0..1, storm 0..1, dist, px (pixels per unit at focus), quality, brush}`.
Stay cheap: instancing, no per-frame allocation, no point lights beyond those Garden owns. Target 60 fps on a laptop GPU with 300 ants.
Shared materials: `materials.js` (`clay(color, opts)`, `PAL`). Garden owns sky, fog, sun, hemisphere light, environment map and shadows.
Must never keep references to sim objects across frames without checking they still exist: arrays are replaced and the sim can be swapped by a load (then the module is rebuilt).

## Sim data worth reading (see src/sim/sim.js, threats.js, nest.js)
sim.ants[] {id, job 0 nurse 1 digger 2 forager 3 guard 4 princess, want, st, zone, x, y, h (heading radians, in the zone's x/y plane), v, carry {k:'food'|'dew'|'leaf'|'grain'|'brood'|'feed', look, id}, flip>0 (on her back), wet 0..1 (floating), perk, face (busy with jaws), age, baby}
sim.queen {x,y,hp,max,lay} sim.brood[] {id, stage 0 egg 1 larva 2 pupa, p 0..1, royal, x, y, by, wet}
sim.sources[] {id,type (ITEMS key),x,y,amt,max,r,rot,picnic} sim.picnic (cloth is out) sim.map.props/cloth
sim.nest: D (NW*NH dug grid, 1=dug), T (rival tint 1..3), dirty [i0,j0,i1,j1] or null, rooms[], sites[] (dig plans), waterY, isOpen, roomAt, floorY(room)
room {id,kind 'queen'|'nursery'|'larder'|'dew'|'farm'|'post',cx,cy,rx,ry,done,dug 0..1,stock,cap,mix[5],mould 0..1,hole,leaf}
sim.trails.nodes Map id -> {t scent 0..3, or 4 = the mild scent gatherers lay (MILD, not paintable),z zone,x,y,s strength 0..1,l links,fresh,door}
sim.threats {big[] {k 'beetle'|'spider',x,y,h,v,r,nerve 0..1,hunger,st,n guards around,bite}, foes[] rival ants {rival 0..2,zone,x,y,h,v,hp,carry,face,hurt}, gaps[] rival tunnels, mower {k 'mower'|'vac',x,dir,lanes,pass,w}, peck woodpecker {x,y,side,room,st,beat,t}}
sim.events[] is drained once a frame by main and handed to ui, audio and fx as {type, x, y, zone, ...}.

## Sim notes added while balancing
- `sim.digAt(zone, x, y)` turns a Dig stroke or tap into its meaning: returns `'plug'`/`'open'` (door), `'seal'` (rival gap) or null (plain soil).
- `sim.shutIn` is true when nobody goes out (keep-out on the door, or the door being plugged). Ants already out come home.
- `sim.save()` returns plain JSON, `Sim.load(o)` carries on exactly like the live game (tests prove it step for step). Everything derived is redone by `sim.settle()`; anything new that must survive a save goes in the `KEPT` list in sim.js. Do not hang extra properties on arrays such as `ant.path`.
- `sim.nextYear(awake)` uses up `WINTER_NEED` (exported from sim.js, .35) food per sleeper on maps with a winter.
- `sim.options` holds painted and mild trails; `mild: true` marks those the ants made. Anything that means "the player's trail" must skip them. `sim.fair` = weather and hour for searching.
- `sim.hauls` = [[fromRoom, toRoom]] for yellow strokes inside the nest. `sim.tips` also has entries for them (`zone 1`, ids starting with `h`).
- Ant fields: `load` 0..3 bites in a digger's jaws while `st === 'bite'`, `at` 1 = standing where she wanted to be, `stuck`/`ox`/`oy`/`sst`/`fx`/`fy` belong to the walking code.
- `sim.stats.unstuck` counts the walking safety net, `sim.lastStuck` says where. Both should stay near zero.
- `propGap(map, prop, x, g)` in maps.js: distance to the edge of a prop, long and flat ones included.
- Ants in one spot shuffle apart (`sim.elbows`), so do not rely on ants standing exactly on `tx, ty`.
- An ant in water that stands still rises to `nest.waterY`; `wet` tells how long she has been in it.

## Speed and robustness
- `view.ground` / `view.nest` say which half of the world the camera can see (`Stage.halves`). Modules hide what is out of view.
- `stage.casts(mesh, plainGeometry, part)` makes the shadow pass draw a plainer copy. Use it for anything detailed that casts a shadow.
- Automatic quality is in `render/govern.js`: resolution first, one tier down only when that is not enough. A lower tier is remembered for two weeks (`settings.tier`).
- `game.raise(build, title, text)` builds a scene behind the curtain (`ui/curtain.js`) and lets the card compile its shaders first. With `?manual` everything loads at once, for tests.
- `sim.save(true)` gives the text of a save directly. A lost graphics card pauses the game, saves, and rebuilds the picture when it returns.
- `Ribbons` keeps finished strips and lays a strip again only when its nodes, strength, the spoil heap or the wall behind it changed.

## The long war (src/war)

Loaded only when somebody plays it. `rules.js` is the whole game without graphics, and its state `S` is plain JSON.

- `places.js`: 25 squares, `NH = 50` anthill slots (slot `h` stands on square `h % NP`) and five rooms under each. A place number is a square below `NP` and a room above it.
- `rules.js`: ants, trails, fights, anthills, the rivals' `think(c)`. It emits events, which `war.js` turns into sound and sparks.
- `brush.js`: a stroke of the brush, from pointer to trail. A trail the player drew keeps its points in `trail.line`, `S.post` is where guards gather, and `S.marks` holds lines inside one square.
- `mapview.js` and `nestview.js`: the map and the cutaway. `fake.js` gives them just enough of a sim to reuse the game's ants, creatures and trails.
- `hud.js`: cards, tags and sheets. `war.js`: input, lessons, warnings and saving.

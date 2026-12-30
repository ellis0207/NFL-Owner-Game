# Animation art

The field view's players and plays are made here with Blender and committed
to `assets/anim/`, so building and testing the game never needs Blender.

```
pip install bpy pillow                      # Blender as a Python module (or use `blender -b -P <script> --`)
python3 pipeline/anim/render_sprites.py /tmp/frames skill line
python3 pipeline/anim/pack_atlas.py /tmp/frames assets/anim skill line
python3 pipeline/anim/export_plays.py assets/anim [--save plays.blend]
python3 pipeline/anim/export_glb.py assets/anim [--save player.blend] [--preview /tmp/prev run tackle]
sh pipeline/anim/fetch_makehuman.sh /tmp/mh                           # MakeHuman's CC0 body, targets and rig weights
python3 pipeline/anim/export_glb.py assets/anim --hd /tmp/mh/makehuman/data   # the broadcast player, player-hd.json
npx vitest run tests/anim.test.ts           # size budget and that every play has what it needs
```

The field view draws 3D players when the browser has WebGL, and falls back to
the sprites below when it doesn't:

- `player3d.py` builds the 3D player: a body grown with the skin modifier
  from a stick figure and weighted to an 18-bone skeleton, a helmet with a
  facemask and stripe, shoulder pads, number patches (back, chest and the
  shoulders), an official's cap, and the football with its laces. Each
  surface has its own material name, which the game colors per club.
- `moves3d.py` holds about 65 moves as joint angles (runs, backpedal,
  shuffle, stances, pass sets, blocks, rush moves, the snap, handoffs,
  throws, catches, tackles, falls, getting up, jukes, spins, stiff arms,
  kicks, punts, celebrations, officials' signals). Each pose is set down so
  its lowest part touches the grass.
- `export_glb.py` keys every move into a Blender action and writes
  `player3d.json`; `--preview` renders frames of chosen moves to check them by
  eye (`PREVIEW_ELEV=8` for a side view).

- `rig.py` builds the figure from code (two bodies: `skill` and `line`). Its
  materials are masks: red is the jersey, green the helmet and pants, blue the
  gloves, socks and shoes. The game tints them per club.
- `actions.py` holds the moves as joint angles worked out from a clock.
- `render_sprites.py` renders every frame from eight sides at the field
  view's camera angle; `pack_atlas.py` outlines the frames and packs one
  lossless WebP per body plus `sprites.json`.
- `export_plays.py` lays the play book out as keyed empties on a field, one
  unit to the yard, and samples the paths into `plays.json`: where each
  group lines up by formation and personnel, the route tree, and the
  handoff paths. The game (`src/ui/anim/build.ts`) puts the plays together
  from those pieces. `--save` keeps the scene so a path can be reshaped by
  hand and exported again.

- `player_hd.py` builds the broadcast view's player: MakeHuman's base mesh
  (CC0) shaped as a young, muscular man by its macro targets, its default
  rig's weights folded onto our skeleton (softened round the hips for deep
  stances), the limbs posed straight down to our rest pose and our bones
  moved onto its joints, so `moves3d.py` drives it unchanged. A lineman's
  build (with a gut) and a receiver's ride along as the `heavy` and `lean`
  shape keys, which the game mixes by each man's body mass. The shirt is
  drawn tight over shoulder pads (caps and chest panels), every hem
  (collar, sleeves, wrists, waist, knees, socks) is cut along its own line,
  the numbers are decals on the chest, back (under the name) and shoulders,
  and the feet become shoes. The helmet is a shell with its stripe, ear
  holes, liner and rubber edge, a two-bar mask or a lineman's cage, a chin
  strap and a visor, over the body's own face; a towel hangs at the waist.
  Ambient occlusion is baked into every piece's vertices (`ao`, with the arms
  out from the sides so the rest pose leaves no dark bands) and goes out as
  the glTF's vertex colors, which the game multiplies into each surface.
- `look.py` renders close-ups of the broadcast player in any moves, to judge
  the model by eye: `blender -b -P pipeline/anim/look.py -- <makehuman data>
  out.png ready:0 stance3:0 [--build heavy:1.6] [--cam front|side|back|three]`.
  The dev server's `studio.html` shows any play of a simulated game in the
  broadcast view, stopped at any moment or close on one man
  (`?kind=pass&t=snap&cam=close&who=12`; see `src/studio/main.ts`).

Everything here is made up for the game: generic figures in club colors and
generic plays. No logos.

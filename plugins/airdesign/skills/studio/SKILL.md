---
name: studio
description: "Run this to render realistic 3D products and detailed components with materials, light and a camera."
---

# Studio

The realistic mode of the `figure` block. Read `figure` for technical figures and the note each refusal holds.

## Draw a detailed component

Work from a drawing when dimensions matter and say which details are illustrative. Build the silhouette first, then bores, seams, small bevels and fasteners. Give touching parts different finishes. Keep one unit. Round trig results with `Math.abs(x) < 1e-12 ? 0 : x`. Only technical figures need a lit part.

This radial bearing omits the cage and seals to show the balls.

```
const slide = insert({ kind: "slide" });
const materials = ["steel", "chrome"].map(finish => ({name: finish, finish}));
const race = (name, radius, bore) => ({
  name,
  material: "steel",
  shape: { kind: "cylinder", radius, bore, height: 8, bevel: 0.4, segments: 80 },
});
const bearing = {
  camera: { azimuth: 35, elevation: 42 },
  studio: { materials },
  parts: [
    race("Outer race", 18, 14),
    race("Inner race", 8, 5),
    {
      name: "Balls",
      material: "chrome",
      shape: { kind: "sphere", radius: 3, segments: 32 },
      at: [11, 0, 0],
      repeat: { count: 8, turn: 45 },
    },
  ],
  pins: [
    { on: "Outer race", label: "Outer race" },
    { on: "Balls", label: "Rolling elements" },
  ],
};
const target = insert({ kind: "block", block: "figure", parent: slide, ...bearing });
target
```

- Give each part a unique `name`, a `material` name and a `shape`. Materials need a `name` and a `pattern`, six-digit hex `color` or `finish` (steel, chrome, aluminum, copper, brass, rubber, plastic, enamel or glass). Tune `color`, `metalness`, `roughness`, `coat` and `transmission` (0 to 1), or `emission` (0 to 8). Only the nearest glass surface shows. Put solid details behind it. Emission brightens the surface without lighting other parts.
- `studio.light` points toward the source [right,down,toward viewer]. Try `exposure` 0.1 to 4 and `ground` 0 to 1 for a soft shadow under the lowest point.
- Parts shadow each other and the ground from the light, and creases and gaps darken. Tune `studio.shadows` { `softness` 0 to 1, default 0.4, a sharp to soft shadow edge; `occlusion` 0 to 1, default 1, how much nooks and the undersides of raised parts darken; `radius` in model units, default about a third of the model, the reach of that darkening }. Glass casts a light shadow. Lower `occlusion` for an even, catalogue look, as in `studio:{materials,shadows:{softness:0.8,occlusion:0.5}}`.
- Add `grain:{kind:"turned",pitch:0.24,strength:0.45}` to a material. `kind:"brushed"` draws along local x.
- Try `{name:"Walnut",pattern:{kind:"wood",pitch:1.5}}`. Choose wood, stone, marble, carbon (fiber weave), knurl, grille, fabric, leather, frosted, sandblasted or galvanized. Each supplies a finish. Set `finish` or individual material values to override it. Add `grain` for tool marks.
- Patterns turn and scale with each part. Set `pitch` in local units (0.01 to 5,000). Try 12 to 20 repeats across a face, fewer for marble. Lower `strength` for less color variation or `bump` for shallower relief (both 0 to 1). All three default to 1. Grille holes are shaded. Use an extrude with holes for openings you can see through.
- Work in local coordinates, z up. Center a `box` with `size:[w,d,h]` or a `cylinder` with `radius,height` and optional `bore`. Both take `bevel` to round edges. A box takes `chamfer` instead for a flat cut. A `sphere` takes `radius`, a `torus` takes `radius,tube`. A `lathe` spins a closed `profile` of [z,radius]. A `tube` follows `points` with a `radius`. Use `smooth:false` for straight spans. Round shapes take 8 to 128 `segments`.
- A `loft` joins 2 to 64 oval `sections` at z values rising by at least 0.01. Give [z,rx,ry], [z,rx,ry,cx,cy] or [z,rx,ry,cx,cy,twistDegrees]. Change twist by at most 90° per step. Raise `power` from 2 to 8 for rounded boxes.
- An `extrude` lifts an `outline` of [x,y] by `height`. Keep `holes:[{center:[0,0],radius:3,segments:24},{outline:[[6,0],[8,0],[8,2],[6,2]]}]` apart and inside. Allow 768 points over 64 holes. Add `bevel` or `chamfer` to soften its top and bottom edges, under half its thinnest wall.
- On a cylinder, sphere, torus or lathe, `sweep` keeps 1 to 360 degrees counterclockwise from local +x. For a spring use `{kind:"helix",radius:4,tube:0.35,height:12,turns:10,segments:24}`. Space turns a wire diameter apart.
- Supply other shapes as `{kind:"mesh",vertices:[[x,y,z],...],faces:[[0,1,2],...]}`. List 3 or 4 vertex numbers per face counterclockwise from outside. Share vertices across seams. `subdivide` 1 to 4 rounds the cage (Loop for triangles alone, Catmull-Clark otherwise). Start at 2. Each quad makes 32 triangles at that level. Use `creases:[[0,1],...]` for sharp edges. `smooth` joins shading up to an angle in degrees (0 to 180, default 40). Supply unit `normals` per vertex only on triangles without `subdivide`, `creases` or `smooth`.
- Apply `scale`, `rotate` (degrees about x, y, z) and `at` in order. `repeat:{count,turn,center,step}` turns copies about world z through `center` and adds `step`. Count includes the first.
- `highlight` mutes all but one part or group. Stay under 65,536 bytes, with up to 200 parts, 64 materials and 120,000 triangles.

Edit inside one call with the figure id as `target`.

```
const {parts} = get({target}).origin.props;
update({target, props:{parts:parts.map(p => p.name === "Outer race" ? {...p, rotate:[0,0,80], shape:{...p.shape, sweep:270}} : p)}});
```

## Render a product

Start with this glass bottle. Add detail where light catches an edge.

```
const slide = insert({kind:"slide"});
const materials = [{name:"Ice",finish:"glass",color:"#abdfee"},{name:"Gold",finish:"brass",pattern:{kind:"knurl",pitch:0.8,bump:0.7}}];
const body = {kind:"loft",power:4,sections:[[0,13,8],[1,14,9],[29,14,9],[33,13,8],[38,5,5],[41,5,5]]};
insert({kind:"block",block:"figure",parent:slide,studio:{materials,ground:0.5},
  camera:{azimuth:65,elevation:18},parts:[
    {name:"Bottle",material:"Ice",shape:body},
    {name:"Cap",material:"Gold",at:[0,0,47],shape:{kind:"cylinder",radius:6,height:12,bevel:0.6}}
  ]});
```

For a soft form such as a mouse or a controller, subdivide a coarse cage of quads. Creases keep the base flat.

```
const slide = insert({kind:"slide"});
const vertices = [[-30,-18,0],[30,-14,0],[30,14,0],[-30,18,0],[-30,-18,30],[30,-14,16],[30,14,16],[-30,18,30]];
const faces = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Shell",color:"#e9e7e2",coat:0.5}],ground:0.5},
  parts:[{name:"Shell",material:"Shell",shape:{kind:"mesh",vertices,faces,subdivide:3,creases:[[0,1],[1,2],[2,3],[3,0]]}}]});
```

## Sculpt an organic form

Split colours into parts. Keep `blend` below the gap between fingers.

```
const slide = insert({kind:"slide"});
const pear = {kind:"sculpt",blend:8,resolution:64,primitives:[
  {kind:"sphere",at:[0,0,14],radius:14},
  {kind:"capsule",points:[[0,0,14],[2,0,36]],radius:[11,6]},
  {kind:"sphere",at:[0,0,-1],radius:3,subtract:true}]};
const stem = {kind:"sculpt",primitives:[{kind:"capsule",points:[[2,0,38],[4,0,46]],radius:1}]};
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Skin",color:"#a8b832"},{name:"Wood",color:"#5a3d22"}],ground:0.5},
  parts:[{name:"Pear",material:"Skin",shape:pear},{name:"Stem",material:"Wood",shape:stem}]});
```

- Join up to 64 `primitives` in order. Give `at` for `sphere` (`radius`), `ellipsoid` (`radii`), `box` (`size`, `round`) and `torus` (`radius`, `tube`). The last three take `rotate`. A `capsule` takes 2 to 32 `points` and one `radius` or one per point.
- `blend` softens joints over a distance (default 0). Override it per primitive. `subtract:true` carves prior solids.
- `resolution` sets 16 to 96 cells along the longest side (default 48). Keep details at least two cells wide.

## Gears and fasteners

```
const slide=insert({kind:"slide"});
const gear=(teeth,hub)=>({kind:"gear",module:2,teeth,width:10,bore:5,hub});
const nut={kind:"fastener",form:"hex nut",size:"M8"};
const part=(name,shape,at)=>({name,material:"Steel",shape,at});
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Steel",finish:"steel"}]},
 parts:[part("Pinion",gear(12),[0,0,0]),part("Wheel",gear(29,[24,6]),[41,0,0]),
 part("Bolt",{...nut,form:"hex bolt",length:30},[0,40,5]),part("Nut",nut,[0,40,-19])]});
```

- Centre a `gear` on z 0. Give `width`, `module`, `teeth` 6 to 200, `bore` radius, `hub:[diameter,length]`, `pressure` 14.5 to 30°. Put its mate at x = module * (sum of teeth) / 2. If its tooth count is even, turn it (180 / teeth)°. Use opposite `helix` up to 45°.
- A `thread` rises `length` from z 0. Give `size` (M3, M4, M5, M6, M8, M10, M12, M14, M16, M20, M24) or `diameter` and `pitch`. Try `internal:true` with `outside` radius or `hand:"left"`.
- A `fastener` takes `size` and `form`. `hex nut` and `washer` rise from z 0. `hex bolt` and `socket screw` extend `length` below the head at z 0. Threads auto-align. `thread:false` saves triangles.

## Explain across slides

Keep `studio`, `parts` and `groups` the same. Change `camera`, `pose`, `highlight` or `pins`. Add one slide per call. With Smart Move, present mode and the guest link crossfade the finished poses. Exports show each slide's pose.

Set `pose.apart` from 0 to 1. In `pose.parts`, name a part or group with `on`. Give `offset` and `about` as [x, y, z] within ±5000. `turn` takes [x, y, z] degrees within ±360 around `about` or the mean of the part positions. This step pulls the rotor out.

```
const materials = [{ name: "steel", finish: "steel" }, { name: "copper", finish: "copper" }];
const parts = [
  { name: "Stator", material: "steel", shape: { kind: "cylinder", radius: 20, bore: 12, height: 30, segments: 64 } },
  { name: "Rotor", material: "copper", shape: { kind: "cylinder", radius: 11, height: 30, segments: 64 } },
];
const slide = insert({ kind: "slide", transition: { kind: "smartMove", ms: 400 } });
const pose = { apart: 0, parts: [{ on: "Rotor", offset: [0, 0, 36] }] };
insert({ kind: "block", block: "figure", parent: slide, studio: { materials }, parts, pose, highlight: "Rotor" });
```

## Cut holes and pockets

A `boolean` shape cuts or joins solid shapes. `op:"subtract"` removes every later shape from the first, `union` joins them and `intersect` keeps what they share. Give `shapes` 2 to 64 closed solids. Each takes its own `scale` (0.0001 to 1,000 per axis), `rotate` and `at`, and can be another boolean, up to 4 deep. Extend a drill past both sides of the wall. Start with 24 segments, or 12 for spheres. Each boolean accepts 60,000 input triangles. All parts share a work budget. Use `repeat` for matching parts.

```
const slide = insert({kind:"slide"});
const hole = (x, y) => ({kind:"cylinder",radius:3,height:20,segments:32,at:[x,y,0]});
const plate = {kind:"boolean",op:"subtract",shapes:[
  {kind:"box",size:[60,40,10],bevel:1},
  {kind:"box",size:[30,16,6],at:[0,0,5]},
  ...[[-22,-12],[-22,12],[22,-12],[22,12]].map(([x,y]) => hole(x,y)),
  {kind:"cylinder",radius:2,height:70,segments:32,rotate:[0,90,0],at:[0,0,-1]}
]};
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Alu",finish:"aluminum"}]},
  parts:[{name:"Plate",material:"Alu",shape:plate}]});
```

## Frame and check

List each `group` in `groups` with the offset `apart` it travels at `pose.apart` 1, in its real direction of removal. Change `pose`, `camera` or `highlight` across slides.

Camera `azimuth` 40 looks from +x+y, 125 from -x+y. `elevation` runs 10 to 80, usually 30, 45 for a dial.

1. Check `findings({ kind: 'block', block: 'figure', ...figure })`.
2. After the cover, insert a slide with the claim in a text with `textStyle: 'title'`. Give the figure no `title` or `box`. It takes as much of the body as is free.
3. Add `pins: [{ on: partName, label }]` for three to seven visible parts.
4. Check `findings({ target: slide })` and `screenshot({ target: slide })`. Verify joints, label targets and the focus of the drawing.

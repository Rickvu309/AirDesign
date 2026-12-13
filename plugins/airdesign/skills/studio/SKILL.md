---
name: studio
description: "Run this to render realistic 3D products and detailed components with materials, light and a camera."
---

# Studio

See `figure` for technical drawings.

## Draw a detailed component

Use one unit. Distinguish measured and illustrative details. Build the silhouette first. Vary adjacent finishes. Round trig with `Math.abs(x)<1e-12?0:x`. Only technical figures need a lit part.

```
const slide=insert({kind:"slide"});
const materials=["steel","chrome"].map(finish=>({name:finish,finish}));
const race=(name,radius,bore)=>({name,material:"steel",
  shape:{kind:"cylinder",radius,bore,height:8,bevel:0.4,segments:80}});
const parts=[
  race("Outer race",18,14),race("Inner race",8,5),
  {name:"Balls",material:"chrome",shape:{kind:"sphere",radius:3,segments:32},
   at:[11,0,0],repeat:{count:8,turn:45}}
];
const pins=[{on:"Outer race",label:"Outer race"},{on:"Balls",label:"Rolling elements"}];
insert({kind:"block",block:"figure",parent:slide,camera:{azimuth:35,elevation:42},
  studio:{materials},parts,pins});
```

- Give parts a unique `name`, `material` and `shape`. Materials need a `name` and `pattern`, hex `color` (6 digits) or `finish` (steel, chrome, aluminum, copper, brass, rubber, plastic, enamel, glass). Tune `metalness`, `roughness`, `coat`, `transmission` (0 to 1). Only the nearest glass shows. Put solids behind it. `emission` (0 to 8) brightens the surface alone.
- `studio.light` points to the source [right,down,toward viewer]. Set `exposure` 0.1 to 4 and `ground` 0 to 1 for a soft floor shadow.
- In `studio.shadows`, `softness` blurs edges (0 to 1, default 0.4). `occlusion` darkens creases (0 to 1, default 1) within `radius` model units (about a third of the model by default). Glass casts faint shadows.
- Add `grain:{kind:"turned",pitch:0.24,strength:0.45}` to a material. `kind:"brushed"` draws along local x.
- Try `{name:"Walnut",pattern:{kind:"wood",pitch:1.5}}`. Choose wood, stone, marble, carbon (fiber weave), knurl, grille, fabric, leather, frosted, sandblasted or galvanized. Override a pattern’s finish with `finish` or material values.
- Patterns follow the part. Set local `pitch` (0.01 to 5,000), `strength` for color variation and `bump` for relief (both 0 to 1). All default to 1. Try 12 to 20 repeats per face, fewer for marble. Grille holes are shaded. For openings use an extrude with holes.
- Local z points up. Center a `box` (`size:[w,d,h]`) or `cylinder` (`radius,height`, optional `bore`). Round either with `bevel` or cut flat box edges with `chamfer`. Use `sphere` (`radius`), `torus` (`radius,tube`), `lathe` (closed `profile` of [z,radius]) or `tube` (`points,radius`, `smooth:false` for straight spans). Round shapes take 8 to 128 `segments`.
- `wall` opens a `tube` or `lathe` inward. Keep radius below bend radius. Try `{kind:"tube",points:[[0,0,0],[3,0,2],[5,0,5]],radius:0.6,wall:0.12}`. Give the outer lathe `profile` only. Start on axis to close the base.
- A `loft` joins 2 to 64 oval `sections` rising ≥0.01 per step. Give [z,rx,ry], optionally adding cx,cy then twist in degrees (≤90° change per step). Raise `power` from 2 to 8 for rounded boxes.
- An `extrude` raises an [x,y] `outline` by `height`. Keep `holes:[{center:[0,0],radius:3,segments:24},{outline:[[6,0],[8,0],[8,2],[6,2]]}]` separate and inside (64 holes, 768 points total). Keep `bevel` or `chamfer` below half the thinnest wall.
- On a cylinder, sphere, torus or lathe, `sweep` keeps 1 to 360 degrees counterclockwise from local +x. For a spring use `{kind:"helix",radius:4,tube:0.35,height:12,turns:10,segments:24}`. Space turns a wire diameter apart.
- For `{kind:"mesh",vertices:[[x,y,z],...],faces:[[0,1,2],...]}` share seam vertices. List 3 or 4 indices per face counterclockwise from outside. `subdivide` 1 to 4 rounds the cage (Loop for triangles alone, Catmull-Clark otherwise). Try 2 (32 triangles per quad). Sharpen with `creases:[[0,1],...]`. `smooth` sets the shading angle (0 to 180°, default 40). Unit `normals` per vertex require triangles without `subdivide`, `creases` or `smooth`.
- Apply `scale`, `rotate` (x,y,z degrees), then `at`. `repeat:{count,turn,center,step}` rotates around world z at `center` and adds `step`. Count includes the first.
- `highlight` mutes all but one part or group. Stay under 65,536 bytes, with up to 200 parts, 64 materials and 120,000 triangles.

Edit by figure id in one call.

```
const {parts} = get({target}).origin.props;
update({target, props:{parts:parts.map(p => p.name === "Outer race" ? {...p, rotate:[0,0,80], shape:{...p.shape, sweep:270}} : p)}});
```

## Render a product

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

Subdivide a quad cage for a soft shell. Creases keep the base flat.

```
const slide = insert({kind:"slide"});
const vertices = [[-30,-18,0],[30,-14,0],[30,14,0],[-30,18,0],[-30,-18,30],[30,-14,16],[30,14,16],[-30,18,30]];
const faces = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Shell",color:"#e9e7e2",coat:0.5}],ground:0.5},
  parts:[{name:"Shell",material:"Shell",shape:{kind:"mesh",vertices,faces,subdivide:3,creases:[[0,1],[1,2],[2,3],[3,0]]}}]});
```

## Sculpt an organic form

Keep `blend` below finger gaps. Use one part per colour.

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

- Join up to 64 `primitives` in order. Use `at` for `sphere` (`radius`), `ellipsoid` (`radii`), `box` (`size`, `round`) and `torus` (`radius`, `tube`). The last three take `rotate`. A `capsule` takes 2 to 32 `points` and one `radius` or one per point.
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
- Give `fastener` a `size` and `form`. `hex nut` and `washer` rise from z 0. `hex bolt` and `socket screw` extend `length` below z 0. Threads align. `thread:false` saves triangles.

## Explain across slides

Reuse `studio`, `parts`, `groups`. Vary `camera`, `pose`, `highlight` or `pins`. One slide per call. Smart Move crossfades poses in present mode and guest links. Exports keep each pose.

Set `pose.apart` from 0 to 1. In `pose.parts`, name a part or group with `on`. Give `offset` and `about` as [x,y,z] within ±5000. `turn` takes [x,y,z] degrees within ±360 around `about` or the mean part position.

```
const materials=["steel","copper"].map(finish=>({name:finish,finish}));
const parts=[
  {name:"Stator",material:"steel",shape:{kind:"cylinder",radius:20,bore:12,height:30,segments:64}},
  {name:"Rotor",material:"copper",shape:{kind:"cylinder",radius:11,height:30,segments:64}}
];
const slide=insert({kind:"slide",transition:{kind:"smartMove",ms:400}});
const pose={apart:0,parts:[{on:"Rotor",offset:[0,0,36]}]};
insert({kind:"block",block:"figure",parent:slide,studio:{materials},parts,pose,highlight:"Rotor"});
```

## Cut holes and pockets

A `boolean` takes 2 to 64 closed `shapes`. `op:"subtract"` cuts from the first, `union` joins, `intersect` keeps overlap. Nest 4 deep. Each takes `scale,rotate,at`. Drill past both walls. Allow 60,000 input triangles per boolean. Parts share work limits. Try 24 segments, 12 for spheres.

```
const slide=insert({kind:"slide"});
const hole=(x,y)=>({kind:"cylinder",radius:3,height:20,segments:24,at:[x,y,0]});
const shape={kind:"boolean",op:"subtract",shapes:[
  {kind:"box",size:[60,40,10],bevel:1},
  {kind:"box",size:[30,16,6],at:[0,0,5]},
  hole(-22,-12),hole(-22,12),hole(22,-12),hole(22,12),
  {...hole(0,0),radius:2,height:70,rotate:[0,90,0],at:[0,0,-1]}
]};
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Al",finish:"aluminum"}]},
  parts:[{name:"Plate",material:"Al",shape}]});
```

## Print on a part

`print` takes up to 48 lines per part, 160 per scene. Give `text` (1 to 64 basic Latin characters), cap height `size`, local centre `at` and `facing` (±x, ±y or ±z). For `wrap` x, y or z put `at` on that axis. Optional `turn` in degrees, hex `color` or ink `material`. Use Geist (default, supports `bold:true`), Source Serif 4 or Source Code Pro. Check `findings` for substitutions. On +z place hour h at [-r*sin(30h°), r*cos(30h°), z].

```
const slide=insert({kind:"slide"});
insert({kind:"block",block:"figure",parent:slide,camera:{azimuth:-80,elevation:14},
  studio:{materials:[{name:"Cream",color:"#efe6d2",roughness:0.7}]},
  parts:[{name:"Bottle",material:"Cream",shape:{kind:"lathe",segments:96,profile:[[0,0],[0,12],[26,12],[34,6],[40,5]]},
    print:[{text:"Cold Brew",font:"Source Serif 4",size:3,at:[0,0,14],facing:"-y",wrap:"z",color:"#1f2a24"}]}]});
```

## Frame and check

In `groups` give each `group` its removal offset `apart` at `pose.apart` 1.

Camera `azimuth` 40 looks from +x+y, 125 from -x+y. `elevation` runs 10 to 80, usually 30, 45 for a dial.

1. Check `findings({kind:"block",block:"figure",...figure})`.
2. After the cover, add a slide with the claim in a `textStyle:"title"` text. Omit figure `title` and `box` to fill the free body.
3. Add `pins:[{on:partName,label}]` for three to seven visible parts.
4. Check `findings({target:slide})` and `screenshot({target:slide})` for joints, labels and focus.

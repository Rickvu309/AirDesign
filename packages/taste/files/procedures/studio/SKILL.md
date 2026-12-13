---
name: studio
description: "Run this to render realistic 3D products and detailed components with materials, light and a camera."
---

# Studio

The realistic mode of the `figure` block. Read `figure` for technical figures and the note each refusal holds.

## Draw a detailed component

Use one unit and a drawing for exact dimensions. Flag illustrative details. Start with the silhouette, then add bores, seams, bevels and fasteners. Vary finishes where parts touch. Round trig with `Math.abs(x) < 1e-12 ? 0 : x`. Only technical figures need a lit part.

Omit the cage and seals to show the balls.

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

- Each part needs a unique `name`, a `material` name and a `shape`. Give materials a `name` and a `pattern`, six-digit hex `color` or `finish` (steel, chrome, aluminum, copper, brass, rubber, plastic, enamel or glass). Tune `metalness`, `roughness`, `coat` and `transmission` (0 to 1). Only the nearest glass surface shows. Place solids behind it. `emission` (0 to 8) brightens only the surface.
- `studio.light` points toward the source [right,down,toward viewer]. Try `exposure` 0.1 to 4 and `ground` 0 to 1 for a soft shadow under the lowest point.
- Parts cast shadows on each other and the ground. Glass casts a faint shadow. Set `studio.shadows` with `softness` (0 sharp to 1 soft, default 0.4), `occlusion` (0 to 1, default 1) for darker creases and `radius` for its reach in model units (default about a third of the model). Try `shadows:{softness:0.8,occlusion:0.5}` for even light.
- Add `grain:{kind:"turned",pitch:0.24,strength:0.45}` to a material. `kind:"brushed"` draws along local x.
- Try `{name:"Walnut",pattern:{kind:"wood",pitch:1.5}}`. Choose wood, stone, marble, carbon (fiber weave), knurl, grille, fabric, leather, frosted, sandblasted or galvanized. Override a pattern’s finish with `finish` or material values.
- Patterns follow the part. Set local `pitch` (0.01 to 5,000), `strength` for color variation and `bump` for relief (both 0 to 1). All default to 1. Try 12 to 20 repeats per face, fewer for marble. Grille holes are shaded. For openings use an extrude with holes.
- Local z points up. Center a `box` with `size:[w,d,h]` or a `cylinder` with `radius,height` and optional `bore`. Round edges with `bevel` or flatten box edges with `chamfer`. Use `radius` for a `sphere`, `radius,tube` for a `torus`. A `lathe` spins a closed [z,radius] `profile`. A `tube` follows `points` with a `radius`. Set `smooth:false` for straight spans. Round shapes take 8 to 128 `segments`.
- A `loft` joins 2 to 64 oval `sections` at z values rising by at least 0.01. Give [z,rx,ry], [z,rx,ry,cx,cy] or [z,rx,ry,cx,cy,twistDegrees]. Change twist by at most 90° per step. Raise `power` from 2 to 8 for rounded boxes.
- An `extrude` lifts an `outline` of [x,y] by `height`. Keep `holes:[{center:[0,0],radius:3,segments:24},{outline:[[6,0],[8,0],[8,2],[6,2]]}]` apart and inside. Allow 768 points over 64 holes. Add `bevel` or `chamfer` to soften its top and bottom edges, under half its thinnest wall.
- On a cylinder, sphere, torus or lathe, `sweep` keeps 1 to 360 degrees counterclockwise from local +x. For a spring use `{kind:"helix",radius:4,tube:0.35,height:12,turns:10,segments:24}`. Space turns a wire diameter apart.
- `wall` hollows a `tube` or `lathe`. Keep tube `radius` below the bend radius, as in `{kind:"tube",points:[[0,0,0],[3,0,2],[5,0,5]],radius:0.6,wall:0.12}`. Trace only the outer lathe profile. Start on the axis to close the base.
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

Subdivide a quad cage for a soft shell. Creases keep the base flat.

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

Keep `studio`, `parts` and `groups`. Vary `camera`, `pose`, `highlight` or `pins`. Add one slide per call. Smart Move crossfades poses in present mode and guest links. Exports keep each pose.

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

Give a `boolean` 2 to 64 closed `shapes`. `op:"subtract"` cuts the rest from the first, `union` joins them and `intersect` keeps their overlap. Nest 4 deep. Each takes `scale`, `rotate` and `at`. Extend drills beyond both walls. Limit each to 60,000 input triangles. Parts share a work budget. Try 24 segments, 12 for spheres.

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

A part's `print` lists up to 48 lines of text on its surface, 160 across the scene. Each turns and hides with the part.

- `text` is 1 to 64 characters. Use basic Latin letters, digits, punctuation and symbols such as ° or ±. `size` is the capital height and `at` the centre, both in the part's own units.
- `facing` +x, -x, +y, -y, +z or -z names the printed side. Text reads upright from that side, top toward +z, or +y on a z face.
- `wrap` x, y or z wraps a label round that axis, for a bottle or ring. Put `at` on the axis at the label's height.
- `turn` rotates it in degrees. `font` is Geist (default), Source Serif 4 or Source Code Pro. `bold:true` works in Geist. Other catalog fonts fall back to one of these three. Check `findings` for the match.
- Give a six-digit hex `color` for matte ink or `material` for a studio material such as foil.
- Seen from above, clockwise runs from +y toward -x. Put hour h at [-r*sin(30h°), r*cos(30h°)].

```
const slide = insert({kind:"slide"});
const materials = [{name:"Amber",finish:"glass",color:"#d08a3c"},{name:"Paper",color:"#efe6d2",roughness:0.75}];
insert({kind:"block",block:"figure",parent:slide,studio:{materials,ground:0.5},
  camera:{azimuth:-80,elevation:14},parts:[
    {name:"Bottle",material:"Amber",shape:{kind:"lathe",segments:96,profile:[[0,0],[0,12],[26,12],[34,6],[40,5]]}},
    {name:"Label",material:"Paper",at:[0,0,14],shape:{kind:"cylinder",radius:12.1,height:14,segments:96},
      print:[{text:"Cold Brew",font:"Source Serif 4",size:3,at:[0,0,1],facing:"-y",wrap:"z",color:"#1f2a24"}]}
  ]});
```

## Frame and check

List each `group` in `groups` with the offset `apart` it travels at `pose.apart` 1, in its real direction of removal. Change `pose`, `camera` or `highlight` across slides.

Camera `azimuth` 40 looks from +x+y, 125 from -x+y. `elevation` runs 10 to 80, usually 30, 45 for a dial.

1. Check `findings({ kind: 'block', block: 'figure', ...figure })`.
2. After the cover, insert a slide with the claim in a text with `textStyle: 'title'`. Give the figure no `title` or `box`. It takes as much of the body as is free.
3. Add `pins: [{ on: partName, label }]` for three to seven visible parts.
4. Check `findings({ target: slide })` and `screenshot({ target: slide })`. Verify joints, label targets and the focus of the drawing.

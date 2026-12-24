---
name: studio
description: "Run this to render realistic 3D products and detailed components with materials, light and a camera."
---

# Studio

See `figure` for technical drawings. Read topics with `airdesign_read_skill({ name })`.

- `studio-shapes`: boxes, cylinders, lathes, tubes, lofts, extrudes, sweeps, springs and hollow walls.
- `studio-furniture`: sofas, tables, beds, curtains, lamps and plants.
- `studio-fixtures`: a kitchen, appliances, bathroom, windows, doors, stairs and altar cabinet.
- `studio-forms`: subdivided meshes, sculpted forms and terrain.
- `studio-machined`: gears, chains, belts, threads, fasteners, holes and pockets.
- `studio-materials`: finishes, patterns, grain and printed text.
- `studio-light`: light direction, exposure, shadows, presets, panels, and sun and lamps in a room.
- `studio-explain`: exploded groups, poses across slides, dimensions, section cuts and eye-level rooms.
- `products`: sixteen launch products.
- `mechanisms`: gears, engines, pumps, brakes, steering, joints, cams, clocks and locks.
- `construction`: a steel end plate and a timber frame wall.

## Reach a figure worth shipping

Rename Shell to the cover and Tooth to the part readers should recognise. The bearing only shows fields.

1. Start with the closest `study`, `products`, `mechanisms` or `construction` recipe. For wall elevations or joinery use `archetype-elevation`. Otherwise run `archetype-cutaway` (cased machine), `archetype-exploded` (a product in layers), `archetype-linkage` (pinned arms and rams), `archetype-process` (stations), `archetype-landform`, `archetype-layers` (living layers), `archetype-branching` (branching tubes), `small-room` (wet or up to 10 m²), `archetype-room` (larger room or cutaway), `home` (a home), `archetype-loft` (a loft or double-height room) or `archetype-house` (a house section).
2. Frame the action. Cut through each shell with `sweep` under 360, or `{kind:"boolean",op:"subtract",shapes:[shell,{kind:"box",size:[80,40,80],at:[40,0,0]}]}` on a loft or sculpt. Enlarge the decisive part with `scale`.
3. Give each part its distinguishing detail before its finish: gear `teeth`, a spout or vessel `{kind:"tube",points:[[0,0,0],[0,0,16],[14,0,24]],radius:3.5,wall:0.5}`, folds, or chloroplast spheres. Then set `finish`, `grain` or `pattern`. A word on a product is `print:[{text:"1.7 L",size:3.5,at:[0,0,12],facing:"+y"}]`.
4. After each insert read `problems` and apply each `note`.
5. Check labels at slide size: `screenshot` the slide and move a leader that misses its part or crosses another.

```
const slide=get().slides[0];
const {parts}=get({target}).origin.props;
const opened=parts.map(p=>p.name==="Shell"?{...p,shape:{...p.shape,sweep:220}}:p);
const detailed=opened.map(p=>p.name==="Tooth"?{...p,shape:{kind:"gear",module:1.5,teeth:16,width:6,bore:3}}:p);
update({target,props:{camera:{azimuth:24,elevation:16},parts:detailed,pins:[{on:"Tooth",label:"Meshing teeth"}]}});
screenshot({target:slide});
[...get().problems,...findings({target:slide}).findings].map(p=>p.note)
```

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

- Give parts a unique `name`, `material` and `shape`. Materials need a `name` and `pattern`, hex `color` (6 digits) or `finish` (steel, chrome, aluminum, copper, brass, rubber, plastic, enamel, glass, ghost, wood, stone).
- Apply `scale`, `rotate` (x,y,z degrees), then `at`. `repeat:{count,turn,center,step}` rotates around world z at `center` and adds `step`. Count includes the first.
- `highlight` mutes all but one part or group. Stay under 65,536 bytes, with up to 200 parts, 64 materials and 120,000 triangles.

Edit by figure id in one call.

```
const {parts} = get({target}).origin.props;
update({target, props:{parts:parts.map(p => p.name === "Outer race" ? {...p, rotate:[0,0,80], shape:{...p.shape, sweep:270}} : p)}});
```

## Frame and check

Camera `azimuth` 40 looks from +x+y, 125 from -x+y. `elevation` runs 0 (true elevation) to 90 (true plan), usually 30, 45 for a dial.

For a close-up add `lens` (12 to 400), `target`, `zoom` (0.1 to 10) and `aperture` (1 to 32, needs `lens`) with `focus`.

```
update({target, props:{camera:{azimuth:35,elevation:42,lens:85,target:"Balls",aperture:4,focus:"Balls"}}});
```

1. Check `findings({kind:"block",block:"figure",...figure})`.
{{deck}}
2. After the cover, add a slide with the claim in a `textStyle:"title"` text. Omit figure `title` and `box` to fill the free body.
{{page}}
2. Place it as steps 2 and 3 of `figure` say for a page: one page, a `box` inside it, a smooth outline and no slide or title.
{{end}}
{{deck}}
3. Add `pins:[{on:partName,label}]` for three to seven visible parts.
{{end}}
4. Check `findings({target:slide})` and `screenshot({target:slide})` for joints, labels and focus.

`figure-floating`: a part touches nothing. `figure-buried`: it hides in an opaque part. `figure-poking`: it pokes out of its holder. `figure-arrow-buried`: an arrow head is buried. `drawing-small`: advice when drawings fill under 45% of the body. `figure-pin-off`: a dot hides its part. `figure-view-blocked`: a plant or lamp fills the view.

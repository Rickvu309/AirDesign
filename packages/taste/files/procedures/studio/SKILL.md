---
name: studio
description: "Run this to render realistic 3D products and detailed components with materials, light and a camera."
---

# Studio

See `figure` for technical drawings. Read a topic with `airdesign_read_skill({ name })` before you use its fields:

- `studio-shapes`: boxes, cylinders, lathes, tubes, lofts, extrudes, sweeps, springs and hollow walls, with a glass bottle.
- `studio-forms`: subdivided meshes, sculpted organic forms and terrain for landforms.
- `studio-machined`: gears of every form, chains, belts, threads, fasteners, holes and pockets.
- `studio-materials`: finishes, patterns, grain and printed text.
- `studio-light`: light direction, exposure, shadows, environment presets and light panels.
- `studio-explain`: exploded groups, poses across slides, dimensions and section cuts.
- `products`: sixteen launch products.
- `mechanisms`: gears, engines, pumps, brakes, steering, joints, cams, clocks and locks.
- `construction`: a steel end plate connection and a timber frame wall.

## Reach a figure worth shipping

Do these steps in order. Rename Shell to the shell that hides the action, and Tooth to the part a reader must recognise with no label. The bearing below is a field sample: do not start a slide from it.

1. Start from the closest recipe on `study` (a lesson), `products` (a launch slide), `mechanisms` (a working machine) or `construction` (a building detail). Run its script and keep its shapes. No recipe for your subject? Run the archetype for its structure: `archetype-cutaway` (a machine in a casing), `archetype-exploded` (a product in layers), `archetype-process` (stations a flow passes through) or `archetype-landform` (a landform).
2. Choose the view around what the reader must see. Cut through every shell: `sweep` under 360, or `{kind:"boolean",op:"subtract",shapes:[shell,{kind:"box",size:[80,40,80],at:[40,0,0]}]}` on a loft or sculpt. Enlarge the decisive part with `scale`. Omit figure `title` and `box`.
3. Give each part its distinguishing detail before its finish: gear `teeth`, a spout or vessel `{kind:"tube",points:[[0,0,0],[0,0,16],[14,0,24]],radius:3.5,wall:0.5}`, folds, or chloroplast spheres. Then set `finish`, `grain` or `pattern`. A word on a product is `print:[{text:"1.7 L",size:3.5,at:[0,0,12],facing:"+y"}]`.
4. After every insert, read `problems` and apply each `note` before the next insert.
5. Check labels at slide size. Pin three to seven visible parts, `screenshot` the slide, and move a leader that misses its part or crosses another.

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

Camera `azimuth` 40 looks from +x+y, 125 from -x+y. `elevation` runs 10 to 80, usually 30, 45 for a dial.

For a close-up add `lens` (12 to 400), `target`, `zoom` (0.1 to 10) and `aperture` (1 to 32, needs `lens`) with `focus`.

```
update({target, props:{camera:{azimuth:35,elevation:42,lens:85,target:"Balls",aperture:4,focus:"Balls"}}});
```

1. Check `findings({kind:"block",block:"figure",...figure})`.
2. After the cover, add a slide with the claim in a `textStyle:"title"` text. Omit figure `title` and `box` to fill the free body.
3. Add `pins:[{on:partName,label}]` for three to seven visible parts.
4. Check `findings({target:slide})` and `screenshot({target:slide})` for joints, labels and focus.

Figure findings come first in `problems`. Read them after each insert and apply the move each one names before anything else. `figure-floating`: a part touches nothing, or hangs loose inside glass. `figure-buried`: a part hides inside an opaque one. `figure-poking`: a part's end pokes out through the part it sits in. `figure-arrow-buried`: an arrow's head ends inside an opaque part. `figure-small`: the model covers under 3% of the slide. `figure-pin-off`: a pin's dot hides its part, or a part behind glass shows through it.

No living-thing recipe? Stacked layers `archetype-layers`. Branching tubes `archetype-branching`.

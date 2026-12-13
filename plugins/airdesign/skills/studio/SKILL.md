---
name: studio
description: "Run this to render realistic 3D products and detailed components with materials, light and a camera."
---

# Studio

See `figure` for technical drawings. Try `study` models. Read a topic with `airdesign_read_skill({ name })` before you use its fields:

- `studio-shapes`: boxes, cylinders, lathes, tubes, lofts, extrudes, sweeps, springs and hollow walls, with a glass bottle.
- `studio-forms`: subdivided meshes and sculpted organic forms.
- `studio-machined`: spur, bevel, ring and rack gears, threads, fasteners, holes and pockets.
- `studio-materials`: finishes, patterns, grain and printed text.
- `studio-light`: light direction, exposure, shadows, environment presets and light panels.
- `studio-explain`: exploded groups and poses across slides.
- `products`: a camera, a watch, a phone, earbuds, a shoe, a chair, an espresso machine and a desk lamp.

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

- Give parts a unique `name`, `material` and `shape`. Materials need a `name` and `pattern`, hex `color` (6 digits) or `finish` (steel, chrome, aluminum, copper, brass, rubber, plastic, enamel, glass).
- Apply `scale`, `rotate` (x,y,z degrees), then `at`. `repeat:{count,turn,center,step}` rotates around world z at `center` and adds `step`. Count includes the first.
- `highlight` mutes all but one part or group. Stay under 65,536 bytes, with up to 200 parts, 64 materials and 120,000 triangles.

Edit by figure id in one call.

```
const {parts} = get({target}).origin.props;
update({target, props:{parts:parts.map(p => p.name === "Outer race" ? {...p, rotate:[0,0,80], shape:{...p.shape, sweep:270}} : p)}});
```

## Frame and check

Camera `azimuth` 40 looks from +x+y, 125 from -x+y. `elevation` runs 10 to 80, usually 30, 45 for a dial.

1. Check `findings({kind:"block",block:"figure",...figure})`.
2. After the cover, add a slide with the claim in a `textStyle:"title"` text. Omit figure `title` and `box` to fill the free body.
3. Add `pins:[{on:partName,label}]` for three to seven visible parts.
4. Check `findings({target:slide})` and `screenshot({target:slide})` for joints, labels and focus.

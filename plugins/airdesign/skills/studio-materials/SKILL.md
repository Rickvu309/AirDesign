---
name: studio-materials
description: "Run this to give studio parts finishes, patterns, grain and printed text."
---

# Studio materials

These notes extend `studio`. Read that first.

## Materials

Give parts a unique `name`, `material` and `shape`. Materials need a `name` and `pattern`, hex `color` (6 digits) or `finish` (steel, chrome, aluminum, copper, brass, rubber, plastic, enamel, glass, ghost, wood, stone). A finish brings its surface: machined metal, moulded plastic, matte rubber, wood grain, stone, or a ghost shell. `grain` or `pattern` replaces that surface. `finish:"ghost"` draws a faint tinted shell with a crisp outline and no refraction, so parts inside stay readable. Set `ghost` from 0 to 1 for a stronger shell. When a pinned part is hidden, `problems` names `ghost` on the parts in front, before glass or a cut.

- Tune `metalness`, `roughness`, `coat`, `transmission` (0 to 1). Only the nearest glass shows. Put solids behind it. `emission` (0 to 8) brightens the surface alone.
- Try `grain:{kind:"turned",pitch:0.24,strength:0.45}` on materials. `kind:"brushed"` draws along local x.
- Try `{name:"Walnut",pattern:{kind:"wood",pitch:1.5}}`. Choose wood, stone, marble, carbon (fiber weave), knurl, grille, fabric, leather, frosted, sandblasted or galvanized. Override a pattern’s finish with `finish` or material values.
- Set local `pitch` (0.01 to 5,000), `strength` for color variation and `bump` for relief (both 0 to 1). All default to 1. Try 12 to 20 repeats. Grille holes are shaded. For openings use an extrude with holes.

```
const slide=insert({kind:"slide"});
insert({kind:"block",block:"figure",parent:slide,camera:{azimuth:28,elevation:18},
  studio:{materials:[{name:"Body",finish:"ghost",color:"#d5dde6"},{name:"Cell",finish:"plastic",color:"#d7a441"}]},
  parts:[
    {name:"Case",material:"Body",shape:{kind:"cylinder",radius:14,height:70,segments:48}},
    {name:"Battery",material:"Cell",shape:{kind:"cylinder",radius:8,height:40,segments:24},at:[0,0,8]}
  ]});
```

## Print on a part

`print` holds up to 48 lines per part, 160 per scene. Give `text` (1 to 64 basic Latin characters), cap height `size`, local centre `at` and `facing` (±x, ±y or ±z). For `wrap` x, y or z put `at` on that axis. Optional `turn` in degrees, hex `color` or ink `material`. Use Geist (default, supports `bold:true`), Source Serif 4 or Source Code Pro. Check `findings` for substitutions.

```
const slide=insert({kind:"slide"});
insert({kind:"block",block:"figure",parent:slide,camera:{azimuth:-80,elevation:14},
  studio:{materials:[{name:"Cream",color:"#efe6d2",roughness:0.7}]},
  parts:[{name:"Bottle",material:"Cream",shape:{kind:"lathe",segments:96,profile:[[0,0],[0,12],[26,12],[34,6],[40,5]]},
    print:[{text:"Cold Brew",font:"Source Serif 4",size:3,at:[0,0,14],facing:"-y",wrap:"z",color:"#1f2a24"}]}]});
```

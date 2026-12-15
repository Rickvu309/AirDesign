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
- Try `{name:"Walnut",pattern:{kind:"wood",pitch:15}}` in centimetres. Choose wood, planks, tile, zellige, concrete, terrazzo, quartz, fluted, reeded, stone, marble, carbon (fiber weave), knurl, grille, fabric, leather, frosted, sandblasted or galvanized. Override a pattern’s finish with `finish` or material values.
- Set `pitch` (0.01 to 5,000) to the real size of one feature in your scene's unit, so a 4 m floor and a 20 cm sample both read. `strength` sets color variation and `bump` relief (both 0 to 1). All default to 1. Grille holes are shaded. For openings use an extrude with holes.

```
const slide=insert({kind:"slide"});
insert({kind:"block",block:"figure",parent:slide,camera:{azimuth:28,elevation:18},
  studio:{materials:[{name:"Body",finish:"ghost",color:"#d5dde6"},{name:"Cell",finish:"plastic",color:"#d7a441"}]},
  parts:[
    {name:"Case",material:"Body",shape:{kind:"cylinder",radius:14,height:70,segments:48}},
    {name:"Battery",material:"Cell",shape:{kind:"cylinder",radius:8,height:40,segments:24},at:[0,0,8]}
  ]});
```

## Interior finishes

Sizes are in centimetres; convert them to your unit.

- `wood`: one board's fine grain for joinery, slats and tops. `pitch` is the board width, about 15.
- `planks`: a wood floor with seams and a tone per board. `pitch` is the board width, about 18. `laying` is `bond` (default), `grid` or `herringbone`.
- `tile`: glazed tiles with grout. `pitch` is the tile side: 7.5 for subway, 30 to 60 for floors. `laying` is `grid` (default), `bond` (2:1 bricks) or `herringbone`.
- `concrete`: cloudy cement with pinholes. `pitch` is the cloud size, about 60.
- `terrazzo`: dense chips of mixed tone. `pitch` is the chip spacing, about 2.
- `quartz`: fine even speckle, about 1. `marble` is for veined stone only.
- `zellige`: handmade glazed tile. Each tile has its own tone and tilt, a glossy wavy glaze and thin grout. `pitch` is the tile side, about 10. `laying` as for tile.
- `fluted` and `reeded`: patterned glass whose ribs bend and smear what stands behind. `pitch` is the rib width, about 2.5 for fluted and 1 for reeded. Ribs run along the part's z, so stand the pane upright with solids behind it.
- `fabric`: `pitch` is the thread, about 0.3 for linen and 1 for a rug or boucle. Far away the weave becomes yarn tone.
- For a finish board, lay samples 1 to 2 thick on a backing board, lit from one side, as `finish-board` shows.

```
const slide=insert({kind:"slide"});
const finish=[["Oak floor",{kind:"planks",pitch:18},"#c49a6c"],["Subway tile",{kind:"tile",pitch:7.5,laying:"bond"},"#e4e8e4"],["Zellige",{kind:"zellige",pitch:10},"#5f8f86"],["Walnut",{kind:"wood",pitch:15},"#6b4426"],["Concrete",{kind:"concrete",pitch:60},"#9a958e"],["Terrazzo",{kind:"terrazzo",pitch:2},"#ece6dc"],["Quartz",{kind:"quartz",pitch:1},"#efece6"],["Fluted glass",{kind:"fluted",pitch:2.5}]];
const parts=finish.map(([name],i)=>({name,material:name,shape:{kind:"box",size:[30,30,1.5],bevel:0.3},at:[(i%4)*36,-Math.floor(i/4)*36,0.75]}));
parts.push({name:"Board",material:"Board",shape:{kind:"box",size:[150,78,1]},at:[54,-18,-0.5]});
insert({kind:"block",block:"figure",parent:slide,camera:{azimuth:-90,elevation:90},
  studio:{materials:[...finish.map(([name,pattern,color])=>({name,pattern,color})),{name:"Board",color:"#e6e0d5",roughness:0.95}],light:[-0.55,-0.7,0.7]},parts});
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

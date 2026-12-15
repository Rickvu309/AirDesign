---
name: studio-light
description: "Run when lighting a studio figure: environment presets, turning the room, coloured light panels, and real sun and lamp light in a home interior."
---

# Light a studio figure

These notes extend `studio`. Read that first.

## Light and shadows

- `studio.light` points to the source [right,down,toward viewer]. Set `exposure` 0.1 to 4 and `ground` 0 to 1 for a soft floor shadow.
- In `studio.shadows`, `softness` blurs edges (0 to 1, default 0.4). `occlusion` darkens creases (0 to 1, default 1) within `radius` model units (about a third of the model by default). Glass casts faint shadows.

## Environment

- `studio.environment` shapes reflections and fill light. Choose `preset:"softbox"` (default) for polished products, `"dark"` for bright rims on a dark room, `"daylight"` for broad window light or `"technical"` for even light on small parts.
- `rotation` turns the room and its main light, in degrees from -360 to 360 (default 0). Positive turns move a front light to the right. `intensity` scales the room from 0 to 8 (default 1).
- Add up to four fixed panels in `lights`. Each needs a nonzero `direction` like `studio.light`, a six-digit hex `color`, `intensity` from 0 to 8 and `size` from 0.01 to 1. Larger panels give wider, softer reflections. Room `intensity:0` leaves only your panels and emitting materials. `exposure` scales both.
- Metals reflect the room by roughness and glass reflects it at grazing angles, so turn the room until a highlight runs along the edge you want to show.

```
const slide = insert({kind:"slide"});
const materials = [{name:"Ice",finish:"glass",color:"#abdfee"},{name:"Gold",finish:"brass"}];
const body = {kind:"loft",power:4,sections:[[0,13,8],[1,14,9],[29,14,9],[33,13,8],[38,5,5],[41,5,5]]};
const environment = {preset:"dark",rotation:25,intensity:1.25,
  lights:[{direction:[1,-0.4,0.8],color:"#f2a900",intensity:4,size:0.32}]};
insert({kind:"block",block:"figure",parent:slide,studio:{materials,ground:0.5,environment},
  camera:{azimuth:65,elevation:18},parts:[
    {name:"Bottle",material:"Ice",shape:body},
    {name:"Cap",material:"Gold",at:[0,0,47],shape:{kind:"cylinder",radius:6,height:12,bevel:0.6}}
  ]});
```

## Light a room

For a home interior, add `studio.room` and the print lights the room the way a real one is lit. Sun comes through the windows, the sky comes in through every opening, lamps light what is around them, and light bounces off the walls, floor and ceiling. Shadows stay soft.

- `sun` points from the room toward the sun in model axes, with z up, such as `[-0.6, 0.2, 0.6]` for afternoon sun through a west window. Leave it out for an overcast day. `sky` sets the daylight from 0 (night) to 4 (default 1).
- A material with `emission` is a lamp and lights the room. Use 0.4 to 1 for a shade. Glass lets the sun through.
- A part with `seen:false` blocks the light but is not drawn. In a dollhouse, keep the cut walls low and add the full walls and the ceiling with `seen:false`, so the room stays lit only through its windows.
- Exposure sets itself, and `studio.exposure` still scales it. While someone turns the figure, the preview uses the studio light. The print takes a few seconds.

```
const slide = insert({kind:"slide"});
const box = (name, material, at, size, more) => ({name, material, at, shape:{kind:"box", size, bevel:0}, ...more});
const materials = [
  {name:"Plaster", color:"#f2ece2", roughness:0.9},
  {name:"Oak", color:"#b99473", roughness:0.6},
  {name:"Linen", color:"#d6c5ad", roughness:0.95},
  {name:"Glass", finish:"glass"},
  {name:"Paper", color:"#fff2db", emission:0.6}
];
const parts = [
  box("Floor", "Oak", [0,0,-2], [400,400,4]),
  box("Back wall", "Plaster", [0,205,130], [420,10,260]),
  box("Right wall", "Plaster", [205,0,130], [10,420,260]),
  box("Left wall", "Plaster", [-205,-120,130], [10,180,260]),
  box("Left pier", "Plaster", [-205,150,130], [10,120,260]),
  box("Sill", "Plaster", [-205,30,25], [10,120,50]),
  box("Head", "Plaster", [-205,30,245], [10,120,30]),
  box("Window", "Glass", [-205,30,140], [1,120,180]),
  box("Ceiling", "Plaster", [0,0,265], [420,420,10]),
  box("Front wall", "Plaster", [0,-205,130], [420,10,260], {seen:false}),
  box("Sofa", "Linen", [60,160,22], [210,80,44]),
  box("Sofa back", "Linen", [60,192,60], [210,18,40]),
  {name:"Pendant", material:"Paper", at:[40,40,180], shape:{kind:"sphere", radius:22}}
];
insert({kind:"block", block:"figure", parent:slide, parts,
  camera:{eye:[150,-160,140], azimuth:-45, elevation:5, lens:24},
  studio:{materials, room:{sun:[-0.6,0.2,0.6]}}});
```

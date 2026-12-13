---
name: studio-light
description: "Run when lighting a studio figure: environment presets, turning the room and coloured light panels."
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

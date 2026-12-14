---
name: studio-shapes
description: "Run this to shape studio parts: boxes, cylinders, lathes, tubes, lofts, extrudes, sweeps, springs and hollow walls."
---

# Studio shapes

These notes extend `studio`. Read that first.

- The world is right-handed with z up: face a front toward -y, and `azimuth` -90 shows it with +x on the right.
- Local z points up. Center a `box` with `size:[w,d,h]` or a `cylinder` with `radius,height` and optional `bore`. Leave `bevel` unset and each sharp edge rounds by a small radius taken from the part: a thin plate stays nearly crisp, a large body catches a highlight. Set `bevel` to 0 for a knife edge. A number is that exact radius. `chamfer` still flattens a box or an extrude. A `lathe` takes `bevel` on the corners of its profile. A boolean rounds the edges of its parts when that still fits the triangle budget. Use `radius` for a `sphere`, `radius,tube` for a `torus`. A `lathe` spins a closed [z,radius] `profile`. A `tube` follows `points` with a `radius`. Set `smooth:false` for straight spans. Give round shapes 8 to 128 `segments`.
- A `loft` joins 2 to 64 oval `sections` rising ≥0.01 per step. Give [z,rx,ry], optionally adding cx,cy then twist in degrees (≤90° change per step). Raise `power` from 2 to 8 for rounded boxes.
- An `extrude` centres an [x,y] `outline` on local z across `height`, like a box. Keep `holes:[{center:[0,0],radius:3,segments:24},{outline:[[6,0],[8,0],[8,2],[6,2]]}]` separate and inside (64 holes, 768 points total). Keep `bevel` or `chamfer` below half the thinnest wall.
- On a cylinder, sphere, torus or lathe, `sweep` keeps 1 to 360 degrees counterclockwise from local +x. Try `{kind:"helix",radius:4,tube:0.35,height:12,turns:10,segments:24}`. Space turns a wire diameter apart.
- `wall` hollows a `tube` or `lathe`. Keep tube `radius` below the bend radius, as in `{kind:"tube",points:[[0,0,0],[3,0,2],[5,0,5]],radius:0.6,wall:0.12}`. Trace only the outer lathe profile. Start on the axis to close the base.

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

## A housing with the edge left unset

```
const slide = insert({kind:"slide"});
insert({kind:"block",block:"figure",parent:slide,camera:{azimuth:40,elevation:25},parts:[
  {name:"Housing",shape:{kind:"box",size:[40,24,16]}},
  {name:"Plate",shape:{kind:"box",size:[30,20,0.4]}},
  {name:"Knife",shape:{kind:"box",size:[8,8,8],bevel:0}}
]});
```

## Import a model

`importModel({data,up,bytes})` reads a base64 .glb, .gltf, .stl or .obj (about 75 KB fits in a script) and answers `{studio,parts,notes}`. `notes` say what was scaled, merged or simplified. Set `up:"z"` for a Z-up file and `bytes` (4,000 to 60,000) to cap its share of the scene. Edit the parts like any other.

```
const slide=insert({kind:"slide"});
const model=importModel({data:"byBXZWRnZQp2IDAgMCAwCnYgNCAwIDAKdiAwIDQgMAp2IDAgMCA0CmYgMSAzIDIKZiAxIDIgNApmIDEgNCAzCmYgMiAzIDQK"});
insert({kind:"block",block:"figure",parent:slide,camera:{azimuth:40,elevation:25},studio:model.studio,parts:model.parts});
```

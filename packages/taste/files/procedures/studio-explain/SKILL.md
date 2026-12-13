---
name: studio-explain
description: "Run this to explain a studio figure across slides with exploded groups, poses and Smart Move."
---

# Studio explain

These notes extend `studio`. Read that first.

## Explain across slides

In `groups` give each `group` its removal offset `apart` at `pose.apart` 1.

Reuse `studio`, `parts`, `groups`. Vary `camera`, `pose`, `highlight` or `pins`. One slide per call. Smart Move crossfades poses in present mode and guest links. Exports keep each pose.

Set `pose.apart` from 0 to 1. In `pose.parts`, name a part or group with `on`. Give `offset` and `about` as [x,y,z] within ±5000. Give `turn` as [x,y,z] degrees within ±360 around `about` or the mean part position.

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

## Pin a point

Give a pin `at:[x,y,z]` to set its dot on that point of the part, in the shape's own units before `scale`, `rotate` and the part's `at`. The dot follows the camera, `apart` and poses. A point hidden at this angle falls back to the usual spot, and `problems` names the nearest point that shows.

```
const materials=[{name:"steel",finish:"steel"}];
const parts=[{name:"Stator",material:"steel",shape:{kind:"cylinder",radius:20,bore:12,height:30,segments:64}}];
const slide=insert({kind:"slide"});
insert({kind:"block",block:"figure",parent:slide,studio:{materials},parts,pins:[{on:"Stator",label:"Top face",at:[16,0,15]}]});
```

## Dimension and cut

`studio.dimensions` holds up to 8 marks. Each end is `{on:part,at:[x,y,z]}` in that part's own coordinates. Give `from`, `to` and the measured `value` (0 to 1,000,000), with `unit` (1 to 4 letters, like mm) and optional `symbol` "diameter" or "radius". Add a `vertex` end for an angle (0 to 360, in °). `offset` moves a line out, in model units.

`studio.section` cuts through `at` (default [0,0,0]). `toward` points into the half it removes. Cut faces are closed and hatched. `whole` lists parts or groups left uncut. Large cut faces render slowly, so keep solid parts whole.

```
const slide=insert({kind:"slide"});
const materials=["steel","brass"].map(finish=>({name:finish,finish}));
const parts=[
  {name:"Sleeve",material:"steel",shape:{kind:"cylinder",radius:20,bore:17,height:16,segments:48}},
  {name:"Shaft",material:"brass",shape:{kind:"cylinder",radius:6,height:30,segments:32}}
];
const dimensions=[{from:{on:"Sleeve",at:[0,-20,8]},to:{on:"Sleeve",at:[0,20,8]},value:40,unit:"mm",symbol:"diameter"}];
insert({kind:"block",block:"figure",parent:slide,camera:{azimuth:30,elevation:25},parts,
  studio:{materials,dimensions,section:{toward:[1,0,0],whole:["Shaft"]}}});
```

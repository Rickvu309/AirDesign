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

`studio.section` cuts through `at` (default [0,0,0]). `toward` points into the half it removes. Cut faces close in each part's own flat colour. `whole` lists parts or groups left uncut.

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

## Show flow and turning

A shape `{kind:"arrow",points,radius}` runs a smooth shaft through `points` to a cone head at the last point. `head` is its length (default 6 times `radius`). `both:true` puts a head on each end. Give `arc:[radius,degrees]` instead of `points` for a turn around the shape's z axis, counterclockwise from +x; `rotate` the part to aim the axis. Arrows may float clear of the model. Give them a bright material no other part uses, and draw the path the title claims: blood, oil, current, load or speed.

```
const materials=[{name:"steel",finish:"steel"},{name:"flow",color:"#e0452b",roughness:0.4}];
const parts=[
  {name:"Shaft",material:"steel",shape:{kind:"cylinder",radius:6,height:60,segments:48},rotate:[0,90,0]},
  {name:"Spin",material:"flow",shape:{kind:"arrow",arc:[12,270],radius:0.8},at:[34,0,0],rotate:[0,90,0]},
  {name:"Oil",material:"flow",shape:{kind:"arrow",points:[[-30,0,14],[0,0,18],[30,0,14]],radius:1}}
];
const slide=insert({kind:"slide"});
insert({kind:"block",block:"figure",parent:slide,studio:{materials},parts,pins:[{on:"Spin",label:"Turns this way"}]});
```

## Run a flow through parts

Give an arrow `through` instead of `points`: 2 to 32 part names or [x,y,z] points, in the order the flow passes. It runs over each named part, just in front so it shows, with its head on the last. Leave out `radius` and it sizes itself to the route. It takes no `at`, `rotate` or `scale`. Draw one per path: air, water, blood, sound, current or force.

```
const materials=[{name:"steel",finish:"steel"},{name:"water",color:"#2f7fd6",roughness:0.4}];
const parts=[
  {name:"Tank",material:"steel",shape:{kind:"cylinder",radius:12,height:30,segments:48},at:[-30,0,15]},
  {name:"Pipe",material:"steel",shape:{kind:"tube",points:[[-18,0,6],[18,0,6]],radius:3}},
  {name:"Pump",material:"steel",shape:{kind:"box",size:[16,16,14]},at:[26,0,7]},
  {name:"Water",material:"water",shape:{kind:"arrow",through:[[-30,0,40],"Tank","Pipe","Pump"]}}
];
const slide=insert({kind:"slide"});
insert({kind:"block",block:"figure",parent:slide,studio:{materials},parts,pins:[{on:"Pump",label:"Pump"}]});
```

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

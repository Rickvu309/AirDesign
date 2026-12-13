---
name: studio-machined
description: "Run this to draw gears, threads, fasteners, holes and pockets in a studio figure."
---

# Studio machined parts

These notes extend `studio`. Read that first.

## Gears and fasteners

```
const slide=insert({kind:"slide"});
const gear=(teeth,hub)=>({kind:"gear",module:2,teeth,width:10,bore:5,hub});
const nut={kind:"fastener",form:"hex nut",size:"M8"};
const part=(name,shape,at)=>({name,material:"Steel",shape,at});
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Steel",finish:"steel"}]},
 parts:[part("Pinion",gear(12),[0,0,0]),part("Wheel",gear(29,[24,6]),[41,0,0]),
 part("Bolt",{...nut,form:"hex bolt",length:30},[0,40,5]),part("Nut",nut,[0,40,-19])]});
```

- Centre a `gear` on z 0. Give `width`, `module`, `teeth` 6 to 200, `bore` radius, `hub:[diameter,length]`, `pressure` 14.5 to 30°. Put its mate at x = module * (sum of teeth) / 2. If its tooth count is even, turn it (180 / teeth)°. Use opposite `helix` up to 45°.
- A `thread` rises `length` from z 0. Give `size` (M3, M4, M5, M6, M8, M10, M12, M14, M16, M20, M24) or `diameter` and `pitch`. Try `internal:true` with `outside` radius or `hand:"left"`.
- Give `fastener` a `size` and `form`. `hex nut` and `washer` rise from z 0. `hex bolt` and `socket screw` extend `length` below z 0. Threads align. `thread:false` saves triangles.

## Cut holes and pockets

Give a `boolean` 2 to 64 closed `shapes`. `op:"subtract"` cuts from the first, `union` joins, `intersect` keeps overlap. Nest 4 deep. Each accepts `scale,rotate,at`. Drill past both walls. Allow 60,000 input triangles per boolean. Parts share work limits. Try 24 segments, 12 for spheres.

```
const slide=insert({kind:"slide"});
const hole=(x,y)=>({kind:"cylinder",radius:3,height:20,segments:24,at:[x,y,0]});
const shape={kind:"boolean",op:"subtract",shapes:[
  {kind:"box",size:[60,40,10],bevel:1},
  {kind:"box",size:[30,16,6],at:[0,0,5]},
  hole(-22,-12),hole(-22,12),hole(22,-12),hole(22,12),
  {...hole(0,0),radius:2,height:70,rotate:[0,90,0],at:[0,0,-1]}
]};
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Al",finish:"aluminum"}]},
  parts:[{name:"Plate",material:"Al",shape}]});
```

---
name: studio-machined
description: "Run this to draw gears (spur, bevel, ring and rack), threads, fasteners, holes and pockets in a studio figure."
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

## Chains, belts and tracks

```
const slide=insert({kind:"slide"});
const p=15.875,r=teeth=>p*teeth/(2*Math.PI);
const sprocket=(teeth,x)=>({name:teeth+"T sprocket",material:"Steel",shape:{kind:"gear",form:"sprocket",pitch:p,teeth,bore:10},at:[x,0,0]});
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Steel",finish:"steel"}]},
 parts:[sprocket(15,0),sprocket(42,400),
 {name:"Chain",material:"Steel",shape:{kind:"chain",pitch:p,circles:[[0,0,r(15)],[400,0,r(42)]]}}]});
```

- A `chain` lays links one `pitch` apart round `circles` `[x, y, radius]` (2 to 8, in order round the loop) or along `points` `[x, y]` (`closed:true` for a loop), in the xy plane, `width` along z.
- `link` is `roller` (default), `belt` (teeth inside), `track` (shoes, cleats outside) or `bead`.
- A sprocket is a gear with `form:"sprocket"`, the chain's `pitch`, `teeth`, `roller` diameter (default 0.625 pitch), `width` (default 0.45 pitch) and `bore`. Give its circle radius pitch * teeth / (2π), and every roller seats in a gap of the unturned sprocket.
- `phase` slides the links that many pitches along the path instead of seating them.

## Planetary and bevel sets

```
const slide=insert({kind:"slide"});
const gear=teeth=>({kind:"gear",module:2,teeth,width:10,bore:4});
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Steel",finish:"steel"}]},
 parts:[{name:"Sun",material:"Steel",shape:gear(12),rotate:[0,0,15]},
 {name:"Planets",material:"Steel",shape:gear(18),at:[30,0,0],repeat:{count:3,turn:120}},
 {name:"Ring",material:"Steel",shape:{kind:"gear",form:"internal",module:2,teeth:48,width:10,outside:58}}]});
```

- `form:"internal"` cuts 20 to 200 teeth inside a ring of `outside` radius. Ring teeth = sun + 2 * planet. Repeat planets when sun and ring teeth divide by their count. If planet teeth are even, turn the sun (180 / its teeth)°.
- `form:"bevel"` takes `cone` 5 to 85° and puts the cone tip at z 0, teeth below. For a 90° pair give both one `at`, `cone` = atan2(teeth, mate teeth) in degrees, the mate `rotate:[0,90,0]`. If the other has even teeth, turn it (180 / teeth)°. `width` is at most a third of the cone's slant length.
- `form:"rack"` lies along x, teeth up, pitch line on y 0. With even teeth, put its gear at y = module * teeth / 2, turned -90°.

## Fans and turbines

```
const slide=insert({kind:"slide"});
insert({kind:"block",block:"figure",parent:slide,studio:{materials:[{name:"Ti",finish:"steel"}]},
 parts:[{name:"Fan",material:"Ti",shape:{kind:"blades",count:18,hub:12,tip:50,chord:18,pitch:25,twist:40,camber:0.06,sweep:12}},
 {name:"Hub",material:"Ti",shape:{kind:"cylinder",radius:12,height:24,segments:48},at:[0,0,-12]}]});
```

- `blades` makes a row of `count` (1 to 200) twisted airfoil blades round z, from radius `hub` to `tip`, centred on z 0. `chord` is the root width, `taper` the tip's share (0.2 to 3). `pitch` is the root angle to the axis (-75 to 75°, negative for a vane row), `twist` adds up to 80° by the tip. `camber` 0 to 0.15 and `thickness` 0.02 to 0.3 are shares of the chord. `sweep` leans the tips along z. `shroud` rings the tips that thick. `arc` keeps the blades in the first degrees for a cut-away. Put a hub under it. Try `segments:8` for small compressor stages.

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

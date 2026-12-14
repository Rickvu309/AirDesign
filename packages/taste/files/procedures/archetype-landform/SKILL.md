---
name: archetype-landform
description: "Run this to draw any landform as a terrain block diagram, such as a coastline, spit, cave, sinkhole, waterfall, gorge, fault, landslide, plateau or dunes: rock beds on the cut sides, water, the surface features and arrows for the erosion or deposition that shaped them."
---

# Landform archetype

Use this when no recipe draws your landform. The block is cut on four sides, so its rock beds show on the cliffs and the cut faces. Each bed is its own terrain, so a bed shows wherever the ground cuts down into it. Features sit on top as their own parts, and arrows show the process. The example is a coast where waves wear a headland back. Heights are exaggerated.

## Silhouette first

Draw the main body before any detail, so the figure reads as your subject from its outline alone. Walk 6 to 10 points down one side: [z, radius] for a `lathe` (a round body), or [x, y] around a flat body for an `extrude`. Render it, fix the outline until it reads, then build the example below around that part. The step below traces the headland: its cliff profile as an `extrude`, beside the sea.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A headland ends in a steep cliff above the sea"});
const parts = [
  {name:"Headland",material:"limestone",shape:{kind:"extrude",outline:[[-70,-10],[70,-10],[70,2],[34,4],[30,18],[10,24],[-30,22],[-70,16]],height:90},rotate:[90,0,0]},
  {name:"Sea",material:"sea",shape:{kind:"box",size:[38,90,12]},at:[51,0,-4]}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins:[{on:"Headland",label:"Cliff of hard limestone"},{on:"Sea",label:"Sea"}],
  camera:{azimuth:315,elevation:30},studio:{materials:[{name:"limestone",color:"#d8cfb8",roughness:0.9},{name:"sea",color:"#2c6aa0",roughness:0.15,coat:0.4}],ground:0}});
```

Change these to make your subject:

- `claim`: the title, one sentence that names the process.
- `ground`: the height of the surface at each x and y. Build it from `ramp` steps and smooth bumps: a cliff is a steep ramp, a valley or plunge pool a dip, a fault a step.
- `beds`: rock layers from the top down, each with the height of its `top`. `bedTop` tilts them; add a step to it for a fault. Keep two to four beds, and keep `size:[W+0.6*k,D+0.6*k]`: each lower bed is a little wider, so its cut face shows in front of the bed above.
- `sea`: the water level. Drop the box for a dry landform. A river is a `tube` laid on the surface.
- The features and arrows: replace the arch, stack and beaches with your own parts, and point the arrows the way water, ice, wind or rock moves.

```
const claim = "Waves wear a headland into caves, arches and stacks";
const beds = [
  {name:"Soil",material:"grass",top:99},
  {name:"Limestone",material:"limestone",top:12},
  {name:"Sandstone",material:"sandstone",top:4},
  {name:"Shale",material:"shale",top:-3}
];
const bedTop = (bed,x,y) => bed.top+0.03*x;
const sea = 0;
const W = 140, D = 110, base = -14;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:claim});
const materials = [
  {name:"grass",color:"#7fa65a",roughness:0.85},
  {name:"limestone",color:"#d8cfb8",roughness:0.9},
  {name:"sandstone",color:"#c99a63",roughness:0.9},
  {name:"shale",color:"#6f6a66",roughness:0.9},
  {name:"sand",color:"#e8d3a0",roughness:0.85},
  {name:"sea",color:"#2c6aa0",roughness:0.15,coat:0.4},
  {name:"waves",color:"#ffffff",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) => parts.push({name,material,shape,at,...options});
const r1 = v => Math.round(v*10)/10;
const ease = t => t*t*(3-2*t);
const ramp = (a,b,v) => ease(Math.min(1,Math.max(0,(v-a)/(b-a))));
const coast = x => 12-36*Math.exp(-((x/22)**2));
const shore = (s,land,cliff) => s < 0 ? sea+0.4-1.6*ramp(-6,0,-s)-7*ramp(4,24,-s) : sea+0.4+(land-sea-0.4)*ramp(0,cliff,s);
const ground = (x,y) => shore(y-coast(x),15+Math.sin(x/17)*Math.cos(y/13),7+10*(1-Math.exp(-((x/26)**2))));
const nx = 48, ny = 32;
beds.forEach((bed,k) => {
  const heights = [];
  for (let j=0;j<=ny;j++) {
    const row = [];
    for (let i=0;i<=nx;i++) {
      const x = -W/2+W*i/nx, y = -D/2+D*j/ny, z = ground(x,y);
      const under = beds[k+1] ? bedTop(beds[k+1],x,y) : base;
      row.push(r1(Math.max(base+0.5,z < under ? z-2*(under-z) : Math.min(z,bedTop(bed,x,y))+0.4*k)));
    };
    heights.push(row);
  };
  add(bed.name,bed.material,{kind:"terrain",size:[W+0.6*k,D+0.6*k],heights,base});
});
add("Sea","sea",{kind:"box",size:[W-0.6,D-0.6,sea-base-1]},[0,0,(sea+base+1)/2]);
const tip = coast(0);
add("Arch","limestone",{kind:"sculpt",resolution:40,primitives:[
  {kind:"box",at:[0,0,7.5],size:[10,13,15],round:2},
  {kind:"capsule",points:[[-9,0,2],[9,0,2]],radius:4.5,subtract:true,blend:1}]},[0,r1(tip-4),0]);
add("Stack","limestone",{kind:"sculpt",resolution:32,primitives:[
  {kind:"capsule",points:[[0,0,0],[0.6,0,11]],radius:[3.6,2.6],blend:1}]},[3,r1(tip-19),0]);
add("Stump","limestone",{kind:"sculpt",resolution:24,primitives:[
  {kind:"ellipsoid",at:[0,0,0.8],radii:[2.6,2.2,1.6]}]},[-6,r1(tip-27),0]);
[-1,1].forEach(side => add(`Beach ${side<0?"west":"east"}`,"sand",{kind:"sculpt",resolution:32,primitives:[
  {kind:"ellipsoid",at:[0,0,0],radii:[16,4,1]}]},[side*50,r1(coast(side*50)+2),0.5]));
[-1,1].forEach(side => add(`Waves ${side<0?"west":"east"}`,"waves",{kind:"arrow",radius:1.1,head:6,
  points:[[side*50,-D/2+3,1.5],[side*34,-40,1.5],[side*15,r1(tip-2),1.5]]}));
const pins = [
  {on:"Limestone",label:"Cliff of hard limestone"},
  {on:"Arch",label:"Waves widen a cave into an arch"},
  {on:"Stack",label:"The roof falls and leaves a stack"},
  {on:"Stump",label:"The stack wears to a stump"},
  {on:"Beach east",label:"Softer bays wear back into beaches"},
  {on:"Waves west",label:"Waves bend onto the headland"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:315,elevation:30},studio:{materials,exposure:1.05,ground:0}});
```

---
name: archetype-cutaway
description: "Run this for a machine with no recipe of its own: a cutaway or cross-section that cuts its casing open to show the motor, drive train, gears, fan or flow path inside, with arrows and labels."
---

# Cutaway machine

An archetype: one machine inside a casing, cut in half so the parts inside show. The sample is an electric winch: a motor, a shaft through the drum and planetary stages. `sun`, `planet` and `stages` set the gears and the ratio in the title. `cut` removes the near half of every part in `shells`. Parts not in `shells` stay whole inside.

## Silhouette first

Draw the main body before any detail, so the figure reads as your subject from its outline alone. Walk 6 to 10 points down one side: [z, radius] for a `lathe` (a round body), or [x, y] around a flat body for an `extrude`. Render it, fix the outline until it reads, then build the example below around that part. The step below traces the winch: a motor and a flanged rope drum, each a `lathe` laid along x.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A winch is a motor beside a flanged rope drum"});
const parts = [
  {name:"Motor",material:"Casing",shape:{kind:"lathe",profile:[[0,0],[0,30],[4,38],[90,40],[96,34],[100,14],[100,0]],segments:64},at:[-120,0,0],rotate:[0,90,0]},
  {name:"Drum",material:"Paint",shape:{kind:"lathe",profile:[[0,0],[0,52],[6,52],[8,28],[112,28],[114,52],[120,52],[120,0]],segments:64},at:[-20,0,0],rotate:[0,90,0]}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins:[{on:"Motor",label:"Motor"},{on:"Drum",label:"Rope drum"}],
  camera:{azimuth:-62,elevation:22},studio:{materials:[{name:"Casing",finish:"enamel",color:"#c23b2a"},{name:"Paint",finish:"enamel",color:"#2b3a4a"}]}});
```

Change these to make your machine:

- Rename parts, materials and labels in the order power or material passes through them. Keep every casing, cover and hollow wall in `shells`.
- `axial` puts a round part with its name, material and shape on the machine's axis at x. Size lengths so neighbours touch.
- Replace the planetary loop with your train: `gear` pairs, `blades` for a fan, turbine or impeller, `helix` for a coil, `thread` for a screw.
- Draw the path the title claims with `arrow` parts in a bright material: power, air, water, fuel or heat.
- `cut:false` draws every shell as a faint `ghost` instead, for a product that stays whole.
- Pin 4 to 6 parts inside. Keep `angle` for the first render.

```
const motorLength=96;
const drumLength=120;
const sun=12;
const planet=18;
const stages=3;
const cut=true;
const angle=-62;
const slide=insert({kind:"slide"});
const ring=sun+2*planet;
const ratio=Math.round((1+ring/sun)**stages);
insert({kind:"text",parent:slide,textStyle:"title",text:"A "+ratio+":1 planetary train lets a small motor wind a heavy load"});
const materials=[
{name:"Casing",finish:"enamel",color:"#c23b2a"},
{name:"Ghost",finish:"ghost",color:"#c9d6e2"},
{name:"Paint",finish:"enamel",color:"#2b3a4a"},
{name:"Steel",finish:"steel"},
{name:"Gear",finish:"steel",color:"#a9b1b8",roughness:0.3},
{name:"Copper",finish:"copper"},
{name:"Rope",color:"#d8a23c",roughness:0.85},
{name:"Power",color:"#e0452b",roughness:0.4},
{name:"Load",color:"#2f6fd6",roughness:0.4}];
const shells=["Motor housing","Motor end cap","Field magnets","Drum","Drum flange left","Drum flange right","Rope","Gear housing","Gear end cap","Ring gear"];
const parts=[];
const axial=(name,material,shape,x,y=0,z=0)=>parts.push({name,material,shape,at:[x,y,z],rotate:[0,90,0]});
const round=(radius,height,more={})=>({kind:"cylinder",radius,height,segments:64,...more});
const motorX=-drumLength/2-14-motorLength/2;
axial("Motor housing","Casing",round(40,motorLength,{bore:37}),motorX);
axial("Motor end cap","Casing",round(40,4),motorX-motorLength/2-2);
axial("Field magnets","Steel",round(36,motorLength-18,{bore:27}),motorX);
axial("Armature","Copper",round(25,motorLength-28),motorX);
axial("Commutator","Copper",round(12,10),motorX+motorLength/2-12);
axial("Cooling fan","Steel",{kind:"blades",count:9,hub:7,tip:30,chord:12,pitch:35,twist:24},motorX-motorLength/2+12);
const shaftLength=motorLength+drumLength+40;
axial("Drive shaft","Steel",round(5,shaftLength,{segments:24}),motorX-motorLength/2+10+shaftLength/2);
axial("Drum","Paint",round(28,drumLength,{bore:22}),0);
axial("Drum flange left","Paint",round(52,6),-drumLength/2-3);
axial("Drum flange right","Paint",round(52,6),drumLength/2+3);
const wraps=Math.floor((drumLength-10)/6.2);
axial("Rope","Rope",{kind:"helix",radius:31,tube:2.9,height:wraps*6.2,turns:wraps,segments:24},0);
parts.push({name:"Rope out",material:"Rope",shape:{kind:"tube",points:[[18,4,31],[18,60,44],[18,130,58]],radius:2.9}});
const gearLength=stages*16+8;
const gearX=drumLength/2+14+gearLength/2;
axial("Gear housing","Casing",round(46,gearLength,{bore:43}),gearX);
axial("Gear end cap","Casing",round(46,4),gearX+gearLength/2+2);
const m=1.5;
const reach=m*(sun+planet)/2;
for (let k=0;k<stages;k+=1) {
const x=gearX-gearLength/2+12+k*16;
axial("Sun gear "+(k+1),"Gear",{kind:"gear",module:m,teeth:sun,width:10,bore:2},x);
axial("Ring gear "+(k+1),"Steel",{kind:"gear",form:"internal",module:m,teeth:ring,width:10,outside:42},x);
for (const a of [90,210,330]) {
const r=a*Math.PI/180;
const y=Math.round(reach*Math.cos(r)*100)/100;
const z=Math.round(reach*Math.sin(r)*100)/100;
axial("Planet "+(k+1)+" at "+a,"Gear",{kind:"gear",module:m,teeth:planet,width:10,bore:2},x,y,z);
};
};
parts.push({name:"Base",material:"Paint",shape:{kind:"box",size:[shaftLength+76,90,6]},at:[(gearX+gearLength/2+motorX-motorLength/2)/2,0,-58]});
[motorX,-drumLength/2-3,drumLength/2+3,gearX].forEach((x,k)=>parts.push({name:"Leg "+(k+1),material:"Paint",shape:{kind:"box",size:[10,60,10]},at:[x,0,-50]}));
axial("Motor spins","Power",{kind:"arrow",arc:[48,260],radius:1.6,head:10},motorX-motorLength/2-12);
parts.push({name:"Power path",material:"Power",shape:{kind:"arrow",points:[[motorX,0,62],[0,0,70],[gearX,0,62]],radius:2}});
parts.push({name:"Load pulls",material:"Load",shape:{kind:"arrow",points:[[18,134,59],[18,190,70]],radius:2.2}});
const inside=parts.map(p=>p.name).filter(n=>!shells.includes(n.replace(/ \d+$/,"")));
if (!cut) parts.forEach(p=>{if (!inside.includes(p.name)) p.material="Ghost";});
const pins=[
{on:"Armature",label:"Motor spins fast with little torque"},
{on:"Planet 2 at 90",label:stages+" planetary stages multiply torque "+ratio+" times"},
{on:"Drive shaft",label:"Shaft runs through the drum to the gears"},
{on:"Commutator",label:"Commutator switches the current"},
{on:"Rope out",label:"Drum winds the rope in slowly"}];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:22},
studio:{materials,ground:0.4,exposure:1.1,environment:{preset:"softbox",rotation:40,intensity:1.2},
shadows:{softness:0.5,occlusion:0.8,radius:18},
...(cut?{section:{toward:[0,-1,0],whole:inside}}:{})}});
```

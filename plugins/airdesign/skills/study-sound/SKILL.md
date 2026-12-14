---
name: study-sound
description: "Run this to draw a sound wave in air as compressions and rarefactions, with its pressure and wavelength."
---

# Sound wave in air

The cone pushes the air to make a compression and pulls back to make a rarefaction. Each particle only moves back and forth while the wave carries energy away at 343 m/s. The pressure curve peaks at each compression. The wavelength mark is for a 500 Hz tone: 343 / 500 ≈ 0.69 m. Particle movement is exaggerated.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A sound wave is a train of compressions and rarefactions"});
const materials = [
  {name:"cabinet",color:"#2b2f36",roughness:0.6},
  {name:"cone",color:"#d9d4c7",roughness:0.8},
  {name:"magnet",finish:"steel"},
  {name:"tube",finish:"glass",color:"#e8f2f8"},
  {name:"air",color:"#2f6fb5",roughness:0.45},
  {name:"pressure",color:"#e0401a",roughness:0.4},
  {name:"travel",color:"#1d2733",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const r2 = v => Math.round(v*100)/100;
const wave = 60, k = 2*Math.PI/wave, A = 0.55/k, d = 4.5, end = 198;
const moved = x0 => r2(x0+A*Math.sin(k*x0));
add("Cabinet","cabinet",{kind:"box",size:[16,34,38],bevel:1.2},[-14,0,0]);
add("Magnet","magnet",{kind:"cylinder",radius:6,height:4,segments:40},[-4,0,0],{rotate:[0,90,0]});
add("Speaker cone","cone",{kind:"lathe",segments:56,profile:[[0,0],[0,5],[7,15],[8,15.5],[8,0]]},[-2,0,0],{rotate:[0,90,0]});
add("Air in a tube","tube",{kind:"cylinder",radius:14,bore:13.4,height:end,segments:64},[6+end/2,0,0],{rotate:[0,90,0]});
const layers = [[0,10,5,0]];
let n = 0;
for (const [y,z0,count,shift] of layers)
  for (let x0 = 8+shift; x0 < end; x0 += d)
    add(`Air particles ${n++}`,"air",{kind:"sphere",radius:1.05,segments:12},[moved(x0),y,z0],{repeat:{count,step:[0,0,-5]}});
const curve = Array.from({length:61},(_,i)=>{const x0 = 8+i*(end-10)/60; return [r2(x0),0,r2(26-6*Math.cos(k*x0))];});
add("Pressure","pressure",{kind:"tube",points:curve,radius:0.7,segments:10});
add("Wave travels","travel",{kind:"arrow",radius:1.2,points:[[60,0,46],[120,0,46],[180,0,46]]});
add("Particles vibrate","pressure",{kind:"arrow",radius:1,head:4,both:true,points:[[moved(60)-11,0,-18],[moved(60)+11,0,-18]]});
const at = x0 => Math.round((x0-8)/d);
const dimensions = [{from:{on:"Pressure",at:[90,0,32]},to:{on:"Pressure",at:[150,0,32]},value:0.69,unit:"m",offset:2}];
const pins = [
  {on:"Speaker cone",label:"Cone pushes and pulls the air"},
  {on:`Air particles ${at(90)}`,label:"Compression: crowded, high pressure"},
  {on:`Air particles ${at(60)}`,at:[0,-1.05,-15],label:"Rarefaction: spread out, low pressure"},
  {on:"Pressure",label:"Air pressure along the tube"},
  {on:"Particles vibrate",label:"Each particle only moves back and forth"},
  {on:"Wave travels",label:"The wave carries energy at 343 m/s"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-90,elevation:16},studio:{materials,dimensions,exposure:1.05,ground:0}});
```

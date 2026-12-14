---
name: study-eye
description: "Run this to trace light from the cornea to the retina in a cutaway eye."
---

# Eye in section

Read from left to right. The pupil is the opening between the two edges of the iris. Change its radius to compare two light levels. The coats are thickened so each remains visible. Three parallel rays bend at the cornea and lens and meet on the retina.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"The cornea and lens focus light on the retina"});
const materials = [
  {name:"white",color:"#ecdcc8",roughness:0.68},
  {name:"pigment",color:"#6e3631",roughness:0.68},
  {name:"lining",color:"#f1a354",roughness:0.68},
  {name:"blue",color:"#78c5d4",roughness:0.68},
  {name:"lens",color:"#b3e6ea",roughness:0.68},
  {name:"iris",color:"#166371",roughness:0.68},
  {name:"rim",color:"#9a3d30",roughness:0.68},
  {name:"nerve",color:"#eebc77",roughness:0.68},
  {name:"vessel",color:"#b12a20",roughness:0.68}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const pupil = 5;
const section = (name,material,profile) =>
  add(name,material,{kind:"lathe",profile,sweep:180,segments:48},[0,parts.length*0.06,0],{rotate:[180,90,0]});
const arc = (r,start,end) => Array.from({length:33},(_,i)=>{
  const a = (start+(end-start)*i/32)*Math.PI/180;
  return [r*Math.cos(a),r*Math.sin(a)].map(n=>Math.round(n*1000)/1000);
});
const coat = (name,material,r,inner,start) =>
  section(name,material,[...arc(r,start,180),...arc(inner,180,start)]);
coat("Sclera","white",40,37,32);
coat("Choroid","pigment",37,35,38);
coat("Retina","lining",35,33,58);
section("Cornea","blue",[[33.92,21.2],[39,17],[42,12],[44,6],[44.6,0],
  [42.6,0],[42,6],[40,11],[37,15],[31.38,19.61]]);
section("Iris","iris",[[30,21],[32,pupil],[30.3,pupil],[27,20]]);
section("Ciliary body","rim",[[31.38,19.61],[29,23],[20,31],[17,29],[22,22],[28,18]]);
add("Lens","lens",{kind:"sphere",radius:16,segments:64},[-22,0,0],{scale:[0.5,1,1]});
for (const side of [-1,1]) {
  for (let i=0;i<4;i++) add("Zonule "+side+" "+i,"white",{kind:"tube",radius:0.36,
    points:[[-20-i*1.7,0,side*14.4],[-21-i*2,0,side*24]],segments:8});
};
add("Optic nerve","nerve",{kind:"tube",radius:6,segments:48,
  points:[[34,-6,0],[44,-6,-9],[53,-9,-13],[67,-10,-14]]});
for (const side of [-1,1]) for (let i=0;i<3;i++) {
  const points = Array.from({length:18},(_,j)=>{
    const a = j*(0.085+i*0.014), b = 0.35+i*0.52+0.05*Math.sin(j);
    const x = 32.9*Math.cos(a), d = 32.9*Math.sin(a);
    return [x,-d*Math.sin(b),side*d*Math.cos(b)];
  });
  add("Retinal branch "+side+" "+i,"vessel",{kind:"tube",points,radius:0.5,segments:8,smooth:false});
};
materials.push({name:"light",color:"#f2b705",roughness:0.4});
for (const z of [-14,0,14]) add("Light ray "+z,"light",{kind:"arrow",radius:0.7,head:5,
  points:[[-92,1.5,z],[-70,1.5,z],[-46,1.5,z*0.94],[-31,1.5,z*0.3],[0,1.5,z*0.16],[32,1.5,0]]});
const pins = [
  {on:"Cornea",label:"Cornea bends incoming light"},
  {on:"Light ray 14",label:"Light enters"},
  {on:"Iris",label:"Iris controls pupil size"},
  {on:"Lens",label:"Lens adjusts focus"},
  {on:"Retina",label:"Retina detects light"},
  {on:"Optic nerve",label:"Optic nerve carries signals to the brain"},
  {on:"Sclera",label:"Sclera protects the eye"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:112,elevation:26},studio:{materials,shadows:{occlusion:0},exposure:1.1,ground:0}});
```

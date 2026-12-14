---
name: study-motor
description: "Run this to show the current path through a single loop, two brushes and a split ring."
---

# DC motor

Connect the red and black leads to a DC supply. The two sides of the loop carry current in opposite directions across the magnetic field. Each half-turn swaps the brush contacts. Supports are omitted to expose the circuit. Yellow arrows show the current in each side of the loop.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"The split ring reverses current every half-turn"});
const materials = [
  {name:"red",color:"#c53f32",roughness:0.68},
  {name:"blue",color:"#23629c",roughness:0.68},
  {name:"wire",finish:"copper"},
  {name:"steel",finish:"steel"},
  {name:"sleeve",color:"#243342",roughness:0.68},
  {name:"pole",finish:"aluminum"},
  {name:"dark",color:"#343539",roughness:0.68},
  {name:"brass",finish:"brass"}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const box = (name,material,size,at,bevel) => add(name,material,{kind:"box",size,bevel},at);
const axial = (name,material,radius,height,y,bevel) =>
  add(name,material,{kind:"cylinder",radius,height,bevel,segments:52},[0,y,0],{rotate:[-90,0,0]});
const wire = (name,material,radius,points) =>
  add(name,material,{kind:"tube",points,radius,segments:24});
axial("Axle","steel",3.5,124,10,0.45);
axial("Insulator","sleeve",9,19,42,0.5);
for (const s of [-1,1]) {
  const pole = s<0?"North":"South";
  const color = s<0?"red":"blue";
  box(pole,color,[27,68,50],[s*52.5,-4,0],2);
  box(pole+" pole face","pole",[3,64,46],[s*37.5,-4,0],0.7);
  box(pole+" backing","sleeve",[5,66,48],[s*68,-4,0],1);
  add("Contact "+s,"wire",{kind:"cylinder",radius:11,bore:9,height:17,
    segments:72,bevel:0.25,sweep:168},[0,42,0],{rotate:[-90,-s*90+6,0]});
  box("Brush "+s,"dark",[14,9,5],[s*18,43,0],0.45);
  box("Brush holder "+s,"brass",[9,11,7],[s*22,43,0],0.7);
  wire("Lead "+s,s<0?"red":"sleeve",1.6,[[s*26,43,0],[s*36,43,-2],
    [s*41,47,-11],[s*43,63,-20],[s*51,69,-21]]);
  wire("Terminal "+s,"wire",1.1,[[s*51,69,-21],[s*57,73,-21]]);
};
wire("Armature loop","wire",2.15,[
  [-10,35,0],[-10,29,0],[-13,26,0],[-24,26,0],[-28,22,0],
  [-28,-30,0],[-23,-35,0],[-10,-35,0],[-5,-35,6],[5,-35,6],[10,-35,0],[23,-35,0],[28,-30,0],[28,22,0],
  [24,26,0],[13,26,0],[10,29,0],[10,35,0]
]);
materials.push({name:"current",color:"#f2b705",roughness:0.35});
add("Current in","current",{kind:"arrow",radius:1.4,points:[[-28,18,7],[-28,-26,7]]});
add("Current out","current",{kind:"arrow",radius:1.4,points:[[28,-26,7],[28,18,7]]});
const pins = [
  {on:"North",label:"North pole"},
  {on:"South",label:"South pole"},
  {on:"Armature loop",label:"Current loop turns in the field"},
  {on:"Axle",label:"Rotating shaft"},
  {on:"Current in",label:"Current flows opposite ways in each side"},
  {on:"Contact 1",label:"Split-ring commutator"},
  {on:"Brush -1",label:"Stationary carbon brush"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:75,elevation:35},studio:{materials,exposure:1.08,ground:0.15}});
```

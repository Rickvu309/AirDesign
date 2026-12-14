---
name: study-volcano
description: "Run this to trace a conduit from a magma reservoir to the crater of a composite volcano."
---

# Composite volcano in section

Successive eruptions build the cone. Orange shows molten rock. Call it magma below the surface and lava once it erupts. The reservoir is schematic and depth is compressed. Arrows show magma rising through the conduit and erupting from the crater.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Lava and ash build a volcano in layers"});
const materials = [
  {name:"rock",color:"#524649",roughness:0.68},
  {name:"crust",color:"#7b6051",roughness:0.68},
  {name:"ash",color:"#cd9d70",roughness:0.68},
  {name:"lava",color:"#804839",roughness:0.68},
  {name:"cinder",color:"#ac6140",roughness:0.68},
  {name:"basalt",color:"#48404a",roughness:0.68},
  {name:"magma",color:"#f14513",roughness:0.68},
  {name:"glow",color:"#ffab32",roughness:0.68}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const cut = (name,material,profile,y=0) =>
  add(name,material,{kind:"lathe",profile,sweep:180,segments:96},[0,y,0],{rotate:[0,0,180]});
cut("Bedrock","rock",[[-46,0],[-46,92],[-18,92],[-18,0]]);
cut("Upper crust","crust",[[-18,0],[-18,92],[0,92],[0,0]]);
const strata = ["basalt","ash","lava","cinder"];
const slope = i => [[i*4.8,5],[i*4.8+2,12],[i*3.66,26],[i*2.1,45],[i*0.85,66],[0,84+i*0.6]];
for (let i=0;i<12;i++) {
  const below = i?slope(i):[[0,5],[0,84]];
  cut("Deposit "+i,strata[i%4],[...below,...slope(i+1).reverse()]);
};
const summit = slope(12);
cut("Flank","basalt",[...summit.slice(1),[0,92],[5,87],[14,66],[29,45],[49,26],[63,14]]);
cut("Crater rim","basalt",[summit[0],summit[1],[63,14],[64,11],[59,6]]);
cut("Conduit","magma",[[-34,0],[-34,5],[54,5],[59,6],[58,0]],0.12);
cut("Reservoir","magma",[[-41,0],[-40,13],[-36,25],[-31,30],[-26,26],[-22,14],[-21,0]],0.22);
const flow = [[4,58],[10,64],[18,60],[27,48],[36,39],[45,29],[56,21],[64,15],[74,11]];
for (let i=0;i<3;i++) {
  const points = flow.map(([r,z],j)=>{
    const a = 0.65+0.035*Math.sin(2*j)+i*0.035;
    return [-r*Math.cos(a),-r*Math.sin(a),z];
  });
  add("Lava flow "+i,i===1?"glow":"magma",{kind:"tube",points,radius:1.7,segments:12});
};
const seam = (name,material,outline,y) =>
  add(name,material,{kind:"extrude",outline,height:1},[0,y,0],{rotate:[90,0,0]});
seam("Dike","magma",[[-2,-11],[-18,-4],[-27,9],[-44,16],[-53,23],[-45,12],[-30,6],[-21,-7],[-2,-16]],0);
seam("Hot centre","glow",[[2,-27],[-1,-32],[-2,-8],[0,4],[-2,23],[-1,54],[2,56],[0,31],[2,13],[0,-10]],0.2);
seam("Melt","glow",[[21,-32],[9,-29],[2,-24],[-9,-25],[-21,-31],[-9,-29],[-4,-34],[7,-35]],0.24);
materials.push({name:"rise",color:"#ffe27a",roughness:0.4},{name:"erupt",color:"#e0401a",roughness:0.4});
add("Rising magma","rise",{kind:"arrow",radius:1.6,points:[[2,3,-36],[-1,3,-8],[1,3,24],[0,3,52]]});
for (const [i,dx] of [-16,0,16].entries()) add("Eruption "+i,"erupt",{kind:"arrow",radius:1.6,
  points:[[dx*0.2,0,64],[dx*0.6,0,78],[dx*1.4,0,92]]});
const pins = [
  {on:"Reservoir",label:"Magma reservoir"},
  {on:"Conduit",label:"Main conduit carries magma upward"},
  {on:"Dike",label:"Magma enters a fracture"},
  {on:"Deposit 9",label:"Ash layer"},
  {on:"Deposit 6",label:"Solidified lava"},
  {on:"Lava flow 1",label:"Lava at the surface"},
  {on:"Eruption 1",label:"Magma erupts from the summit crater"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:113,elevation:26},studio:{materials,exposure:1.1,ground:0.2}});
```

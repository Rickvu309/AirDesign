---
name: product-headphones
description: "Run this to draw over-ear headphones with cushioned cups, steel yokes and a padded headband."
---

# Over-ear headphones

`colour` tints the cups and the headband. `finish` is the yokes and the sliders: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#7d6b55";
const finish = "aluminum";
const angle = -58;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Thirty hours of quiet that you forget you are wearing"});
const r = (v) => Math.round(v * 100) / 100 || 0;
const materials = [
  {name:"Shell",color:colour,roughness:0.5,coat:0.25},
  {name:"Metal",finish,roughness:0.22,grain:{kind:"brushed",pitch:0.05,strength:0.35}},
  {name:"Leather",color:"#2a2724",pattern:{kind:"leather",pitch:0.3,strength:0.4,bump:0.5},roughness:0.6},
  {name:"Cloth",color:"#1b1c1f",pattern:{kind:"fabric",pitch:0.18,bump:0.5},roughness:0.9},
  {name:"Plate",color:"#26282c",roughness:0.6},
  {name:"Glow",color:"#ffffff",emission:4}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
const side = {rotate:[0,90,0],scale:[1.25,1,1]};
const arc = (a,b,z,from,to,step) => {
  const list = [];
  for (let t = from; t <= to; t += step) list.push([r(a * Math.cos(t * Math.PI / 180)),0,r(z + b * Math.sin(t * Math.PI / 180))]);
  return list;
};
for (const [label,s] of [["Left",-1],["Right",1]]) {
  const x = 11 * s;
  add(label + " cup","Shell",{kind:"cylinder",radius:5.6,height:3.4,bevel:1.3,segments:72},[x,0,0],side);
  add(label + " cushion","Leather",{kind:"torus",radius:4.5,tube:1.5,segments:64},[x - 2.4 * s,0,0],side);
  add(label + " driver cloth","Cloth",{kind:"cylinder",radius:4.6,height:0.6,segments:64},[x - 1.8 * s,0,0],side);
  add(label + " plate","Plate",{kind:"cylinder",radius:4.3,height:0.6,bevel:0.2,segments:72},[x + 1.9 * s,0,0],side);
  add(label + " yoke","Metal",{kind:"tube",radius:0.55,points:[[x,-6.1,0.4],[x,-6.4,4.4],[x,-3.6,7.7],[x,0,8.5],[x,3.6,7.7],[x,6.4,4.4],[x,6.1,0.4]]},[0,0,0]);
  add(label + " pivots","Metal",{kind:"cylinder",radius:0.95,height:0.9,segments:24},[x,-6,0],{rotate:[90,0,0],repeat:{count:2,step:[0,12,0]}});
  add(label + " band end","Shell",{kind:"box",size:[2.4,4.4,2],bevel:0.8},[x,0,12.6]);
  add(label + " slider","Metal",{kind:"cylinder",radius:0.45,height:4.2,segments:24},[x,0,10.4]);
};
add("Headband","Shell",{kind:"tube",radius:1,points:arc(11,10.2,12.4,0,180,10)},[0,0,0],{scale:[1,2.3,1]});
add("Band cushion","Leather",{kind:"tube",radius:1.2,points:arc(9.6,8.9,12.4,28,152,8)},[0,0,0],{scale:[1,1.7,1]});
add("Status light","Glow",{kind:"sphere",radius:0.35,segments:12},[12.5,-3.9,-2.4]);
add("Buttons","Metal",{kind:"cylinder",radius:0.5,height:0.6,segments:16},[12.3,-4.6,-3.2],{rotate:[0,90,0],repeat:{count:2,step:[0,0.4,-1.3]}});
const pins = [
  {on:"Right plate",label:"Swipe to change the volume"},
  {on:"Left cushion",label:"Memory foam cushions"},
  {on:"Band cushion",label:"Padded headband"},
  {on:"Right yoke",label:"Yokes fold flat"},
  {on:"Right slider",label:"Steel sliders"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:16},
  studio:{materials,ground:0.6,exposure:1,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:-30,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:10}}});
```

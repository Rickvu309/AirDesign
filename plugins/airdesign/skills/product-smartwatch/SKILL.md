---
name: product-smartwatch
description: "Run this to draw a round smartwatch with a lit display, activity rings and a sport band."
---

# Smartwatch

`colour` tints the band. `finish` is the case and the crown: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#d0573c";
const finish = "steel";
const angle = -28;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Your whole day at a glance, for a week on one charge"});
const r = (v) => Math.round(v * 100) / 100 || 0;
const materials = [
  {name:"Band",color:colour,roughness:0.55,coat:0.2},
  {name:"Case",finish,roughness:0.24,grain:{kind:"brushed",pitch:0.05,strength:0.35}},
  {name:"Screen",color:"#060708",roughness:0.7},
  {name:"Knurl",finish,pattern:{kind:"knurl",pitch:0.3,bump:0.7}},
  {name:"Move",color:"#ff4f5e",emission:3},
  {name:"Exercise",color:"#9cf03c",emission:3},
  {name:"Stand",color:"#3fd3ff",emission:3}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
const R = 11;
const ring = (rho,from,to) => {
  const list = [];
  for (let t = from; Math.sign(to - from) * (to - t) >= 0; t += Math.sign(to - from) * 10) list.push([r(R - rho * Math.cos(t * Math.PI / 180)),r(rho * Math.sin(t * Math.PI / 180))]);
  return list;
};
add("Band","Band",{kind:"extrude",height:8,bevel:0.4,outline:[...ring(R + 1.1,25,335),...ring(R,335,25)]},[-4,0,0],{rotate:[0,90,0]});
add("Lugs","Case",{kind:"box",size:[8.6,4,1.4],bevel:0.5},[0,-8.6,0.7],{repeat:{count:2,step:[0,17.2,0]}});
add("Case","Case",{kind:"lathe",segments:96,profile:[[0,0],[0,9],[0.8,9.9],[2.8,10],[3.4,9.6],[3.6,8.8],[3.6,0]]},[0,0,0]);
add("Display","Screen",{kind:"cylinder",radius:8.8,height:0.3,segments:96},[0,0,3.75],{print:[
  {text:"10:08",size:2.2,at:[-0.35,0.19,0.16],facing:"+z",turn:-62,color:"#f4f5f7",bold:true},
  {text:"TUE 14",size:0.7,at:[-2.65,1.41,0.16],facing:"+z",turn:-62,color:"#b9bec7"},
  {text:"8,214 STEPS",size:0.6,at:[2.12,-1.13,0.16],facing:"+z",turn:-62,color:"#9cf03c"}]});
for (const [name,radius,sweep] of [["Move ring",7.7,270],["Exercise ring",7.05,210],["Stand ring",6.4,150]])
  add(name,name.split(" ")[0],{kind:"torus",radius,tube:0.24,sweep,segments:72},[0,0,3.95],{rotate:[0,0,90 - sweep]});
add("Crown","Knurl",{kind:"cylinder",radius:1.1,height:1.6,bevel:0.3,segments:40},[10.6,0,2],{rotate:[0,90,0]});
add("Button","Case",{kind:"box",size:[1.2,2.4,1],bevel:0.4},[10.2,-4.6,2],{rotate:[0,0,-26]});
const pins = [
  {on:"Lugs",label:"Bands swap without tools"},
  {on:"Move ring",label:"Activity rings fill as you move"},
  {on:"Crown",label:"Turn the crown to scroll"},
  {on:"Band",label:"Soft sport band"},
  {on:"Case",label:"Sapphire over an always-on screen"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:42},
  studio:{materials,ground:0.6,exposure:1.02,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:-30,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:8}}});
```

---
name: product-kettle
description: "Run this to draw a glass kettle on a cordless base, with the handle and spout outside the glass."
---

# Glass kettle

`colour` tints the handle and the base. `finish` is the collar, the lid and the spout: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#2c2f34";
const finish = "steel";
const angle = -72;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Watch every boil through clear borosilicate glass"});
const materials = [
  {name:"Glass",finish:"glass",color:"#b9d3da"},
  {name:"Steel",finish,roughness:0.28,grain:{kind:"brushed",pitch:0.06,strength:0.35}},
  {name:"Grip",finish:"plastic",color:colour,roughness:0.45,coat:0.3},
  {name:"Base",finish:"plastic",color:colour,roughness:0.35,coat:0.6},
  {name:"Rubber",finish:"rubber",color:"#121315"},
  {name:"Glow",color:"#3fa9ff",emission:4}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
add("Power base","Base",{kind:"lathe",segments:72,profile:[[0,0],[0,11.6],[0.4,12],[2,11.8],[2.6,11],[2.6,0]]},[0,0,0.4]);
add("Rubber ring","Rubber",{kind:"cylinder",radius:11.2,height:0.4,segments:72},[0,0,0.2]);
add("Boil light","Glow",{kind:"torus",radius:10.8,tube:0.3,segments:72},[0,0,3.1]);
add("Collar","Steel",{kind:"lathe",segments:72,profile:[[0,0],[0,10],[0.3,10.4],[4.4,10.4],[5,9.8],[5,0]]},[0,0,3]);
add("Glass body","Glass",{kind:"lathe",segments:72,profile:[[0,0],[0,9.7],[6,9.5],[14,9],[19,8.4],[19.4,8.2],[19.4,0]]},[0,0,8],{print:[
  {text:"1.7 L MAX",size:0.9,at:[0,0,16],facing:"-y",wrap:"z",color:"#24262a",bold:true},
  {text:"1.0",size:0.8,at:[0,0,10],facing:"-y",wrap:"z",color:"#24262a"}]});
add("Rim","Steel",{kind:"lathe",segments:72,profile:[[0,0],[0,8.7],[1.6,8.7],[1.6,0]]},[0,0,27.3]);
add("Lid","Steel",{kind:"lathe",segments:72,profile:[[0,0],[0,8.5],[0.6,8.3],[1.6,6.4],[2,4],[2,0]]},[0,0,28.9]);
add("Lid knob","Grip",{kind:"lathe",segments:48,profile:[[0,0],[0,2.4],[1.6,2.6],[2.6,2.2],[2.9,0]]},[0,0,30.8]);
add("Spout","Steel",{kind:"tube",radius:2,wall:0.3,points:[[-8.2,0,24.6],[-10.6,0,25.8],[-12.6,0,27.8]]},[0,0,0]);
add("Handle","Grip",{kind:"tube",radius:1.7,points:[[10,0,5.6],[14.6,0,7.6],[16.2,0,14],[16,0,21],[14.2,0,26.4],[8.4,0,28]]},[0,0,0]);
add("Switch","Base",{kind:"box",size:[2.4,2.6,1.4],bevel:0.5},[14.8,0,5.6],{rotate:[0,-24,0]});
add("Switch light","Glow",{kind:"box",size:[1.2,0.3,0.5],bevel:0.1},[14.4,-1.25,5.3],{rotate:[0,-24,0]});
const pins = [
  {on:"Glass body",label:"Borosilicate glass you can see through"},
  {on:"Handle",label:"Stay-cool handle"},
  {on:"Spout",label:"Drip-free steel spout"},
  {on:"Boil light",label:"Blue light while it boils"},
  {on:"Power base",label:"Lifts off a cordless base"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:20},
  studio:{materials,ground:0.6,exposure:1.05,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:-40,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:12}}});
```

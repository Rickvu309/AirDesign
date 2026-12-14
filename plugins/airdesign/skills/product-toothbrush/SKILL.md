---
name: product-toothbrush
description: "Run this to draw an electric toothbrush standing in its charging base."
---

# Electric toothbrush

`colour` tints the handle. `finish` is the power button and the collar: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#2f5d8a";
const finish = "chrome";
const angle = -110;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A dentist-clean feel in two minutes, every morning"});
const materials = [
  {name:"Body",color:colour,roughness:0.3,coat:0.7},
  {name:"White",color:"#f1f2f0",roughness:0.35,coat:0.5},
  {name:"Rubber",finish:"rubber",color:"#1d2024"},
  {name:"Metal",finish,roughness:0.08},
  {name:"Bristle",color:"#eef4f7",roughness:0.7},
  {name:"Tuft",color:"#3aa4e8",roughness:0.7},
  {name:"Glow",color:"#58e08f",emission:4}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
add("Charging base","White",{kind:"loft",power:3,segments:64,sections:[[0,6.2,5.2],[0.4,6.6,5.6],[2.6,6.4,5.4],[3.4,5.2,4.4]]},[0,0,0]);
add("Base pad","Rubber",{kind:"loft",power:3,segments:64,sections:[[0,6,5],[0.3,6.1,5.1]]},[0,0,-0.3]);
add("Handle","Body",{kind:"loft",power:2.4,segments:64,sections:[[0,2.5,2.3],[1,2.9,2.7],[10,3,2.8],[18,2.8,2.6],[21,2.2,2]]},[0,0,3.4]);
add("Grip","Rubber",{kind:"loft",power:2.4,segments:64,sections:[[0,1.4,0.3],[6,1.5,0.35],[7,1.2,0.3]]},[0,-2.62,9.4],{scale:[1,1,1]});
add("Power button","Metal",{kind:"cylinder",radius:0.9,height:0.6,bevel:0.2,segments:32},[0,-2.95,15.4],{rotate:[90,0,0]});
add("Mode button","White",{kind:"cylinder",radius:0.6,height:0.5,bevel:0.15,segments:24},[0,-2.85,13.2],{rotate:[90,0,0]});
add("Battery lights","Glow",{kind:"box",size:[0.8,0.3,0.4],bevel:0.1},[0,-2.85,11],{repeat:{count:3,step:[0,0,-0.85]}});
add("Collar","Metal",{kind:"cylinder",radius:2.2,height:0.6,segments:48},[0,0,24.7]);
add("Neck","White",{kind:"loft",segments:48,sections:[[0,1.8,1.7],[3,1,0.9],[9,0.75,0.65],[10.6,0.9,0.8]]},[0,0,25]);
add("Brush head","White",{kind:"cylinder",radius:1.9,height:1.3,bevel:0.45,segments:48},[0,-0.5,35.8],{rotate:[90,0,0]});
for (let i = 0; i < 10; i++) {
  const t = i * 36 * Math.PI / 180;
  add(i ? "Bristles " + i : "Bristles","Bristle",{kind:"cylinder",radius:0.42,height:1.9,segments:16},[Math.round(-Math.cos(t) * 120) / 100,-2,Math.round(3580 + Math.sin(t) * 120) / 100],{rotate:[90,0,0]});
};
add("Indicator tufts","Tuft",{kind:"cylinder",radius:0.55,height:2,segments:20},[0,-2.05,35.8],{rotate:[90,0,0]});
const pins = [
  {on:"Bristles",label:"Round head polishes each tooth"},
  {on:"Indicator tufts",label:"Blue tufts fade when it is time"},
  {on:"Power button",label:"Power and mode buttons"},
  {on:"Battery lights",label:"Three weeks on a charge"},
  {on:"Charging base",label:"Charges as it stands"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:18},
  studio:{materials,ground:0.6,exposure:1.02,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:-30,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:8}}});
```

---
name: product-earbuds
description: "Run this to draw two earbuds sitting in an open charging case."
---

# Earbuds

`colour` tints the case and the lid. `finish` is the hinge and the trim: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#f3f1ec";
const finish = "chrome";
const angle = -146;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Two earbuds and a charging case with an open lid"});
const r = (v) => Math.round(v * 100) / 100 || 0;
const materials = [
  {name:"Shell",color:colour,roughness:0.22,coat:0.7},
  {name:"Satin",color:colour,roughness:0.55},
  {name:"Metal",finish,roughness:0.1},
  {name:"Tip",color:"#d9d6cf",roughness:0.75,pattern:{kind:"frosted",pitch:0.4,strength:0.2}},
  {name:"Mesh",color:"#2a2c30",roughness:0.6,pattern:{kind:"grille",pitch:0.35}},
  {name:"Port",color:"#141518",roughness:0.4},
  {name:"Light",color:"#4fe08a",emission:4}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
const pill = (list,cy = 0) => ({kind:"loft",power:3,segments:64,sections:list.map(([z,rx,ry]) => [z,rx,ry,0,cy])});
add("Case","Shell",{kind:"boolean",op:"subtract",shapes:[
  pill([[0,25,11],[1.6,28.6,14.2],[4,30,15],[22,30,15]]),
  {kind:"box",size:[56,26,6],bevel:2,at:[0,0,22.6]},
  {kind:"sphere",radius:9.4,segments:24,at:[-13,0,20]},
  {kind:"sphere",radius:9.4,segments:24,at:[13,0,20]},
  {kind:"box",size:[8.8,4,3.2],bevel:1.4,at:[0,-15,4]}]},[0,0,0],{print:[{text:"CHARGE",size:1,at:[0,-15.05,12.5],facing:"-y",color:"#b9b6ae"}]});
add("Port","Port",{kind:"box",size:[8.4,1,2.8],bevel:0.45},[0,-14.6,4]);
add("Status light","Light",{kind:"sphere",radius:0.9,segments:16},[0,-15,15.5],{scale:[1.6,0.4,1]});
add("Lid","Shell",pill([[0,30,15],[5,29.6,14.6],[8.4,27.4,12.6],[9.6,24,9.6]],-15),[0,15,22.2],{rotate:[-104,0,0]});
add("Hinge","Metal",{kind:"cylinder",radius:1.6,height:10,segments:24},[0,15.4,22.2],{rotate:[0,90,0]});
const bud = (name,base,ax,az) => {
  const d = [Math.sin(ax * Math.PI / 180) * Math.sin(az * Math.PI / 180),-Math.sin(ax * Math.PI / 180) * Math.cos(az * Math.PI / 180),Math.cos(ax * Math.PI / 180)];
  const on = (t) => base.map((v,i) => r(v + d[i] * t));
  const rotate = [ax,0,az];
  add(name + " tip","Tip",{kind:"lathe",segments:48,profile:[[-13,0],[-13,3.6],[-12.2,5.4],[-10.4,6],[-8.6,5.2],[-8,3],[-8,0]]},on(0),{rotate});
  add(name + " nozzle","Satin",{kind:"cylinder",radius:3,height:6,bevel:1,segments:32},on(-6),{rotate});
  add(name,"Shell",{kind:"sphere",radius:9,segments:48},on(0),{rotate,scale:[1,1,0.8]});
  add(name + " ring","Metal",{kind:"cylinder",radius:6.6,height:1.2,bevel:0.4,segments:48},on(6.6),{rotate});
  add(name + " pad","Mesh",{kind:"cylinder",radius:5.8,height:1.2,segments:48},on(6.9),{rotate});
};
bud("Left bud",[-13,0,19],-10,0);
bud("Right bud",[13,0,19],10,0);
bud("Loose bud",[2,-42,9],80,-100);
const pins = [
  {on:"Lid",label:"Hinged lid"},
  {on:"Loose bud",label:"Earbud"},
  {on:"Loose bud tip",label:"Silicone ear tip"},
  {on:"Loose bud pad",label:"Touch grille"},
  {on:"Status light",label:"Charge light"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:28},
  studio:{materials,ground:0.6,exposure:1.05,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:20,intensity:1.25},shadows:{softness:0.45,occlusion:0.85,radius:12}}});
```

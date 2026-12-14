---
name: product-speaker
description: "Run this to draw a fabric smart speaker cut open to show its woofer and tweeter."
---

# Smart speaker

`colour` tints the fabric cover. `finish` is the tweeter: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#7a828c";
const finish = "aluminum";
const angle = 40;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"One small speaker that fills the room from every side"});
const materials = [
  {name:"Fabric",color:colour,pattern:{kind:"fabric",pitch:0.3,strength:0.6,bump:0.8},roughness:0.95},
  {name:"Cut",color:"#1c1d20",roughness:0.8},
  {name:"Top",finish:"plastic",color:"#202226",roughness:0.45,coat:0.2},
  {name:"Metal",finish,roughness:0.25,grain:{kind:"turned",pitch:0.08,strength:0.4}},
  {name:"Cone",color:"#2e3035",pattern:{kind:"carbon",pitch:0.6,strength:0.5},roughness:0.5},
  {name:"Rubber",finish:"rubber",color:"#141517"},
  {name:"Magnet",finish:"steel",roughness:0.35},
  {name:"Ring",color:"#47c6ff",emission:4},
  {name:"Key",color:"#d8dbe0",emission:1.2}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
add("Plinth","Rubber",{kind:"cylinder",radius:6.4,height:1.2,bevel:0.4,segments:72},[0,0,0.6]);
add("Cover","Fabric",{kind:"lathe",segments:96,sweep:270,wall:0.5,profile:[[0,0],[0,6.8],[0.8,7.4],[17.6,7.4],[18.4,6.9],[18.4,0]]},[0,0,1.2],{rotate:[0,0,90]});
add("Chassis","Cut",{kind:"cylinder",radius:6.85,height:0.5,sweep:270,segments:72},[0,0,11],{rotate:[0,0,90]});
add("Woofer","Cone",{kind:"lathe",segments:72,profile:[[0,0],[0,6],[0.5,6],[3.4,2.1],[4,2.1],[4,0]]},[0,0,2.6]);
add("Surround","Rubber",{kind:"torus",radius:5.9,tube:0.45,segments:72},[0,0,2.8]);
add("Magnet","Magnet",{kind:"cylinder",radius:2.6,height:2.4,bevel:0.4,segments:48},[0,0,7.8]);
add("Tweeter","Metal",{kind:"lathe",segments:48,profile:[[0,0],[0,2.6],[0.8,2.6],[1,1.9],[1.7,1],[1.9,0]]},[0,0,14.6]);
add("Tweeter body","Magnet",{kind:"cylinder",radius:2,height:2.6,segments:40},[0,0,13.3]);
add("Top","Top",{kind:"cylinder",radius:7.3,height:1,bevel:0.4,segments:96},[0,0,20.1]);
add("Light ring","Ring",{kind:"torus",radius:5.4,tube:0.32,segments:96},[0,0,20.6]);
add("Volume keys","Key",{kind:"box",size:[1.6,0.35,0.12]},[-2,0,20.62],{repeat:{count:2,step:[4,0,0]}});
add("Plus key","Key",{kind:"box",size:[0.35,1.6,0.12]},[2,0,20.62]);
const pins = [
  {on:"Woofer",label:"Down-firing woofer"},
  {on:"Tweeter",label:"Tweeter for clear voices"},
  {on:"Light ring",label:"Light ring shows it is listening"},
  {on:"Cover",label:"Recycled fabric cover"},
  {on:"Plus key",label:"Touch controls on top"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:24},
  studio:{materials,ground:0.6,exposure:1.05,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:-30,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:8}}});
```

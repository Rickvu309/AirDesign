---
name: product-game-controller
description: "Run this to draw a game controller with two thumbsticks, a pad, four buttons and rubber grips."
---

# Game controller

`colour` tints the shell. `finish` is the stick shafts and the home ring: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#356b8a";
const finish = "aluminum";
const angle = -78;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Built for marathon sessions: textured grips and quiet buttons"});
const materials = [
  {name:"Shell",color:colour,roughness:0.42,coat:0.3},
  {name:"Grip",color:"#2a2c31",pattern:{kind:"knurl",pitch:0.9,strength:0.5,bump:1},roughness:0.85},
  {name:"Dark",finish:"plastic",color:"#1d1f23",roughness:0.35,coat:0.5},
  {name:"Stick",finish:"rubber",color:"#26282c",pattern:{kind:"knurl",pitch:0.25,bump:0.6}},
  {name:"Metal",finish,roughness:0.2},
  {name:"Accent",color:"#f1ece2",roughness:0.3,coat:0.6},
  {name:"Glow",color:"#ffffff",emission:3}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
const half = [[0,7.6],[6,8.2],[11,7.8],[14.4,6],[15.8,2],[16.6,-3],[17.2,-8.4],[16.2,-12.4],[13.4,-14],[10.6,-12.8],[8.6,-8.4],[5,-5.6],[0,-5.6]];
const r = (v) => Math.round(v * 100) / 100 || 0;
const soften = (list) => list.flatMap((p,i) => {
  const q = list[(i + 1) % list.length];
  return [[r(p[0] * 0.75 + q[0] * 0.25),r(p[1] * 0.75 + q[1] * 0.25)],[r(p[0] * 0.25 + q[0] * 0.75),r(p[1] * 0.25 + q[1] * 0.75)]];
});
const outline = soften(soften([...half,...half.slice(1,-1).reverse().map(([x,y]) => [-x,y])]));
add("Body","Shell",{kind:"extrude",outline,height:3.6,bevel:1.6},[0,0,1.8]);
for (const s of [-1,1]) add((s < 0 ? "Left" : "Right") + " grip","Grip",{kind:"sphere",radius:3.4,segments:48},[13.1 * s,-9,1.3],{scale:[1.08,1.7,0.55],rotate:[0,0,-16 * s]});
add("Face plate","Dark",{kind:"box",size:[10,4.6,0.3],bevel:0.15},[0,2.3,3.7]);
for (const [name,x,y] of [["Left stick",-6.4,-3.4],["Right stick",6.4,-3.4]]) {
  add(name + " well","Dark",{kind:"cylinder",radius:2.5,height:0.5,segments:48},[x,y,3.5]);
  add(name + " shaft","Metal",{kind:"cylinder",radius:0.7,height:1.4,segments:24},[x,y,4.3]);
  add(name,"Stick",{kind:"lathe",segments:48,profile:[[0,0],[0,2],[0.5,2.1],[1,1.9],[1,1.4],[0.8,0]]},[x,y,5]);
};
add("Pad","Dark",{kind:"box",size:[3.8,1.25,0.8],bevel:0.25},[-10.6,1.6,3.6]);
add("Pad cross","Dark",{kind:"box",size:[1.25,3.8,0.8],bevel:0.25},[-10.6,1.6,3.6]);
add("Buttons","Accent",{kind:"cylinder",radius:0.85,height:0.9,bevel:0.3,segments:32},[10.6,3.6,3.6],{repeat:{count:4,turn:90,center:[10.6,1.6,0]}});
add("Home button","Glow",{kind:"cylinder",radius:1,height:0.4,segments:32},[0,-1.9,3.65]);
add("Home ring","Metal",{kind:"torus",radius:1.15,tube:0.18,segments:32},[0,-1.9,3.8]);
add("Menu keys","Dark",{kind:"box",size:[1.4,0.6,0.4],bevel:0.2},[-6.6,4.6,3.65],{repeat:{count:2,step:[13.2,0,0]}});
add("Bumpers","Dark",{kind:"box",size:[7,1.6,1.4],bevel:0.6},[-10.2,8.4,3],{repeat:{count:2,step:[20.4,0,0]}});
add("Triggers","Dark",{kind:"box",size:[4.6,2.4,1.8],bevel:0.8},[-10.4,8.9,1.3],{rotate:[-20,0,0],repeat:{count:2,step:[20.8,0,0]}});
add("Port","Dark",{kind:"box",size:[2.2,0.6,0.7],bevel:0.25},[0,7.9,1.6]);
add("Lights","Glow",{kind:"box",size:[0.6,0.2,0.2]},[-1.5,-5.8,2],{repeat:{count:4,step:[1,0,0]}});
const pins = [
  {on:"Left stick",label:"Sticks that resist drift"},
  {on:"Buttons",label:"Quiet buttons"},
  {on:"Left grip",label:"Textured rubber grips"},
  {on:"Bumpers",label:"Mappable bumpers"},
  {on:"Home button",label:"One press to pair"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:38},
  studio:{materials,ground:0.6,exposure:1,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:-20,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:8}}});
```

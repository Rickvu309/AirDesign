---
name: product-drone
description: "Run this to draw a camera drone with four propellers, a gimbal camera and a swap-in battery."
---

# Camera drone

`colour` tints the body. `finish` is the motors and the gimbal arm: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#737a84";
const finish = "aluminum";
const angle = -64;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Steady 4K footage from a drone that flies itself home"});
const materials = [
  {name:"Shell",color:colour,roughness:0.38,coat:0.4},
  {name:"Dark",finish:"plastic",color:"#1f2125",roughness:0.4,coat:0.3},
  {name:"Prop",color:"#2b2d31",roughness:0.3,coat:0.5},
  {name:"Metal",finish,roughness:0.2,grain:{kind:"turned",pitch:0.06,strength:0.4}},
  {name:"Battery",color:"#2a2d33",pattern:{kind:"carbon",pitch:0.5,strength:0.4},roughness:0.4},
  {name:"Lens",finish:"glass",color:"#1d3b5c"},
  {name:"Red",color:"#ff3b30",emission:4},
  {name:"Green",color:"#33d17a",emission:4}
];
const blade = [[0.8,-0.7],[3,-0.95],[5.4,-0.7],[6.1,-0.15],[5.7,0.35],[3,0.6],[0.8,0.6]];
const prop = {kind:"extrude",height:0.2,outline:[...blade,...blade.map(([x,y]) => [-x,-y])]};
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
add("Body","Shell",{kind:"loft",power:3,segments:64,sections:[[0,4.4,6.6],[1,5.6,8.2],[3.4,5.8,8.4],[4.6,4.4,6.6]]},[0,0,5]);
add("Arms","Dark",{kind:"box",size:[27,1.8,1.2],bevel:0.5},[0,0,7.6],{rotate:[0,0,45]});
add("Cross arms","Dark",{kind:"box",size:[27,1.8,1.2],bevel:0.5},[0,0,7.6],{rotate:[0,0,-45]});
for (const [x,y] of [[9.5,9.5],[-9.5,9.5],[9.5,-9.5],[-9.5,-9.5]]) {
  const id = (y < 0 ? "Front " : "Rear ") + (x < 0 ? "left" : "right");
  add(id + " motor","Metal",{kind:"cylinder",radius:1.8,height:2.2,bevel:0.4,segments:40},[x,y,9.1]);
  add(id + " hub","Dark",{kind:"cylinder",radius:0.8,height:0.8,bevel:0.3,segments:24},[x,y,10.6]);
  add(id + " propeller","Prop",prop,[x,y,10.3],{rotate:[6,0,x * y > 0 ? 20 : -35]});
  add(id + " light",y < 0 ? "Red" : "Green",{kind:"sphere",radius:0.65,segments:16},[x,y,7.4]);
};
add("Battery","Battery",{kind:"box",size:[6.4,7.4,1.4],bevel:0.5},[0,1.6,10.2]);
add("Charge bars","Green",{kind:"box",size:[0.3,0.9,0.25],bevel:0.05},[-1.2,5.35,10.3],{repeat:{count:4,step:[0.8,0,0]}});
add("Gimbal mount","Dark",{kind:"box",size:[2,1.6,1.6],bevel:0.5},[0,-6,4.6]);
add("Gimbal arm","Metal",{kind:"tube",radius:0.35,points:[[0,-6,4],[1.9,-6.6,3.6],[1.9,-6.6,2.6]]},[0,0,0]);
add("Camera","Dark",{kind:"sphere",radius:1.8,segments:40},[0,-6.6,2.6],{scale:[1.05,1,0.9]});
add("Lens ring","Metal",{kind:"cylinder",radius:1,height:0.7,segments:32},[0,-8.4,2.6],{rotate:[90,0,0]});
add("Lens","Lens",{kind:"sphere",radius:0.75,segments:24},[0,-8.7,2.6],{scale:[1,0.4,1]});
for (const s of [-1,1]) add((s < 0 ? "Left" : "Right") + " skid","Dark",{kind:"tube",radius:0.4,points:[[4 * s,-4.4,5.3],[5.8 * s,-3.6,0.4],[5.8 * s,3.6,0.4],[4 * s,4.4,5.3]]},[0,0,0]);
const pins = [
  {on:"Camera",label:"3-axis gimbal, 4K camera"},
  {on:"Front right propeller",label:"Low-noise propellers"},
  {on:"Battery",label:"Swap-in battery for more flight time"},
  {on:"Rear left motor",label:"Brushless motors"},
  {on:"Front left light",label:"Lights you can see at night"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:24},
  studio:{materials,ground:0.6,exposure:1.02,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:-30,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:8}}});
```

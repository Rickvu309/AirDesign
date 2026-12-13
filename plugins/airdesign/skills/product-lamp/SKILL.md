---
name: product-lamp
description: "Run this to draw a desk lamp with a brass arm and a spun metal shade."
---

# Desk lamp

`colour` tints the shade. `finish` is the arm and the joints: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#2f4a3a";
const finish = "brass";
const angle = 24;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A sprung balanced arm over a cast base"});
const r = (v) => Math.round(v * 100) / 100 || 0;
const materials = [
  {name:"Enamel",color:colour,roughness:0.25,coat:0.8},
  {name:"Metal",finish,roughness:0.22,grain:{kind:"turned",pitch:0.6,strength:0.35}},
  {name:"Steel",finish:"chrome",roughness:0.12},
  {name:"Knurl",finish,roughness:0.3,pattern:{kind:"knurl",pitch:1.6,bump:0.8}},
  {name:"Inside",color:"#f4efe4",roughness:0.6,emission:0.7},
  {name:"Bulb",color:"#ffd9a0",emission:3},
  {name:"Cord",color:"#1d1d1f",roughness:0.8,pattern:{kind:"fabric",pitch:0.8,bump:0.5}}
];
const parts = [];
const add = (name,material,shape,at = [0,0,0],more = {}) => parts.push({name,material,shape,at,...more});
const deg = (a,b) => Math.atan2(b[0] - a[0],b[2] - a[2]) * 180 / Math.PI;
const P0 = [0,0,70],P1 = [120,0,340],P2 = [400,0,330];
add("Base","Enamel",{kind:"lathe",segments:72,profile:[[0,0],[0,92],[6,92],[12,86],[22,60],[30,38],[44,30],[50,30],[50,0]]});
add("Base ring","Metal",{kind:"cylinder",radius:93,height:5,bevel:1.5,segments:72},[0,0,2.5]);
add("Pivot block","Metal",{kind:"box",size:[30,36,24],bevel:4},[0,0,58]);
for (const [name,a,b] of [["Lower arm",P0,P1],["Upper arm",P1,P2]])
  for (const y of [-10,10]) add(`${name} ${y > 0 ? "a" : "b"}`,"Metal",{kind:"tube",radius:4.2,smooth:false,points:[[a[0],y,a[2]],[b[0],y,b[2]]]});
for (const [x,z] of [[16,105],[64,215]]) add(`Spring bar ${x}`,"Steel",{kind:"tube",radius:2.4,smooth:false,points:[[x,-21,z],[x,21,z]]});
for (const y of [-18,18]) add("Spring " + y,"Steel",{kind:"helix",radius:6,tube:1.1,height:120,turns:20,segments:12},[40,y,160],{rotate:[0,r(deg(P0,P1)),0]});
for (const [name,p,rad] of [["Base knob",P0,16],["Elbow knob",P1,13],["Head knob",P2,11]]) {
  add(name,"Knurl",{kind:"cylinder",radius:rad,height:12,bevel:1.5,segments:40},[p[0],-21,p[2]],{rotate:[90,0,0]});
  add(name + " axle","Steel",{kind:"cylinder",radius:3.5,height:52,segments:20},p,{rotate:[90,0,0]});
};
add("Elbow plate","Metal",{kind:"box",size:[30,30,30],bevel:6},P1);
add("Shade","Enamel",{kind:"lathe",segments:72,wall:1.6,profile:[[0,0],[0,22],[14,30],[46,56],[84,80],[112,88]]},[408,0,318],{rotate:[0,152,0]});
add("Shade lining","Inside",{kind:"lathe",segments:72,wall:1,profile:[[2,0],[2,20],[16,28],[48,54],[86,78],[110,85.6]]},[408,0,318],{rotate:[0,152,0]});
add("Shade rim","Metal",{kind:"torus",radius:88,tube:2.2,segments:32},[r(408 + 112 * 0.469),0,r(318 - 112 * 0.883)],{rotate:[0,152,0]});
add("Bulb","Bulb",{kind:"sphere",radius:24,segments:32},[r(408 + 62 * 0.469),0,r(318 - 62 * 0.883)]);
add("Switch","Metal",{kind:"cylinder",radius:6,height:16,bevel:1.5,segments:24},[r(408 - 8 * 0.883),0,r(318 + 8 * 0.469) + 18],{rotate:[0,152,0]});
add("Cord","Cord",{kind:"tube",radius:2.6,points:[[-80,0,6],[-40,0,8],[0,0,40],[118,0,322],[260,0,318],[388,0,312]]});
const pins = [
  {on:"Shade",label:"Enamel shade"},
  {on:"Spring 18",label:"Balance springs"},
  {on:"Elbow knob",label:"Knurled tension knob"},
  {on:"Upper arm a",label:"Twin brass arms"},
  {on:"Base",label:"Cast base"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:16},
  studio:{materials,ground:0.6,exposure:1.08,light:[-0.5,-1,0.55],
    environment:{preset:"softbox",rotation:20,intensity:1.2},shadows:{softness:0.45,occlusion:0.8,radius:80}}});
```

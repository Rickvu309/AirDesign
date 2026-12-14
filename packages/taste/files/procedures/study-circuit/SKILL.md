---
name: study-circuit
description: "Run this to wire a cell, a switch and a lamp and show the current flowing around the loop."
---

# Simple circuit

The arrows show conventional current from the positive terminal through the lamp and the closed switch back to the negative end. Electrons move the other way. The cell is cut open to show its layers.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Current flows from the cell through the lamp and the closed switch"});
const materials = [
  {name:"board",pattern:{kind:"wood",pitch:6},color:"#c99a63"},
  {name:"sleeve",color:"#1f5fa8",roughness:0.45},
  {name:"can",finish:"steel"},
  {name:"cathode",color:"#3a3634",roughness:0.9},
  {name:"separator",color:"#f1ead8",roughness:0.8},
  {name:"anode",color:"#a9adb3",roughness:0.75},
  {name:"brass",finish:"brass"},
  {name:"copper",finish:"copper"},
  {name:"slate",color:"#2d3338",roughness:0.7},
  {name:"glass",finish:"glass"},
  {name:"filament",color:"#ffb23a",emission:4},
  {name:"current",color:"#e0401a",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
add("Board","board",{kind:"box",size:[130,86,4],bevel:0.8},[0,0,-2]);
const cell = (name,material,radius,bore,height,z=0) =>
  add(name,material,{kind:"cylinder",radius,bore,height,sweep:270,segments:72},[0,28,11],{rotate:[0,-90,0]});
cell("Label sleeve","sleeve",9,8.6,40);
cell("Steel can","can",8.6,8.1,39.6);
cell("Cathode","cathode",8.1,4.8,38);
cell("Separator","separator",4.8,4.3,38);
cell("Anode paste","anode",4.3,0.8,37);
add("Current collector","brass",{kind:"cylinder",radius:0.8,height:39,segments:24},[0,28,11],{rotate:[0,-90,0]});
add("Positive terminal","can",{kind:"cylinder",radius:3,height:3,bevel:0.6,segments:40},[21.4,28,11],{rotate:[0,90,0]});
add("Negative cap","can",{kind:"cylinder",radius:7.4,height:1,segments:60},[-20.4,28,11],{rotate:[0,90,0]});
for (const x of [-27,27]) add("Clip "+x,"brass",{kind:"box",size:[2,14,16],bevel:0.4},[x,28,8]);
add("Switch base","slate",{kind:"box",size:[30,14,4],bevel:0.8},[0,-28,2]);
add("Hinge post","brass",{kind:"box",size:[3,6,9],bevel:0.3},[-11,-28,8.5]);
add("Jaw post","brass",{kind:"box",size:[3,6,9],bevel:0.3},[11,-28,8.5]);
add("Blade","brass",{kind:"box",size:[25,2.4,2],bevel:0.3},[0,-28,11]);
add("Handle","slate",{kind:"cylinder",radius:1.6,height:8,bevel:0.5,segments:24},[13,-28,16]);
add("Lamp holder","slate",{kind:"cylinder",radius:7,height:5,bevel:0.8,segments:48},[50,0,2.5]);
add("Lamp base","brass",{kind:"cylinder",radius:3.6,height:7,segments:40,bevel:0.3},[50,0,8.5]);
add("Bulb","glass",{kind:"lathe",segments:64,profile:[[0,3.4],[3,4.2],[8,8.4],[13,9],[18,7],[21,3],[22,0]]},[50,0,12]);
add("Filament","filament",{kind:"helix",radius:1.2,tube:0.28,height:5,turns:6,segments:12},[50,0,24],{rotate:[90,0,0]});
for (const s of [-1,1]) add("Lead "+s,"brass",{kind:"tube",points:[[50+s*1.8,0,13],[50+s*2.4,0,18],[50+s*2.5,0,24]],radius:0.25});
const wire = (name,points) => add(name,"copper",{kind:"tube",points,radius:1,segments:12,smooth:false});
wire("Wire to lamp",[[23,28,11],[27,28,11],[27,28,2],[50,28,2],[50,9,2]]);
wire("Wire to switch",[[50,-9,2],[50,-28,2],[14,-28,2]]);
wire("Wire to cell",[[-14,-28,2],[-50,-28,2],[-50,28,2],[-27,28,2],[-27,28,11],[-22,28,11]]);
const flow = (name,points) => add(name,"current",{kind:"arrow",radius:1.1,points});
flow("Current out",[[30,36,8],[46,36,8],[58,24,8],[58,8,8]]);
flow("Current through switch",[[58,-10,8],[58,-26,8],[48,-38,8],[18,-38,8]]);
flow("Current back",[[-18,-38,8],[-46,-38,8],[-58,-26,8],[-58,20,8],[-46,36,8],[-30,36,8]]);
const pins = [
  {on:"Positive terminal",label:"Positive terminal (+)"},
  {on:"Cathode",label:"Cell: chemical energy pushes charge"},
  {on:"Filament",label:"Filament glows as current passes"},
  {on:"Blade",label:"Closed switch completes the loop"},
  {on:"Current back",label:"Current returns to the negative end"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-62,elevation:42},studio:{materials,exposure:1.05,ground:0.3}});
```

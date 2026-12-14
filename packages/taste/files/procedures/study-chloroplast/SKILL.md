---
name: study-chloroplast
description: "Run this to open a chloroplast and show where the light reactions and the Calvin cycle happen."
---

# Chloroplast

The front half is cut away. Two membranes enclose the stroma. Thylakoids stack into grana joined by stroma lamellae. Light reactions on the thylakoid membranes make ATP and NADPH, which the Calvin cycle in the stroma uses to fix carbon dioxide into sugar. Starch stores it. Grana are enlarged and fewer than in a real chloroplast.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Light reactions run in the thylakoids, the Calvin cycle in the stroma"});
const materials = [
  {name:"outer",color:"#8cc56a",roughness:0.55},
  {name:"inner",color:"#4f9a3c",roughness:0.55},
  {name:"stroma",color:"#e3f0c2",roughness:0.75},
  {name:"thylakoid",color:"#2f7a2a",roughness:0.5},
  {name:"lamella",color:"#4c9a3a",roughness:0.5},
  {name:"starch",color:"#f4efe0",roughness:0.7},
  {name:"dna",color:"#7a4fa0",roughness:0.5},
  {name:"ribosome",color:"#3d3a52",roughness:0.6},
  {name:"light",color:"#ffc21a",roughness:0.4},
  {name:"energy",color:"#e0401a",roughness:0.4},
  {name:"carbon",color:"#1d2733",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const front = {kind:"box",at:[0,60,0],size:[200,120,200],subtract:true};
const shell = (outer,inner) => ({kind:"sculpt",resolution:96,primitives:[
  {kind:"ellipsoid",at:[0,0,0],radii:outer},{kind:"ellipsoid",at:[0,0,0],radii:inner,subtract:true},front]});
add("Outer membrane","outer",shell([60,30,26],[57.6,27.6,23.6]));
add("Inner membrane","inner",shell([55.4,25.4,21.4],[53,23,19]));
const face = -5;
add("Stroma","stroma",{kind:"sculpt",resolution:96,primitives:[{kind:"ellipsoid",at:[0,0,0],radii:[53,23,19]},
  {kind:"box",at:[0,60+face,0],size:[200,120,200],subtract:true}]});
const grana = [[-42,2,5],[-28,-7,6],[-24,9,4],[22,8,5],[34,-6,6],[46,3,4]];
grana.forEach(([x,z,n],i) =>
  add(`Granum ${i}`,"thylakoid",{kind:"cylinder",radius:5.5,height:1.6,segments:32},[x,face,z-1.1*(n-1)],{repeat:{count:n,step:[0,0,2.2]}}));
const link = [[0,1],[0,2],[2,3],[1,4],[3,4],[4,5],[3,5]];
link.forEach(([a,b],i) => add(`Lamella ${i}`,"lamella",{kind:"tube",points:[[grana[a][0],face,grana[a][1]],[grana[b][0],face,grana[b][1]]],radius:0.8,segments:10}));
add("Starch granule","starch",{kind:"sphere",radius:1,segments:32},[12,face,-12],{scale:[6,3.5,3.5]});
add("Chloroplast DNA","dna",{kind:"torus",radius:3,tube:0.7,segments:32},[-8,face,12],{rotate:[90,0,0]});
add("Ribosomes","ribosome",{kind:"sphere",radius:1,segments:12},[-16,face,-10],{repeat:{count:4,step:[3,0,-1.2]}});
add("Calvin cycle","carbon",{kind:"arrow",arc:[7,300],radius:0.8,head:4},[0,face+1.5,0],{rotate:[90,0,0]});
add("Sunlight","light",{kind:"arrow",radius:1.2,points:[[-78,30,4],[-60,14,8],[-42,face+3,9]]});
add("ATP and NADPH","energy",{kind:"arrow",radius:0.6,head:3,points:[[-18,face+2,6],[-12,face+2,5],[-7.5,face+2,3]]});
add("Carbon dioxide in","carbon",{kind:"arrow",radius:0.8,points:[[30,30,38],[12,14,22],[2,face+3,9]]});
add("Sugar to starch","energy",{kind:"arrow",radius:0.6,head:3,points:[[2,face+2,-6.5],[5,face+2,-8.5],[8,face+2,-10.5]]});
const pins = [
  {on:"Outer membrane",label:"Outer membrane"},
  {on:"Inner membrane",label:"Inner membrane"},
  {on:"Granum 1",label:"Grana: thylakoid stacks run the light reactions"},
  {on:"Sunlight",label:"Sunlight drives them, making ATP and NADPH"},
  {on:"Calvin cycle",label:"Calvin cycle in the stroma fixes carbon dioxide"},
  {on:"Starch granule",label:"Starch stores the sugar made"},
  {on:"Chloroplast DNA",label:"Own DNA and ribosomes"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:76,elevation:24},studio:{materials,exposure:1.05,ground:0}});
```

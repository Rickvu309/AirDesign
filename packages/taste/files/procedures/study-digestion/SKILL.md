---
name: study-digestion
description: "Run this to trace the path food takes through the digestive system, from mouth to anus."
---

# Digestive system

Food travels one joined tube: mouth, esophagus, stomach, small intestine, large intestine, rectum and anus. The liver makes bile and the gallbladder stores it, but food never passes through them. Arrows follow the food: down the esophagus, up the ascending colon, across and down. The body is a see-through outline. Organ sizes are simplified.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Food passes from mouth to anus through one long tract"});
const materials = [
  {name:"skin",color:"#f3d9c8",transmission:0.85,roughness:0.3},
  {name:"mouth",color:"#cf6b6f",roughness:0.5},
  {name:"gullet",color:"#d98a7c",roughness:0.5},
  {name:"stomach",color:"#e48e78",roughness:0.5},
  {name:"liver",color:"#8f3a2e",roughness:0.5},
  {name:"bile",color:"#5f9a3a",roughness:0.45},
  {name:"small",color:"#f2a487",roughness:0.55},
  {name:"large",color:"#7fa65a",roughness:0.6},
  {name:"rectum",color:"#4f7f8f",roughness:0.55},
  {name:"flow",color:"#1d2733",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) => parts.push({name,material,shape,at,...options});
add("Body","skin",{kind:"sculpt",resolution:64,blend:6,primitives:[
  {kind:"ellipsoid",at:[0,0,104],radii:[13,15,16]},
  {kind:"capsule",points:[[0,0,92],[0,0,78]],radius:6},
  {kind:"capsule",points:[[-24,0,70],[24,0,70]],radius:9},
  {kind:"capsule",points:[[0,0,64],[0,0,10],[0,0,-30]],radius:[29,25,28]},
  {kind:"box",at:[0,0,-50],size:[80,60,30],subtract:true,blend:0}
]});
add("Mouth","mouth",{kind:"sculpt",resolution:40,blend:2,primitives:[
  {kind:"ellipsoid",at:[0,7,97],radii:[6,5,3]},
  {kind:"capsule",points:[[0,6,97],[0,1,94],[0,-1,88]],radius:[2.6,2.4,2.2]}
]});
add("Esophagus","gullet",{kind:"tube",points:[[0,-1,88],[0,-2,76],[2,-2,64],[6,-1,56]],radius:2});
add("Stomach","stomach",{kind:"sculpt",resolution:64,blend:4,primitives:[
  {kind:"capsule",points:[[6,-1,56],[13,0,57],[18,0,46],[15,0,36],[8,0,32],[2,0,32]],radius:[2.4,8.5,9.5,7.5,5,3]}
]});
add("Liver","liver",{kind:"sculpt",resolution:56,blend:6,primitives:[
  {kind:"ellipsoid",at:[-10,3,51],radii:[15,9,10],rotate:[0,12,0]},
  {kind:"ellipsoid",at:[4,4,56],radii:[11,6,5]}
]});
add("Gallbladder","bile",{kind:"sculpt",resolution:32,primitives:[{kind:"ellipsoid",at:[-9,8,41],radii:[3,3,5],rotate:[0,-20,0]}]});
add("Duodenum","small",{kind:"tube",points:[[2,0,32],[-6,-1,31],[-9,-2,25],[-6,-2,19],[0,-1,18]],radius:2.6});
const coil = [[0,-1,18],[6,1,16]];
[14,10,6,2,-2,-6].forEach((z,i) => {
  const [a,b] = i%2 ? [14,-13] : [-13,14];
  coil.push([a,2+(i%3),z+0.6*(i%2)],[(a+b)/2+(i%3)-1,4-(i%2)*2,z-1.6],[b,2+((i+1)%3),z-0.5]);
});
coil.push([-13,2,-10],[-17,1,-13]);
add("Small intestine","small",{kind:"tube",points:coil,radius:1.8});
add("Large intestine","large",{kind:"sculpt",resolution:80,blend:2,primitives:[
  {kind:"sphere",at:[-19,0,-14],radius:5},
  {kind:"capsule",points:[[-19,0,-14],[-20,0,4],[-20,1,20],[-14,4,24],[0,5,22],[14,4,24],[23,1,23],[25,0,8],[24,0,-10],[18,0,-18],[8,0,-18]],radius:4.2},
  {kind:"capsule",points:[[-19,0,-17],[-18,0,-22],[-16,1,-25]],radius:1.2}
]});
add("Rectum","rectum",{kind:"tube",points:[[8,0,-18],[2,0,-21],[0,0,-28],[0,0,-34]],radius:3.6});
const flow = (name,points) => add(name,"flow",{kind:"arrow",radius:0.9,points});
flow("Swallowing",[[-5,8,90],[-5,6,78],[-3,6,67]]);
flow("Up the colon",[[-27,6,-10],[-28,6,4],[-27,6,16]]);
flow("Across the colon",[[-12,12,30],[0,13,31],[12,12,30]]);
flow("Down the colon",[[32,6,16],[33,6,2],[32,6,-10]]);
flow("Out",[[0,0,-36],[0,0,-42],[0,0,-48]]);
const pins = [
  {on:"Mouth",label:"Mouth: teeth chew, saliva starts digestion"},
  {on:"Esophagus",label:"Esophagus carries food down"},
  {on:"Stomach",label:"Stomach churns food with acid"},
  {on:"Liver",label:"Liver makes bile, stored in the gallbladder"},
  {on:"Small intestine",label:"Small intestine absorbs nutrients"},
  {on:"Large intestine",label:"Large intestine takes back water"},
  {on:"Rectum",label:"Rectum and anus: waste leaves"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:90,elevation:10},studio:{materials,exposure:1.05,ground:0}});
```

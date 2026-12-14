---
name: study-plant-cell
description: "Run this to open a plant cell and compare its wall, vacuole and chloroplasts with an animal cell."
---

# Plant cell

The front half of the cell is removed. A plant cell has a cellulose wall outside its membrane, a large central vacuole and chloroplasts. An animal cell has none of these (see `study-animal-cell`). Organelles are enlarged and fewer than in a real cell.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A wall, a vacuole and chloroplasts set a plant cell apart"});
const materials = [
  {name:"wall",color:"#7fae4a",roughness:0.7},
  {name:"membrane",color:"#e8c65a",roughness:0.6},
  {name:"cytoplasm",color:"#e9f3d6",roughness:0.7},
  {name:"vacuole",color:"#9cc9e8",roughness:0.3},
  {name:"nucleus",color:"#7a5ca8",roughness:0.5},
  {name:"nucleolus",color:"#3f2a66",roughness:0.5},
  {name:"chloroplast",color:"#3e8f2c",roughness:0.5},
  {name:"granum",color:"#1f5a1a",roughness:0.5},
  {name:"mitochondrion",color:"#d8642f",roughness:0.55},
  {name:"golgi",color:"#e0a22a",roughness:0.55},
  {name:"er",color:"#c77fb0",roughness:0.6}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const L = 110, W = 70, H = 60, t = 4;
const open = {kind:"box",size:[L+20,W,H+20],at:[0,W/2,0]};
const slab = (inset,h,bevel=0) => ({kind:"box",size:[L-2*inset,W-2*inset,h-2*inset],bevel});
add("Cell wall","wall",{kind:"boolean",op:"subtract",shapes:[slab(0,H,5),slab(t,H,2),open]});
add("Cell membrane","membrane",{kind:"boolean",op:"subtract",shapes:[slab(t,H),slab(t+0.8,H),open]});
add("Cytoplasm","cytoplasm",{kind:"box",size:[L-2*t-2,W/2-t-1,H-2*t-2],bevel:2},[0,-(W/2-t-1)/2,0]);
const front = 0.4;
const cutBlob = (name,material,radius,at,scale) =>
  add(name,material,{kind:"sphere",radius,segments:48,sweep:180},[at[0],front,at[2]],{scale,rotate:[0,0,180]});
cutBlob("Central vacuole","vacuole",1,[10,0,0],[36,24,19]);
cutBlob("Nucleus","nucleus",9,[-34,0,9],[1,1,1]);
cutBlob("Nucleolus","nucleolus",3.2,[-33,0,10],[1,1,1]);
const chloroplast = (i,x,z,turn) => {
  add("Chloroplast "+i,"chloroplast",{kind:"sphere",radius:1,segments:32,sweep:180},[x,front,z],{scale:[8,4,4],rotate:[0,turn,180]});
  for (let k=-2;k<=2;k++) add("Granum "+i+" "+k,"granum",{kind:"cylinder",radius:1.4,height:2.2,segments:16},
    [x+k*2.9*Math.cos(turn*Math.PI/180),front+0.2,z-k*2.9*Math.sin(turn*Math.PI/180)],{rotate:[90,0,0]});
};
chloroplast(1,-40,-14,10);
chloroplast(2,40,-19,-8);
chloroplast(3,-16,-21,0);
chloroplast(4,46,16,20);
chloroplast(5,-14,20,-15);
chloroplast(6,20,22,8);
chloroplast(7,47,-2,90);
chloroplast(8,12,-22,-4);
add("Mitochondrion","mitochondrion",{kind:"sphere",radius:1,segments:32,sweep:180},[-44,front,-2],{scale:[4,2.6,2.6],rotate:[0,70,180]});
for (let k=0;k<4;k++) add("Golgi "+k,"golgi",{kind:"tube",points:[[-26+k*2.2,front+0.6,-8],[-23+k*2.2,front+0.6,-13],[-19+k*2.2,front+0.6,-14]],radius:0.9,segments:10});
add("Rough ER","er",{kind:"tube",points:[[-46,front+0.6,12],[-48,front+0.6,4],[-45,front+0.6,-4],[-38,front+0.6,-7]],radius:1.1,segments:12});
const pins = [
  {on:"Cell wall",label:"Cell wall of cellulose gives shape"},
  {on:"Cell membrane",label:"Cell membrane"},
  {on:"Central vacuole",label:"Large central vacuole stores water"},
  {on:"Chloroplast 4",label:"Chloroplasts make sugar from light"},
  {on:"Nucleus",label:"Nucleus holds the DNA"},
  {on:"Mitochondrion",label:"Mitochondrion releases energy"},
  {on:"Golgi 2",label:"Golgi body packages proteins"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:68,elevation:30},studio:{materials,exposure:1.06,ground:0.2}});
```

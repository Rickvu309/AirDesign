---
name: study-strata
description: "Run this to read a gap in the rock record where younger beds rest on tilted strata."
---

# Angular unconformity

Ask which events came first. Older beds tilted and eroded before younger sediment covered them. The dark line marks the contact. Its thickness does not measure elapsed time.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"An angular unconformity marks missing time"});
const materials = [
  {name:"sand",color:"#d89c60",roughness:0.68},
  {name:"clay",color:"#a95d42",roughness:0.68},
  {name:"shale",color:"#4c6670",roughness:0.68},
  {name:"ochre",color:"#c27c49",roughness:0.68},
  {name:"silt",color:"#85a199",roughness:0.68},
  {name:"chalk",color:"#f1d49c",roughness:0.68},
  {name:"contact",color:"#393537",roughness:0.68},
  {name:"cap",color:"#718473",roughness:0.68}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const width = 74, depth = 76, dip = 0.55;
const bed = (name,material,outline) =>
  add(name,material,{kind:"extrude",outline,height:depth},[0,0,0],{rotate:[90,0,0]});
const clip = (ring,level,side) => {
  const distance = ([x,z]) => side*(z+dip*x-level);
  const cut = [];
  ring.forEach((p,i)=>{
    const q = ring[(i+1)%ring.length], a = distance(p), b = distance(q);
    if (a>=0) cut.push(p);
    if (a*b<0) cut.push(p.map((v,j)=>v+(q[j]-v)*a/(a-b)));
  });
  return cut;
};
const base = [[-width,-49],[width,-49],[width,0],[-width,0]];
const palette = ["shale","silt","clay","sand","chalk","ochre"];
let level = -90;
for (let i=0;level<dip*width;i++) {
  const top = level+[9,4,12,15,2,6][i%6];
  const outline = clip(clip(base,level,1),top,-1);
  if (outline.length) bed("Older bed "+i,palette[i%6],outline);
  level = top;
};
const layer = (name,material,a,b) => bed(name,material,[[-width,a],[width,a],[width,b],[-width,b]]);
layer("Erosion surface","contact",0,1.8);
layer("Basal bed","sand",1.8,10);
layer("Fine bed","clay",10,12);
layer("Younger bed","shale",12,21);
layer("Lamina","silt",21,23);
layer("Pale bed","chalk",23,34);
bed("Weathered top","cap",[[-74,34],[74,34],[74,39],[48,41],[26,39],[9,40],
  [-4,39],[-31,42],[-60,40],[-74,41]]);
for (let i=0;i<32;i++) {
  const x = -71+i*4.55, z = 4+3.8*(0.5+0.5*Math.sin(i*2.7));
  add("Clast "+i,palette[i%3],{kind:"sphere",radius:1,segments:12},[x,38,z],
    {scale:[1.2+0.7*Math.sin(4*i),0.24,0.7+0.3*Math.cos(i)],rotate:[0,17*Math.sin(i),0]});
};
const pins = [
  {on:"Older bed 3",label:"Older beds tilted before erosion"},
  {on:"Erosion surface",label:"Angular unconformity"},
  {on:"Basal bed",label:"Pebbles in the first new bed"},
  {on:"Younger bed",label:"Younger beds lie flat"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:62,elevation:23},studio:{materials,exposure:1.04,ground:0.23}});
```

---
name: study-flower
description: "Run this to compare pollen production and reception in a flower."
---

# Flower

A schematic flower with a single carpel. Follow the style from the stigma down to the ovary. Two front petals and their stamens are removed to expose the centre. The blue arrow carries pollen from an anther to the stigma.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Pollen moves from anther to stigma"});
const materials = [
  {name:"petal",color:"#ed6960",roughness:0.68},
  {name:"light",color:"#f89375",roughness:0.68},
  {name:"stem",color:"#64893f",roughness:0.68},
  {name:"tip",color:"#c2c33a",roughness:0.68},
  {name:"filament",color:"#ffcf72",roughness:0.68},
  {name:"pollen",color:"#e38a17",roughness:0.68}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const repeat = {count:5,turn:-360/7};
const blade = (name,material,rows,count,turn,start) => {
  const vertices = [], faces = [];
  const point = (x,y,z) => [x,y,z].map(v=>Math.round(100*v)/100);
  rows.forEach(([x,w,z,curl],i)=>{
    for (let j=0;j<12;j++) {
      const a = j*Math.PI/6, t = Math.cos(a);
      vertices.push(point(x,-w*t,z+curl*t*t+1.25*Math.sin(a)+t*x*0.07));
      const u = 12*i+j, v = 12*i+(j+1)%12;
      if (i) faces.push([u-12,v-12,v,u]);
    }
  });
  const end = vertices.length-12;
  for (let i=1;i<11;i++) faces.push([0,i+1,i],[end,end+i,end+i+1]);
  const options = {rotate:[0,0,start],repeat:{count,turn}};
  add(name,material,{kind:"mesh",vertices,faces,subdivide:2},[0,0,0],options);
};
const rows = [[3,1,0,0],[10,5,4,1],[20,10,16,3],[31,16,26,5],
  [44,21,33,7],[55,22,35,5],[63,15,34,3],[67,3,32,1]];
blade("Petal","petal",rows,5,repeat.turn,-167.14);
blade("Sepal","stem",[[1,2,-4,0],[10,8,-3,2],[21,7,2,2],[34,1,9,0]],7,repeat.turn,-90);
for (const s of [-0.5,0,0.5]) {
  const points = rows.slice(0,-1).map(([x,w,z,c])=>[x,-w*s,z+c*s*s+1.1+s*x*0.07]);
  add("Petal vein "+s,"light",{kind:"tube",points,radius:0.46,segments:8},
    [0,0,0],{rotate:[0,0,-167.14],repeat});
};
add("Stem","stem",{kind:"tube",points:[[3,0,-43],[0,0,-23],[0,0,-2]],radius:3.6});
add("Ovary","stem",{kind:"loft",sections:[[-6,4,4],[0,9,9],[9,10,10],[16,7,7],[20,3,3],[22,2.2,2.2]]});
add("Style","tip",{kind:"tube",points:[[0,0,19],[0,0,36],[0,0,54]],radius:2.15});
add("Stigma","tip",{kind:"loft",sections:[[51,2,2],[54,4,4],[56,6,6],[58,5,5],[59,2,2]]});
const ring = {rotate:[0,0,-167.14],repeat};
add("Filament","filament",{kind:"tube",radius:1.1,segments:16,
  points:[[7,0,2],[11,0,14],[15,0,29],[20,0,41]]},[0,0,0],ring);
for (const side of [-1,1]) {
  add("Anther "+side,"pollen",{kind:"loft",sections:[
    [37,1,1,18,-side],[39,2.2,1.8,19,-side*1.5],[44,2.3,2,21,-side*1.6],
    [48,1.9,1.6,23,-side*1.4],[49,0.8,0.7,23,-side]
  ],segments:20},[0,0,0],ring);
};
const turn = ([x,y,z]) => [x*-0.975-y*0.223,y*0.975-x*0.223,z].map(v=>Math.round(10*v)/10);
const route = [[22,0,50],[28,0,64],[22,0,78],[10,0,80],[3,0,62]].map(turn);
materials.push({name:"path",color:"#2f5f9e",roughness:0.4});
add("Pollen path","path",{kind:"arrow",points:route,radius:1.5});
for (const [i,p] of [[27,0,62],[25,0,74],[15,0,80]].entries()) add("Pollen grain "+i,"pollen",{kind:"sphere",radius:1.6},turn(p).map((v,i)=>i==2?v+2.4:v));
const pins = [
  {on:"Anther 1",label:"Anther produces pollen"},
  {on:"Filament",label:"Filament supports the anther"},
  {on:"Stigma",label:"Stigma receives pollen"},
  {on:"Pollen path",label:"Wind or insects carry pollen"},
  {on:"Style",label:"Pollen tubes grow through the style"},
  {on:"Ovary",label:"Ovary contains ovules"},
  {on:"Sepal",label:"Sepal protects the bud"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-90,elevation:19},studio:{materials,exposure:1.06,ground:0}});
```

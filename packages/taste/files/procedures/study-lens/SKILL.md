---
name: study-lens
description: "Run this to trace three rays through a converging lens and form a real, inverted image."
---

# Lens forming an image

The thin lens equation places the image: 1/f = 1/u + 1/v. Change the focal length `f` or the object distance `u` and the rays and image follow. An object beyond 2F gives a smaller image between F and 2F.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A converging lens forms a real, inverted image"});
const materials = [
  {name:"scale",color:"#eef1f4",roughness:0.7},
  {name:"glass",finish:"glass"},
  {name:"mount",color:"#145f76",roughness:0.6},
  {name:"axis",color:"#6b7785",roughness:0.6},
  {name:"focus",color:"#1d2733",roughness:0.5},
  {name:"object",color:"#2f9e4f",roughness:0.45},
  {name:"image",color:"#e0861f",roughness:0.45},
  {name:"ray",color:"#e0401a",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const f = 30, u = 75, v = u*f/(u-f), h = 24, hi = -h*v/u, axis = 40;
add("Lens","glass",{kind:"lathe",segments:80,profile:[
  [-4.5,0],[-4.3,6],[-3.6,12],[-2.4,18],[-0.8,22],[0.8,22],[2.4,18],[3.6,12],[4.3,6],[4.5,0]
]},[0,0,axis],{rotate:[0,90,0]});
add("Lens ring","mount",{kind:"torus",radius:22.4,tube:1.1,segments:72},[0,0,axis],{rotate:[0,90,0]});
add("Principal axis","axis",{kind:"tube",points:[[-u-12,0,axis],[v+18,0,axis]],radius:0.3,segments:8,smooth:false});
const marks = [["2F",-2*f],["F",-f],["F",f],["2F",2*f]];
marks.forEach(([name,x],i)=>{
  add("Mark "+i,"focus",{kind:"sphere",radius:1.3,segments:16},[x,0,axis]);
  add("Tick "+i,"axis",{kind:"tube",points:[[x,0,axis],[x,0,axis-26.5]],radius:0.2,segments:8,smooth:false});
});
add("Scale","scale",{kind:"box",size:[u+v+30,1,7],bevel:0.3},[(v-u)/2,0,axis-30],
  {print:marks.map(([text,x])=>({text,size:3.6,at:[x-(v-u)/2,0.5,0],facing:"+y",color:"#1d2733"}))});
add("Object","object",{kind:"arrow",radius:1.8,head:6,points:[[-u,0,axis],[-u,0,axis+h]]});
add("Image","image",{kind:"arrow",radius:1.8,head:5,points:[[v,0,axis],[v,0,axis+hi]]});
const tip = [-u,0,axis+h], img = [v,0,axis+hi];
const ray = (name,bend) => {
  if (bend) add(name+" in","ray",{kind:"tube",points:[tip,bend],radius:0.6,segments:12,smooth:false});
  add(name,"ray",{kind:"arrow",radius:0.6,head:3.5,points:[bend??tip,img]});
};
ray("Parallel ray",[0,0,axis+h]);
ray("Central ray");
ray("Focal ray",[0,0,axis+hi]);
const pins = [
  {on:"Object",label:"Object beyond 2F"},
  {on:"Lens",label:"Converging lens"},
  {on:"Parallel ray",at:[18,0,axis+h-18*(h-hi)/v],label:"Ray parallel to the axis bends through F"},
  {on:"Central ray",at:[-40,0,axis+h-35*(h-hi)/(u+v)],label:"Ray through the centre goes straight"},
  {on:"Focal ray in",label:"Ray through F leaves parallel"},
  {on:"Image",label:"Real image: inverted and smaller"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:90,elevation:10},studio:{materials,exposure:1.1,ground:0.3}});
```

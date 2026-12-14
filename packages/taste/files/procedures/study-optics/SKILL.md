---
name: study-optics
description: "Run this to trace three parallel rays through a converging lens to the focal plane."
---

# Optics bench

Use the thin lens approximation in air. The central ray follows the optical axis. Change the focal length to move the screen and keep all three rays in focus. The lens thickness and beam widths are exaggerated.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Parallel rays meet at the focus"});
const materials = [
  {name:"base",color:"#253747",roughness:0.68},
  {name:"rail",finish:"aluminum"},
  {name:"barrel",finish:"steel"},
  {name:"gold",finish:"brass"},
  {name:"edge",color:"#145f76",roughness:0.68},
  {name:"glass",finish:"glass"},
  {name:"ray",color:"#ef4519",roughness:0.68},
  {name:"screen",color:"#eee1c4",roughness:0.68}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const focal = 65, axis = 39;
const box = (name,material,size,at,bevel) => add(name,material,{kind:"box",size,bevel},at);
const along = (name,material,shape,x) => add(name,material,shape,[x,0,axis],{rotate:[0,90,0]});
const length = 122+focal, centre = focal/2-49;
box("Bench","base",[length,24,6],[centre,0,0],1.2);
for (const s of [-1,1])
  box("Rail "+s,"rail",[length-2,4,3],[centre,s*7,4],0.6);
add("Scale","gold",{kind:"box",size:[0.38,3,0.2]},[-99,7,5.5],
  {repeat:{count:Math.floor((length-15)/2),step:[2,0,0]}});
for (const x of [-86,0,focal]) {
  box("Slider "+x,"edge",[13,21,4],[x,0,7.5],1);
  add("Post "+x,"barrel",{kind:"cylinder",radius:2.4,height:15,bevel:0.3},[x,0,16]);
};
box("Ray box","base",[29,23,36],[-86,0,axis],2);
box("Aperture plate","gold",[2,22,35],[-71,0,axis],0.55);
add("Vent","rail",{kind:"box",size:[0.7,0.4,14]},[-96,11.5,axis],
  {repeat:{count:9,step:[2.45,0,0]}});
add("Lens mount","edge",{kind:"cylinder",radius:21,bore:18,height:4,
  segments:72,bevel:0.5,sweep:180},[0,0,axis],{rotate:[-90,0,90]});
along("Convex lens","glass",{kind:"lathe",segments:80,profile:[
  [-5,0],[-4.8,5],[-4,10],[-2.6,15],[-1,19],[1,19],[2.6,15],[4,10],[4.8,5],[5,0]
]},0);
box("Screen","screen",[2,38,40],[focal+1,0,axis],0.8);
box("Backing","edge",[2,40,42],[focal+3,0,axis],0.85);
for (const h of [-12,0,12]) {
  const line = (name,a,b) => add(name,"ray",{kind:"tube",points:[a,b],radius:0.62,segments:12});
  line("Incident "+h,[-70,0,axis+h],[0,0,axis+h]);
  line("Refracted "+h,[0,0,axis+h],[focal,0,axis]);
};
add("Focus","ray",{kind:"sphere",radius:2.4},[focal,0,axis]);
const pins = [
  {on:"Ray box",label:"Ray box"},
  {on:"Incident 12",label:"Parallel incident rays"},
  {on:"Convex lens",label:"Converging lens"},
  {on:"Refracted -12",label:"Refracted ray"},
  {on:"Focus",label:"Focus on the screen"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-109,elevation:17},studio:{materials,exposure:1.12,ground:0.28}});
```

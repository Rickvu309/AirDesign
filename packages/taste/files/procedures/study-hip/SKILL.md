---
name: study-hip
description: "Run this to show how the head of the femur fits the socket of the hip bone."
---

# Hip joint

The bones are pulled apart along the socket axis. Set gap to 0 to seat the head. The rim and cartilage are simplified. Ligaments and the joint capsule are omitted.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"The hip is a ball-and-socket joint"});
const materials = [
  {name:"bone",color:"#e3bf91",roughness:0.68},
  {name:"shaft",color:"#f4d5a3",roughness:0.68},
  {name:"rim",color:"#af6859",roughness:0.68},
  {name:"cartilage",color:"#95cbc8",roughness:0.68}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const gap = 36;
const oval = (at,radii,angle=0) => ({kind:"ellipsoid",at,radii,rotate:[0,angle,0]});
const bone = (points,radius) => ({kind:"capsule",points,radius});
const hip = [
  oval([-19,0,10],[19,30,30],-10),
  oval([-23,-6,42],[15,44,40],-12),
  bone([[-21,-38,58],[-27,-24,76],[-31,3,84],[-27,24,77],[-17,34,62]],[6,7,7,7,6]),
  bone([[-18,-16,1],[-17,-25,-25],[-19,-20,-49],[-28,-2,-52],[-44,20,-45]],[16,14,14,9,7]),
  bone([[-14,15,0],[-19,27,-14],[-39,30,-20],[-44,20,-44]],[13,10,8,7]),
  {...oval([0,0,0],[23,23,23]),subtract:true,blend:1}
];
add("Hip bone","bone",{kind:"sculpt",primitives:hip,blend:11,resolution:86});
const axis = {rotate:[0,90,0]};
add("Acetabular labrum","rim",{kind:"torus",radius:22,tube:2.4,segments:60},[-5,0,0],axis);
const arc = (r,a,b) => Array.from({length:31},(_,i)=>{
  const t = (a+(b-a)*i/30)*Math.PI/180;
  return [r*Math.cos(t),r*Math.sin(t)].map(n=>Math.round(n*1000)/1000);
});
add("Acetabulum","cartilage",{kind:"lathe",segments:60,
  profile:[...arc(23.6,104,158),...arc(21.6,158,104)]},[0,0,0],axis);
add("Femoral head","shaft",{kind:"sphere",radius:20,segments:64},[gap,0,0]);
add("Articular cartilage","cartilage",{kind:"lathe",segments:64,
  profile:[...arc(21,84,180),...arc(19.8,180,84)]},[gap,0,0],{rotate:[0,57,0]});
add("Femur","shaft",{kind:"sculpt",resolution:74,blend:7,primitives:[
  bone([[9,0,-7],[25,0,-21],[43,0,-33]],[14,12,18]),
  oval([47,-2,-24],[13,16,22],16),
  oval([27,-5,-42],[8,10,11],-28),
  bone([[40,0,-35],[41,0,-60],[37,0,-102]],[17,13,12])
]},[gap,0,0]);
const pins = [
  {on:"Hip bone",label:"Hip bone"},
  {on:"Acetabulum",label:"Acetabulum forms the socket"},
  {on:"Acetabular labrum",label:"Labrum deepens the socket"},
  {on:"Femoral head",label:"Femoral head forms the ball"},
  {on:"Femur",label:"Femur bears weight"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:54,elevation:16},studio:{materials,exposure:1.1,ground:0}});
```

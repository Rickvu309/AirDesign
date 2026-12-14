---
name: study-heart
description: "Run this to cut open the heart and trace blood through its four chambers to the lungs and body."
---

# Heart, frontal cutaway

The patient's right is on the left of the slide. A box carves away the front of the sculpted wall, so the four chambers, the septum and the valve rings show. Each blood path is one arrow: blue for oxygen-poor blood from the body to the lungs, orange for oxygen-rich blood from the lungs to the body. Keep each arrow through its valves when you move a chamber.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"The right side pumps blood to the lungs, the left side to the body"});
const materials = [
  {name:"muscle",color:"#b75444",roughness:0.7},
  {name:"artery",color:"#d33327",roughness:0.6},
  {name:"vein",color:"#406c9d",roughness:0.6},
  {name:"valve",color:"#f3dccb",roughness:0.6},
  {name:"chamber",color:"#7d2f2a",roughness:0.8},
  {name:"poor",color:"#2350c8",roughness:0.35},
  {name:"rich",color:"#ff7a45",roughness:0.35}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const oval = (at,radii,angle=0,subtract=false) => ({kind:"ellipsoid",at,radii,rotate:[0,angle,0],subtract});
const hole = (a,b,radius) => ({kind:"capsule",points:[a,b],radius,subtract:true,blend:2});
add("Heart wall","muscle",{kind:"sculpt",resolution:96,blend:6,primitives:[
  oval([4,0,-12],[40,28,44],-25),
  {kind:"sphere",at:[-30,0,26],radius:20},
  oval([16,6,32],[24,16,14]),
  oval([-30,0,26],[15,14,15],0,true),
  oval([16,6,32],[19,11,10],0,true),
  oval([-14,0,-8],[12,20,24],-20,true),
  oval([17,0,-14],[11,18,30],-25,true),
  hole([-26,0,14],[-18,0,2],7),
  hole([16,4,24],[17,2,8],6),
  hole([-8,-2,4],[-4,0,38],6),
  hole([10,0,0],[6,4,36],6),
  {kind:"box",at:[0,-62,0],size:[220,120,220],subtract:true,blend:0}
]});
const lining = (name,at,size,angle) =>
  add(name,"chamber",{kind:"sphere",radius:1,segments:32},at,{scale:size,rotate:[0,angle,0]});
lining("Right atrium",[-30,11,26],[12,1.5,12],0);
lining("Right ventricle",[-14,16,-8],[9,1.5,19],-20);
lining("Left atrium",[16,14,32],[15,1.5,8],0);
lining("Left ventricle",[17,14,-14],[8,1.5,24],-25);
const tube = (name,material,radius,points) => add(name,material,{kind:"tube",radius,points,segments:24});
tube("Superior vena cava","vein",9,[[-31,8,40],[-32,8,78]]);
tube("Inferior vena cava","vein",9,[[-31,12,8],[-33,14,-34]]);
tube("Aorta","artery",10,[[6,10,30],[4,10,58],[14,14,72],[30,18,64],[36,20,36],[36,22,-6]]);
tube("Pulmonary trunk","vein",8,[[-4,6,32],[0,6,52],[14,8,60],[34,10,58]]);
for (const z of [24,36]) tube("Pulmonary vein "+z,"artery",4.5,[[32,10,z],[54,10,z]]);
const valve = (name,at,angle) =>
  add(name,"valve",{kind:"torus",radius:7,tube:1.3,segments:32},at,{rotate:[0,angle,0]});
valve("Tricuspid valve",[-22,0,8],-50);
valve("Mitral valve",[16,3,16],5);
valve("Aortic valve",[8,2,18],-12);
valve("Pulmonary valve",[-6,-1,22],10);
const flow = (name,material,points) => add(name,material,{kind:"arrow",points,radius:2.2,head:10});
flow("Oxygen-poor blood","poor",[[-33,-4,84],[-31,-4,46],[-29,-4,24],[-21,-4,6],[-15,-4,-14],[-10,-4,-24],
  [-5,-4,-18],[-4,-4,0],[-5,-4,22],[-3,-4,40],[4,-4,54],[16,-4,60],[30,-4,58]]);
flow("Oxygen-rich blood","rich",[[60,-4,30],[38,-4,30],[20,-4,30],[16,-4,14],[18,-4,-6],[21,-4,-26],
  [16,-4,-32],[11,-4,-18],[9,-4,2],[7,-4,22],[5,-4,42],[7,-4,60],[16,-4,74],[28,-4,72]]);
const pins = [
  {on:"Right atrium",label:"Right atrium"},
  {on:"Right ventricle",label:"Right ventricle pumps to the lungs"},
  {on:"Left atrium",label:"Left atrium"},
  {on:"Left ventricle",label:"Left ventricle pumps to the body"},
  {on:"Tricuspid valve",label:"Valves keep blood moving one way"},
  {on:"Aorta",label:"Aorta to the body"},
  {on:"Pulmonary trunk",label:"Pulmonary trunk to the lungs"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-90,elevation:10},studio:{materials,shadows:{occlusion:0.8},exposure:1.08,ground:0}});
```

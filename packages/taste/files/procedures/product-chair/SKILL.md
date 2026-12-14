---
name: product-chair
description: "Run this to draw a dining chair with a woven seat and a curved back on a walnut frame."
---

# Chair

`colour` tints the woven seat and back. `finish` is the metal of the ferrules: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#3e6b63";
const finish = "brass";
const angle = -52;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A woven seat and a curved back on a walnut frame"});
const r = (v) => Math.round(v * 1000) / 1000 || 0;
const materials = [
  {name:"Weave",color:colour,roughness:0.85,pattern:{kind:"fabric",pitch:1.1,strength:0.4,bump:0.7}},
  {name:"Walnut",color:"#6b4228",pattern:{kind:"wood",pitch:1.4,strength:0.5},roughness:0.35,coat:0.6},
  {name:"Metal",finish,roughness:0.2}
];
const parts = [];
const add = (name,material,shape,at = [0,0,0],more = {}) => parts.push({name,material,shape,at,...more});
const shell = (span,R,cy,z0,z1,t,lean) => {
  const vertices = [],faces = [],n = 16;
  for (let i = 0; i <= n; i++) {
    const a = (-span / 2 + span * i / n) * Math.PI / 180;
    for (const [d,z] of [[0,z0],[0,z1],[t,z1],[t,z0]]) vertices.push([r((R + d) * Math.sin(a)),r(cy + (R + d) * Math.cos(a) + lean * (z - z0)),r(z)]);
  }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k,b = i * 4 + (k + 1) % 4; faces.push([a,a + 4,b + 4,b]); }
  faces.push([0,1,2,3],[n * 4 + 3,n * 4 + 2,n * 4 + 1,n * 4]);
  return {kind:"mesh",vertices,faces,subdivide:2};
};
const leg = {kind:"lathe",segments:32,profile:[[0,0],[0,1.15],[42,1.7],[44,1.8],[44,0]]};
for (const x of [-1,1]) {
  add("Front leg " + x,"Walnut",leg,[x * 21,-19,0.6],{rotate:[-3,x * 4,0]});
  add("Back post " + x,"Walnut",{kind:"tube",radius:1.7,points:[[x * 21,20,1],[x * 20.4,20.6,22],[x * 20,21,44],[x * 19.6,24,64],[x * 19,28.6,84]]});
  add("Ferrule " + x,"Metal",{kind:"cylinder",radius:1.3,height:2.4,bevel:0.3,segments:24},[x * 21.2,-19.1,1.2]);
  add("Back ferrule " + x,"Metal",{kind:"cylinder",radius:1.85,height:2.4,bevel:0.3,segments:24},[x * 21,20,1.2]);
  add("Side rail " + x,"Walnut",{kind:"box",size:[2,38,5],bevel:0.6},[x * 20.4,0.5,40.5]);
  add("Stretcher " + x,"Walnut",{kind:"tube",radius:0.9,points:[[x * 21.6,-19.4,14],[x * 20.9,20.3,14]]});
};
add("Front rail","Walnut",{kind:"box",size:[40,2,5],bevel:0.6},[0,-18.6,40.5]);
add("Back rail","Walnut",{kind:"box",size:[38,2,5],bevel:0.6},[0,20.2,40.5]);
add("Cross stretcher","Walnut",{kind:"tube",radius:0.9,points:[[-21.2,0.5,14],[21.2,0.5,14]]});
add("Seat","Weave",{kind:"loft",power:5,segments:48,sections:[[0,22,21.6],[3.4,23.4,22.6],[6,23.2,22.2],[7.4,21.4,20.4]]},[0,0.4,42.6]);
add("Back","Weave",shell(66,40,-12,58,80,3.6,0.17));
add("Top rail","Walnut",shell(70,43.6,-12,79,83.4,2.4,0.17));
const pins = [
  {on:"Seat",label:"Woven wool seat"},
  {on:"Back",label:"Curved back"},
  {on:"Top rail",label:"Walnut top rail"},
  {on:"Front leg -1",label:"Tapered leg"},
  {on:"Ferrule -1",label:"Brass ferrule"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:20},
  studio:{materials,ground:0.6,exposure:1.1,light:[-0.5,-1,0.55],
    environment:{preset:"softbox",rotation:20,intensity:1.2},shadows:{softness:0.45,occlusion:0.8,radius:30}}});
```

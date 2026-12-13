---
name: product-sneaker
description: "Run this to draw a laced leather court shoe on a cupsole."
---

# Court shoe

`colour` tints the leather upper. `finish` is the metal of the eyelets: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#f1eee6";
const finish = "aluminum";
const angle = -48;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A leather court shoe on a cupped rubber sole"});
const r = (v) => Math.round(v * 100) / 100 || 0;
const materials = [
  {name:"Leather",color:colour,roughness:0.5,pattern:{kind:"leather",pitch:0.35,strength:0.08,bump:0.25}},
  {name:"Suede",color:"#b08a62",roughness:0.95,pattern:{kind:"fabric",pitch:0.12,strength:0.3,bump:0.4}},
  {name:"Sole",color:"#f4f1e8",roughness:0.55},
  {name:"Gum",color:"#a8662e",roughness:0.7,pattern:{kind:"grille",pitch:0.6,bump:0.6}},
  {name:"Lace",color:"#f6f4ee",roughness:0.9,pattern:{kind:"fabric",pitch:0.08,bump:0.5}},
  {name:"Lining",color:"#1f2a3a",roughness:0.9},
  {name:"Thread",color:"#9a8c78",roughness:0.8},
  {name:"Metal",finish,roughness:0.2}
];
const parts = [];
const add = (name,material,shape,more = {}) => parts.push({name,material,shape,...more});
const secs = [[0,0.45,1],[0.5,1.08,2.6],[1.2,1.44,3.6],[3,1.98,4.6],[6,2.34,5.2],[10,2.88,5.4],[14,3.6,5.1],[18,4.14,4.7],[22,4.32,4.5],[28,3.96,3.7],[29.4,3.24,2.6],[30,1.98,1.4,3.42],[30.2,0.54,0.4,3.42]];
const last = (g) => ({kind:"loft",power:2.3,segments:28,sections:secs.map(([t,h,w,c = h]) => [t,h + g,w + g,c,0])});
const collar = {kind:"sphere",radius:1,segments:12,scale:[2.6,3.1,4.4],at:[9.4,0,23.6]};
const cut = (shape,keep) => ({kind:"boolean",op:keep ? "intersect" : "subtract",shapes:[shape,keep || collar]});
const foot = [];
for (let i = 0; i < 24; i++) {
  const a = i / 12 * Math.PI,x = -Math.cos(a) * 14.6,s = Math.sin(a);
  const w = 4.2 + 1.6 * Math.sin(Math.PI * ((x + 14.6) / 29.2) ** 0.75);
  foot.push([r(x),r(Math.sign(s) * w * Math.abs(s) ** 0.5)]);
};
add("Outsole","Gum",{kind:"extrude",outline:foot,height:0.7,bevel:0.25},{at:[0,0,0.35]});
add("Midsole","Sole",{kind:"extrude",outline:foot,height:3,bevel:0.8},{at:[0,0,2.15],scale:[1.01,1.03,1]});
add("Upper","Leather",cut(last(0)),{rotate:[0,-90,0],at:[14,0,2.2]});
add("Mudguard","Suede",cut(last(0.16),{kind:"box",size:[5.8,20,40],at:[0,0,14]}),{rotate:[0,-90,0],at:[14,0,2.2]});
add("Heel counter","Suede",cut(cut(last(0.2)),{kind:"box",size:[9,20,8],at:[4.5,0,27]}),{rotate:[0,-90,0],at:[14,0,2.2]});
add("Lining","Lining",{kind:"sphere",radius:1,segments:40},{at:[-9,0,9.7],scale:[4.2,2.9,0.5]});
add("Tongue","Leather",{kind:"box",size:[6.6,3.8,0.7],bevel:0.34},{at:[-5.6,0,11.1],rotate:[0,-18,0]});
add("Heel tab","Suede",{kind:"box",size:[1.2,2.6,4.2],bevel:0.4},{at:[-14.7,0,8.6],rotate:[0,-10,0],print:[{text:"CT",size:0.9,at:[-0.61,0,0.6],facing:"-x",color:"#f4f1e8",bold:true}]});
for (let i = 0; i < 5; i++) {
  const x = -4 + i * 1.7,z = 10.3 - i * 0.42,y = 1.8 + i * 0.16;
  for (const s of [-1,1]) add(`Eyelet ${i}${s}`,"Metal",{kind:"torus",radius:0.36,tube:0.12,segments:16},{at:[r(x),r(s * y),r(z)],rotate:[s * 62,0,0]});
  add("Lace " + i,"Lace",{kind:"tube",radius:0.2,points:[[r(x),r(-y),r(z + 0.1)],[r(x + 0.4),0,r(z + 0.6)],[r(x + 0.9),r(y),r(z - 0.2)]]});
};
add("Bow","Lace",{kind:"tube",radius:0.2,points:[[-3.8,0,11],[-5.2,-2.4,10.8],[-4.6,-3.8,9.6],[-3,-2.8,10.6],[-3.8,0,11]]});
add("Stitching","Thread",{kind:"tube",radius:0.06,segments:8,points:foot.filter((_,i) => i < 9 || i > 15).map(([x,y]) => [r(x * 0.99),r(y * 1.05),3.7])});
const pins = [
  {on:"Upper",label:"Full-grain leather upper"},
  {on:"Mudguard",label:"Suede mudguard"},
  {on:"Midsole",label:"Cupsole"},
  {on:"Outsole",label:"Gum outsole"},
  {on:"Lace 2",label:"Waxed laces"},
  {on:"Heel counter",label:"Heel counter"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:22},
  studio:{materials,ground:0.6,exposure:1.05,light:[-0.5,-1,0.55],
    environment:{preset:"softbox",rotation:20,intensity:1.25},shadows:{softness:0.45,occlusion:0.85,radius:6}}});
```

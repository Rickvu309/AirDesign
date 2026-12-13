---
name: product-watch
description: "Run this to draw a steel wristwatch with a sunburst dial on a stitched leather strap."
---

# Wristwatch

`colour` tints the dial. `finish` is the case and the crown: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#1b2a4a";
const finish = "steel";
const angle = -106;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A brushed steel case on a sunburst dial"});
const r = (v) => Math.round(v * 1000) / 1000 || 0;
const materials = [
  {name:"Case",finish,roughness:0.24,grain:{kind:"brushed",pitch:0.1,strength:0.5}},
  {name:"Polish",finish:"chrome",roughness:0.06},
  {name:"Dial",color:colour,roughness:0.42,metalness:0.25,grain:{kind:"turned",pitch:0.08,strength:0.6}},
  {name:"Hide",color:"#5a3422",roughness:0.6,pattern:{kind:"leather",pitch:2.2,strength:0.25,bump:0.3}},
  {name:"Thread",color:"#e9dcc4",roughness:0.8},
  {name:"Lume",color:"#eef0e4",roughness:0.4,coat:0.3},
  {name:"Glass",finish:"glass",color:"#eef6f8"},
  {name:"Red",finish:"enamel",color:"#d2462c",coat:0.6},
  {name:"Knurl",finish,roughness:0.3,pattern:{kind:"knurl",pitch:0.5,bump:0.8}}
];
const parts = [];
const add = (name,material,shape,more = {}) => parts.push({name,material,shape,...more});
const arc = (s,i,n,R,x) => { const a = (50 + 96 * i / n) * Math.PI / 180; return [r(x),r(s * R * Math.sin(a)),r(-16.6 + R * Math.cos(a))]; };
const strap = (s) => {
  const vertices = [],faces = [],n = 28;
  for (let i = 0; i <= n; i++) { const w = 10.5 - 2.3 * i / n; for (const [x,d] of [[-w,3.2],[w,3.2],[w,0],[-w,0]]) vertices.push(arc(s,i,n,30 + d,x)); }
  for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = i * 4 + k,b = i * 4 + (k + 1) % 4; faces.push(s > 0 ? [a,b,b + 4,a + 4] : [a,a + 4,b + 4,b]); }
  faces.push(s > 0 ? [3,2,1,0] : [0,1,2,3],s > 0 ? [112,113,114,115] : [115,114,113,112]);
  return {kind:"mesh",vertices,faces,smooth:50};
};
for (const [s,side] of [[1,"Upper"],[-1,"Lower"]]) {
  add(side + " strap","Hide",strap(s));
  for (const x of [-1,1]) add(side + " stitch " + x,"Thread",{kind:"tube",radius:0.24,segments:8,
    points:Array.from({length:21},(_,i) => arc(s,i + 0.3,21.6,33.25,x * (9.2 - 2.2 * i / 20)))});
};
add("Case","Case",{kind:"lathe",segments:96,profile:[[0,0],[0,17.5],[0.8,19.8],[2.4,20.8],[6,20.9],[7,20.3],[7.4,18.8],[7.4,0]]},{at:[0,0,0.6]});
for (const x of [-7.2,7.2]) for (const s of [1,-1]) add(`Lug ${x}${s}`,"Case",
  {kind:"extrude",outline:[[0,14],[0,25],[-1.4,26.6],[-3.8,26.6],[-6.4,22.4],[-7.6,17],[-7.6,14]].map(([u,v]) => [u,s * v]),height:3.4,bevel:0.6},
  {rotate:[0,90,0],at:[x,0,0.4]});
add("Bezel","Polish",{kind:"lathe",segments:96,profile:[[8.4,16.4],[8.4,20.4],[9.6,20.2],[10.6,19.2],[11,17.6],[11,16.4]]});
add("Dial","Dial",{kind:"cylinder",radius:16.6,height:0.6,segments:96},{at:[0,0,8.3],print:[
  {text:"AUTOMATIC",size:0.95,at:[0,-5.6,0.31],facing:"+z",color:"#e8e6df",bold:true},
  {text:"100 M",size:0.8,at:[0,-7.6,0.31],facing:"+z",color:"#b7bfcc"},
  {text:"12",size:2.2,at:[0,9.8,0.31],facing:"+z",color:"#f4f2ea",bold:true}]});
add("Minute track","Lume",{kind:"box",size:[0.25,1.1,0.12]},{at:[0,15.6,8.66],repeat:{count:60,turn:6}});
add("Hour markers","Polish",{kind:"box",size:[1.5,4.4,0.8],bevel:0.25},{at:[0,12,8.9],repeat:{count:12,turn:30}});
add("Marker lume","Lume",{kind:"box",size:[0.7,3.4,0.3]},{at:[0,12,9.3],repeat:{count:12,turn:30}});
const hand = (len,w,tail) => [[0,-tail],[w,0],[w * 0.7,len * 0.7],[0,len],[-w * 0.7,len * 0.7],[-w,0]].map((p) => p.map(r));
add("Hour hand","Polish",{kind:"extrude",outline:hand(9.6,1.15,2),height:0.4,bevel:0.12},{at:[0,0,9.6],rotate:[0,0,55]});
add("Minute hand","Polish",{kind:"extrude",outline:hand(14.2,0.85,2.4),height:0.35,bevel:0.1},{at:[0,0,10.1],rotate:[0,0,-60]});
add("Second hand","Red",{kind:"extrude",outline:[[-0.2,-4],[0.2,-4],[0.12,15],[-0.12,15]],height:0.2},{at:[0,0,10.5],rotate:[0,0,160]});
add("Pinion","Polish",{kind:"cylinder",radius:0.9,height:1.6,segments:24},{at:[0,0,10]});
add("Crystal","Glass",{kind:"lathe",segments:96,profile:[[10.4,0],[10.4,16.6],[11.4,16.5],[12.2,13],[12.6,6],[12.7,0]]});
add("Crown","Knurl",{kind:"cylinder",radius:2.8,height:3.6,bevel:0.5,segments:40},{rotate:[0,90,0],at:[-23.2,0,4.6]});
add("Crown stem","Case",{kind:"cylinder",radius:1.6,height:2.4,segments:24},{rotate:[0,90,0],at:[-21,0,4.6]});
const pins = [
  {on:"Case",label:"Brushed steel case"},
  {on:"Dial",label:"Sunburst dial"},
  {on:"Bezel",label:"Polished bezel"},
  {on:"Upper strap",label:"Stitched leather strap"},
  {on:"Crown",label:"Knurled crown"},
  {on:"Minute hand",label:"Lume hands"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:48},
  studio:{materials,ground:0.6,exposure:1.1,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:30,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:14}}});
```

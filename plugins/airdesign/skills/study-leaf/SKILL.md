---
name: study-leaf
description: "Run this to cut through a leaf and follow light and gases through its tissue layers."
---

# Leaf in section

The front row of cells is cut open. Light enters through the cuticle and upper epidermis to the palisade cells, which hold most chloroplasts. Carbon dioxide enters through the stoma between two guard cells and spreads through the air spaces of the spongy layer. Cell sizes and the stoma are enlarged.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Leaf tissues are layered to catch light and trade gases"});
const materials = [
  {name:"cuticle",color:"#f3f0c8",roughness:0.2,coat:0.8},
  {name:"epidermis",color:"#e4efc2",roughness:0.55},
  {name:"palisade",color:"#5fa83a",roughness:0.55},
  {name:"cut",color:"#c8e39a",roughness:0.6},
  {name:"chloroplast",color:"#2f7a24",roughness:0.45},
  {name:"spongy",color:"#93c95f",roughness:0.6},
  {name:"guard",color:"#3f8f2c",roughness:0.5},
  {name:"sheath",color:"#d4e09a",roughness:0.6},
  {name:"xylem",color:"#5b7fb0",roughness:0.5},
  {name:"phloem",color:"#c98a4a",roughness:0.5},
  {name:"light",color:"#ffc93d",roughness:0.4},
  {name:"gas",color:"#2a74c9",roughness:0.4},
  {name:"vapour",color:"#e0401a",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const W = 96, D = 30, F = D/2, cols = 12, cw = W/cols, stoma = -21;
const half = {rotate:[0,0,180]};
for (let i=0;i<cols;i++) {
  const x = W/2-cw/2-i*cw;
  add("Upper cell "+i,"epidermis",{kind:"box",size:[cw-0.4,D,5],bevel:1.2},[x,0,47.5]);
  if (Math.abs(x-stoma)>cw) add("Lower cell "+i,"epidermis",{kind:"box",size:[cw-0.4,D,4],bevel:1.1},[x,0,2]);
};
add("Cuticle","cuticle",{kind:"box",size:[W,D,0.6],bevel:0.2},[0,0,50.3]);
add("Lower cuticle","cuticle",{kind:"box",size:[W,D,0.5],bevel:0.2},[0,0,-0.25]);
for (const s of [-1,1]) add("Guard cell "+(s>0?"right":"left"),"guard",{kind:"sphere",radius:1,segments:28,sweep:180},[stoma-s*3.6,F,2.2],{scale:[3.2,D/2,2.6],rotate:[0,0,180]});
for (let i=0;i<cols;i++) for (let j=0;j<3;j++) {
  const x = W/2-cw/2-i*cw, y = F-3.6-j*8, cut = j===0;
  add("Palisade "+i+j,cut?"cut":"palisade",{kind:"cylinder",radius:3.6,height:20,bevel:1.6,segments:28,sweep:cut?180:360},[x,cut?F:y,35],cut?half:{});
  if (cut) for (let k=0;k<5;k++) add("Chloroplast "+i+k,"chloroplast",{kind:"sphere",radius:1,segments:14},
    [x-(k%2?1.7:-1.7),F-0.4,27+k*3.9],{scale:[1.1,0.8,1.6]});
};
const vein = 24, spongy = [];
for (let i=0;i<10;i++) for (let j=0;j<3;j++) for (let k=0;k<2;k++) {
  const x = W/2-4-i*9.8-(k?4.9:0)-(j%2?2:0), y = -F+5+j*10, z = k?9:19.6;
  if (Math.abs(x-vein)<12 || (Math.abs(x-stoma)<7 && !k)) continue;
  spongy.push({kind:"ellipsoid",at:[x,y,z],radii:[3.6+(i%3)*0.5,4.4,3.7+((i+j)%2)*0.7]});
};
add("Spongy mesophyll","spongy",{kind:"sculpt",blend:3.4,resolution:96,primitives:spongy.slice(0,64)});
add("Bundle sheath","sheath",{kind:"cylinder",radius:9,height:D,segments:48},[vein,0,14],{rotate:[90,0,0]});
for (const [dx,dz] of [[-2.8,3],[0,4.4],[2.8,3]]) add("Xylem "+(dx+3),"xylem",{kind:"cylinder",radius:1.9,bore:1.1,height:1,segments:24},[vein+dx,F+0.4,14+dz],{rotate:[90,0,0]});
for (const [dx,dz] of [[-2.6,-3],[0,-4.4],[2.6,-3],[-1.3,-0.8],[1.3,-0.8]]) add("Phloem "+(dx+3)+(dz+5),"phloem",{kind:"cylinder",radius:1.2,height:1,segments:16},[vein+dx,F+0.4,14+dz],{rotate:[90,0,0]});
add("Sunlight","light",{kind:"arrow",radius:1.1,points:[[6,F+2,72],[6,F+2,55]]});
add("Carbon dioxide in","gas",{kind:"arrow",radius:0.9,points:[[stoma+5,F+3,-16],[stoma+2,F+3,-6],[stoma+0.6,F+2,6]]});
add("Oxygen and water out","vapour",{kind:"arrow",radius:0.9,points:[[stoma-0.6,F+2,6],[stoma-2,F+3,-6],[stoma-5,F+3,-16]]});
const pins = [
  {on:"Cuticle",label:"Waxy cuticle cuts water loss"},
  {on:"Upper cell 9",label:"Upper epidermis"},
  {on:"Palisade 70",label:"Palisade cells packed with chloroplasts"},
  {on:"Spongy mesophyll",label:"Spongy cells with air spaces"},
  {on:"Bundle sheath",label:"Vein: xylem and phloem"},
  {on:"Guard cell right",label:"Lower epidermis: guard cells open a stoma"},
  {on:"Carbon dioxide in",label:"CO2 in, O2 and water vapour out"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:104,elevation:12},studio:{materials,exposure:1.06,ground:0}});
```

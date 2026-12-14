---
name: study-nephron
description: "Run this to trace filtrate from the glomerulus through a nephron to the collecting duct."
---

# Kidney nephron

The glomerulus sits in an open Bowman capsule in the cortex. The loop of Henle dips into the medulla. Water leaves the descending limb and salt is pumped out of the ascending limb. The tubule is shortened and its turns are simplified.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A nephron filters blood, then reclaims water and salts"});
const materials = [
  {name:"cortex",color:"#f3d9cf",roughness:0.8},
  {name:"medulla",color:"#e7bfb2",roughness:0.8},
  {name:"capsule",color:"#e9a3a0",roughness:0.6},
  {name:"glomerulus",color:"#c0392b",roughness:0.5},
  {name:"artery",color:"#d8432f",roughness:0.5},
  {name:"pct",color:"#d9a441",roughness:0.55},
  {name:"loop",color:"#b77fc4",roughness:0.55},
  {name:"dct",color:"#6aaa8c",roughness:0.55},
  {name:"duct",color:"#5b7fb0",roughness:0.55},
  {name:"filtrate",color:"#1d2733",roughness:0.4},
  {name:"water",color:"#2a9fd8",roughness:0.4},
  {name:"salt",color:"#f2a81d",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const r = p => p.map(q=>q.map(v=>Math.round(v*100)/100));
const tube = (name,material,points,radius=2.6) => add(name,material,{kind:"tube",points:r(points),radius,segments:16});
add("Cortex","cortex",{kind:"box",size:[130,4,48],bevel:1},[5,14,36]);
add("Medulla","medulla",{kind:"box",size:[130,4,82],bevel:1},[5,14,-29]);
const g = [-40,0,40];
add("Bowman capsule","capsule",{kind:"lathe",segments:56,profile:[[-12,0],[-11,4.6],[-8.4,8.5],[-4.6,11],[0,12],[0,10.6],[-4,9.7],[-7.3,7.4],[-9.6,4],[-10.6,0]]},[g[0],-2,g[2]],{rotate:[90,0,0]});
const knot = Array.from({length:40},(_,i)=>{
  const a = i*0.9, b = i*0.37;
  return [g[0]+6.8*Math.cos(a)*Math.sin(b*2+1),2-g[1]-5*Math.sin(a)*Math.sin(b*2+1),g[2]+6.8*Math.cos(b*2+1)];
});
tube("Glomerulus","glomerulus",knot,1.6);
tube("Afferent arteriole","artery",[[-70,0,58],[-56,0,52],[-46,0,46],knot[0]],1.8);
tube("Efferent arteriole","artery",[knot[39],[-46,0,30],[-58,0,24],[-70,0,22]],1.3);
const wiggle = (x0,z0,x1,z1,amp,n) => Array.from({length:n+1},(_,i)=>{
  const t = i/n; return [x0+(x1-x0)*t,-Math.sin(t*Math.PI*3)*3,z0+(z1-z0)*t+amp*Math.sin(t*Math.PI*5)];
});
const pct = [[-32,0,44],...wiggle(-26,46,6,40,7,14).slice(1),[12,0,32],[14,0,22]];
tube("Proximal tubule","pct",pct);
tube("Descending limb","loop",[[14,0,22],[14,0,-40],[15,0,-58]],2);
tube("Ascending limb","loop",[[15,0,-58],[20,0,-62],[25,0,-58],[26,0,-40],[26,0,18]],2.2);
tube("Distal tubule","dct",[[26,0,18],[22,0,26],...wiggle(14,28,36,46,4,10).slice(1),[44,0,46]],2.4);
tube("Collecting duct","duct",[[44,0,60],[44,0,46],[46,0,0],[48,0,-55],[50,0,-70]],3.2);
const flow = (name,material,points,radius=0.9) => add(name,material,{kind:"arrow",radius,points});
flow("Filtrate path","filtrate",[[-22,-7,53],[-6,-7,52],[6,-7,48]]);
flow("Down the loop","filtrate",[[9,-6,10],[9,-6,-20],[9,-6,-48]]);
flow("Up the loop","filtrate",[[31,-6,-48],[31,-6,-30],[31,-6,8]]);
flow("Urine out","filtrate",[[55,-6,-20],[57,-6,-45],[58,-6,-68]]);
flow("Water reabsorbed","water",[[12,-4,-12],[4,-4,-13],[-6,-4,-14]],1.1);
flow("Water out low","water",[[12,-4,-34],[4,-4,-35],[-6,-4,-36]],1.1);
flow("Salt pumped out","salt",[[28,-4,-20],[34,-4,-21],[40,-4,-21]],0.9);
const pins = [
  {on:"Glomerulus",label:"Glomerulus filters the blood"},
  {on:"Bowman capsule",label:"Bowman capsule collects filtrate"},
  {on:"Proximal tubule",label:"Proximal tubule reclaims glucose, salts"},
  {on:"Water reabsorbed",label:"Water leaves the descending limb"},
  {on:"Salt pumped out",label:"Ascending limb pumps out salt"},
  {on:"Distal tubule",label:"Distal tubule fine-tunes salts"},
  {on:"Collecting duct",label:"Collecting duct carries urine"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-90,elevation:12},studio:{materials,exposure:1.06,ground:0}});
```

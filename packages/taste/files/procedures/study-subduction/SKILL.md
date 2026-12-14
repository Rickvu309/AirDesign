---
name: study-subduction
description: "Run this to cut through an ocean plate sinking under a continent at a subduction zone."
---

# Subduction zone

Dense oceanic lithosphere bends down at the trench and sinks into the mantle. Water released from the slab melts the mantle above it, and the magma rises to feed a volcanic arc. Depth is exaggerated.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"The dense ocean plate sinks beneath the continent"});
const materials = [
  {name:"water",color:"#3f86c4",roughness:0.3},
  {name:"basalt",color:"#3b3f4a",roughness:0.8},
  {name:"lid",color:"#6f7a6a",roughness:0.8},
  {name:"granite",color:"#c9a27a",roughness:0.85},
  {name:"root",color:"#9c7d62",roughness:0.85},
  {name:"mantle",color:"#e98a3c",roughness:0.75},
  {name:"magma",color:"#e0401a",roughness:0.5},
  {name:"cone",color:"#5c4b45",roughness:0.8},
  {name:"motion",color:"#1d2733",roughness:0.4},
  {name:"rise",color:"#ffd34d",roughness:0.4},
  {name:"sink",color:"#f4f1e8",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const T = x => x<=-5 ? -2-8*(x+100)/95 : -10-50*((x+5)/75)**1.5;
const along = (from,to,f,n=24) => Array.from({length:n+1},(_,i)=>{const x = from+(to-from)*i/n; return [x,f(x)];});
const r = p => p.map(([x,z])=>[Math.round(x*100)/100,Math.round(z*100)/100]);
const face = (name,material,outline) =>
  add(name,material,{kind:"extrude",outline:r(outline),height:50},[0,0,0],{rotate:[90,0,0]});
const root = z => -5+75*((-10-z)/50)**(2/3);
const coast = 12, x14 = root(-14), x26 = root(-26), end = root(-78), xa = root(-75), xb = root(-64);
const land = x => x<coast ? -10+(x+5)*(16/(coast+5)) : 6+2*Math.min(1,(x-coast)/10);
face("Ocean","water",[[-100,6],[coast,6],...along(coast,-5,land,6).slice(1),...along(-5,-100,T,10).slice(1)]);
face("Continental crust","granite",[...along(-5,100,land,30),[100,-14],[x14,-14],...along(x14,-5,T,10).slice(1,-1)]);
face("Continental lithosphere","root",[[x14,-14],[100,-14],[100,-26],[x26,-26],...along(x26,x14,T,10).slice(1,-1)]);
face("Oceanic crust","basalt",[...along(-100,end,T,40),...along(xa,-100,x=>T(x)-3,40)]);
face("Oceanic lithosphere","lid",[...along(-100,xa,x=>T(x)-3,40),...along(xb,-100,x=>T(x)-14,40)]);
face("Mantle wedge","mantle",[[x26,-26],[100,-26],[100,-78],...along(end,x26,T,16).slice(0,-1)]);
face("Asthenosphere","mantle",[[-100,-78],...along(xb,-100,x=>T(x)-14,40)]);
const mx = 47;
face("Melt","magma",[[mx-4,T(mx)+0.4],[mx-1,-22],[mx-3,-10],[mx-1,2],[mx+1,9],[mx+3,2],[mx+2,-10],[mx+4,-22],[mx+5,T(mx+5)+0.4]].map(([x,z])=>[x,Math.min(z,8)]));
add("Volcano","cone",{kind:"lathe",segments:64,profile:[[0,0],[0,15],[8,3.4],[11,1.6],[11.5,0]],sweep:180},[mx,25,7.9],{rotate:[0,0,180],scale:[1.5,1.5,1.5]});
add("Plate motion","motion",{kind:"arrow",radius:1,points:[[-90,10,9],[-60,10,9],[-30,10,9]]});
add("Continent motion","motion",{kind:"arrow",radius:1,points:[[95,10,10],[75,10,10],[62,10,10]]});
add("Slab sinks","sink",{kind:"arrow",radius:1,points:[[6,28,T(6)-7],[30,28,T(30)-7],[52,28,T(52)-7]]});
add("Magma rises","rise",{kind:"arrow",radius:0.9,points:[[mx,28,T(mx)+2],[mx+1,28,-14],[mx,28,4]]});
const pins = [
  {on:"Oceanic crust",at:[-60,T(-60)-1.5,-25],label:"Dense oceanic crust"},
  {on:"Ocean",at:[-6,T(-6)+2,-25],label:"Trench where the plate bends down"},
  {on:"Continental crust",at:[80,-4,-25],label:"Lighter continental crust stays up"},
  {on:"Slab sinks",label:"Slab sinks into the mantle"},
  {on:"Magma rises",label:"Water from the slab melts the mantle"},
  {on:"Volcano",label:"Volcanic arc"},
  {on:"Asthenosphere",at:[-40,-55,-25],label:"Asthenosphere: hot, soft mantle"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:70,elevation:22},studio:{materials,exposure:1.06,ground:0}});
```

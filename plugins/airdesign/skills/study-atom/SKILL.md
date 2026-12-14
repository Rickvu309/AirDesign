---
name: study-atom
description: "Run this to draw a sodium atom with its nucleus and electron shells of 2, 8 and 1."
---

# Sodium atom

This is the Bohr model. The nucleus holds 11 protons and 12 neutrons and is enlarged. Shells fill from the inside out. The single outer electron is easily lost, which leaves a sodium ion, Na+.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Sodium holds 11 electrons in shells of 2, 8 and 1"});
const materials = [
  {name:"proton",color:"#d8432f",roughness:0.4},
  {name:"neutron",color:"#9aa4ad",roughness:0.4},
  {name:"electron",color:"#2a74c9",roughness:0.3},
  {name:"orbit",color:"#7d8a99",roughness:0.6},
  {name:"leave",color:"#f2a81d",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const golden = Math.PI*(3-Math.sqrt(5));
for (let i=0;i<23;i++) {
  const y = 1-2*(i+0.5)/23, r = Math.sqrt(1-y*y), a = i*golden;
  const d = i<1?0:4.2;
  const at = [d*r*Math.cos(a),d*r*Math.sin(a),d*y].map(v=>Math.abs(v)<1e-12?0:v);
  const proton = i%2===1;
  add((proton?"Proton ":"Neutron ")+i,proton?"proton":"neutron",{kind:"sphere",radius:2.4,segments:20},at,{scale:[1.6,1.6,1.6]});
};
const shells = [[2,16],[8,30],[1,44]];
shells.forEach(([count,radius],k) => {
  add("Shell "+(k+1),"orbit",{kind:"torus",radius,tube:0.32,segments:96});
  add("Electrons "+(k+1),"electron",{kind:"sphere",radius:1.9,segments:20},[radius,0,0],
    {repeat:{count,turn:360/count},rotate:[0,0,0]});
});
add("Outer electron leaves","leave",{kind:"arrow",radius:0.9,points:[[47,0,0],[56,3,4],[66,4,8]]});
const pins = [
  {on:"Proton 1",label:"Nucleus: 11 protons and 12 neutrons"},
  {on:"Electrons 1",label:"First shell holds 2"},
  {on:"Electrons 2",label:"Second shell holds 8"},
  {on:"Electrons 3",label:"One outer electron"},
  {on:"Outer electron leaves",label:"Lost easily, forming a Na+ ion"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:60,elevation:38},studio:{materials,exposure:1.08,ground:0}});
```

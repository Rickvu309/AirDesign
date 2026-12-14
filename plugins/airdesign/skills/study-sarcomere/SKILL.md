---
name: study-sarcomere
description: "Run this to show a sarcomere relaxed and contracted, with its bands and the sliding filaments."
---

# Sarcomere contraction

The relaxed sarcomere sits behind the contracted one. Myosin heads pull the actin filaments toward the M line, so the Z discs move closer. The A band keeps the length of the thick filaments, about 1.6 µm. The I band and H zone shrink. Lengths follow a 2.5 µm relaxed sarcomere.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Myosin pulls actin inward and the sarcomere shortens"});
const materials = [
  {name:"zdisc",color:"#c8323a",roughness:0.55},
  {name:"mline",color:"#7a3fa0",roughness:0.55},
  {name:"actin",color:"#3d7fd6",roughness:0.45},
  {name:"myosin",color:"#e0603a",roughness:0.5},
  {name:"head",color:"#f2a23a",roughness:0.5},
  {name:"band",color:"#1d2733",roughness:0.4},
  {name:"pull",color:"#e0401a",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const thick = 40, thin = 45, rows = [-9,0,9];
const sarcomere = (tag,half,y0) => {
  const z0 = 0;
  for (const s of [-1,1]) add(`Z disc ${tag} ${s}`,"zdisc",{kind:"box",size:[2,18,36],bevel:0.6},[s*half,y0,z0]);
  add(`M line ${tag}`,"mline",{kind:"box",size:[1.4,10,30],bevel:0.4},[0,y0,z0]);
  rows.forEach((z,i) => {
    add(`Myosin ${tag} ${i}`,"myosin",{kind:"cylinder",radius:2,height:2*thick,segments:20},[0,y0,z0+z],{rotate:[0,90,0]});
    for (const s of [-1,1]) for (const u of [-1,1])
      add(`Heads ${tag} ${i} ${s} ${u}`,"head",{kind:"sphere",radius:1.2,segments:10},[s*8,y0,z0+z+u*2.6],
        {scale:[1.6,1,1],rotate:[0,s*u*35,0],repeat:{count:7,step:[s*4.5,0,0]}});
  });
  [-13.5,-4.5,4.5,13.5].forEach((zt,i) => [-1,1].forEach(s =>
    add(`Actin ${tag} ${i} ${s}`,"actin",{kind:"helix",radius:0.9,tube:0.75,height:thin,turns:9,segments:10},
      [s*(half-1-thin/2),y0,z0+zt],{rotate:[0,90,0]})));
};
sarcomere("relaxed",62,-40);
sarcomere("contracted",47,40);
const bracket = (name,from,to,y,z) => add(name,"band",{kind:"arrow",radius:0.5,head:2.2,both:true,points:[[from,y,z],[to,y,z]]});
for (const [tag,half,y] of [["relaxed",62,-40],["contracted",47,40]]) {
  bracket(`A band ${tag}`,-thick,thick,y,22);
};
bracket("I band relaxed -1",-61,-41,-40,22);
bracket("I band relaxed 1",41,61,-40,22);
bracket("H zone relaxed",-(62-1-thin),62-1-thin,-40,27);
for (const s of [-1,1])
  add(`Pull ${s}`,"pull",{kind:"arrow",radius:0.9,points:[[s*61,-40,31],[s*52,-40,31],[s*43,-40,31]]});
const end = (tag,s,z) => ({on:`Z disc ${tag} ${s}`,at:[0,0,z]});
const dimensions = [
  {from:end("relaxed",-1,-18),to:end("relaxed",1,-18),value:2.5,unit:"µm",offset:-8},
  {from:end("contracted",-1,-18),to:end("contracted",1,-18),value:1.9,unit:"µm",offset:6}
];
const pins = [
  {on:"Z disc contracted 1",label:"Contracted: Z discs pulled closer"},
  {on:"Actin relaxed 1 -1",label:"Actin (thin filament)"},
  {on:"Myosin relaxed 2",at:[0,2,-24],label:"Myosin (thick filament)"},
  {on:"Heads relaxed 2 1 1",label:"Myosin heads pull actin to the middle"},
  {on:"A band relaxed",label:"A band: myosin length, never changes"},
  {on:"I band relaxed -1",label:"I band: actin only, shortens"},
  {on:"H zone relaxed",label:"H zone: closes as filaments slide"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:90,elevation:38},studio:{materials,dimensions,exposure:1.05,ground:0}});
```

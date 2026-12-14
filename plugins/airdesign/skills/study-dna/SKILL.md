---
name: study-dna
description: "Run this to draw the DNA double helix with its backbones, paired bases and strand directions."
---

# DNA double helix

The helix makes one full turn every 10 base pairs. Adenine pairs only with thymine and guanine only with cytosine. The two backbones are offset, which leaves a major and a minor groove. Change `sequence` to draw other bases; the partner strand follows.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Two antiparallel strands hold paired bases in a double helix"});
const materials = [
  {name:"backbone",color:"#3d5a80",roughness:0.45},
  {name:"phosphate",color:"#f2a81d",roughness:0.4},
  {name:"sugar",color:"#e9eef3",roughness:0.5},
  {name:"adenine",color:"#d8432f",roughness:0.5},
  {name:"thymine",color:"#2f9e4f",roughness:0.5},
  {name:"guanine",color:"#2a74c9",roughness:0.5},
  {name:"cytosine",color:"#8e5cc4",roughness:0.5},
  {name:"direction",color:"#1d2733",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const R = 20, rise = 6.8, turn = 36, gap = 150, count = 18, L = count*rise;
const at = (r,deg,s) => {
  const a = deg*Math.PI/180, y = r*Math.cos(a), z = r*Math.sin(a);
  return [Math.round((s-L/2)*100)/100,Math.round(y*100)/100,Math.round(z*100)/100];
};
const sequence = "ATGCGATGACGCATGGAA";
const partner = {A:"T",T:"A",G:"C",C:"G"};
const names = {A:"Adenine",T:"Thymine",G:"Guanine",C:"Cytosine"};
const strand = (name,offset) => {
  const points = Array.from({length:count*4+1},(_,i)=>at(R,offset+i*turn/4,i*rise/4));
  add(name,"backbone",{kind:"tube",points,radius:1.3,segments:12});
  for (let i=0;i<count;i++) {
    add(name+" phosphate "+i,"phosphate",{kind:"sphere",radius:2.2,segments:14},at(R,offset+i*turn,i*rise));
    add(name+" sugar "+i,"sugar",{kind:"sphere",radius:1.7,segments:12},at(R-2.2,offset+(i+0.5)*turn,(i+0.5)*rise));
  }
};
strand("Strand 1",0);
strand("Strand 2",gap);
for (let i=0;i<count;i++) {
  const s = (i+0.5)*rise, a = (i+0.5)*turn;
  const one = at(R-2.6,a,s), two = at(R-2.6,a+gap,s);
  const mid = one.map((v,k)=>Math.round((v+two[k])/2*100)/100);
  const base = (letter,from) =>
    add("Base "+i+" "+letter,names[letter].toLowerCase(),{kind:"tube",points:[from,mid],radius:1.7,segments:12,smooth:false});
  base(sequence[i],one);
  base(partner[sequence[i]],two);
};
add("Strand 1 direction","direction",{kind:"arrow",radius:1,points:[[-L/2-6,0,27],[-L/2+20,0,28],[-L/2+40,0,27]]});
add("Strand 2 direction","direction",{kind:"arrow",radius:1,points:[[L/2+6,0,-27],[L/2-20,0,-28],[L/2-40,0,-27]]});
const pins = [
  {on:"Strand 1",label:"Sugar-phosphate backbone"},
  {on:"Base 7 G",label:"Guanine (G) pairs with cytosine"},
  {on:"Base 7 C",label:"Cytosine (C)"},
  {on:"Base 17 A",label:"Adenine (A) pairs with thymine"},
  {on:"Base 17 T",label:"Thymine (T)"},
  {on:"Strand 1 direction",label:"One strand runs 5' to 3' this way"},
  {on:"Strand 2 direction",label:"Its partner runs the other way"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-90,elevation:12},studio:{materials,exposure:1.06,ground:0}});
```

---
name: study-salt
description: "Run this to draw the cubic lattice of sodium and chloride ions in table salt."
---

# Sodium chloride lattice

Sodium ions are smaller than chloride ions. Each ion has six neighbours of the other kind. The orange bonds mark them around one sodium ion. Ions are drawn apart with bonds so the pattern shows. In the crystal they touch.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Sodium and chloride ions alternate in a cubic lattice"});
const materials = [
  {name:"sodium",color:"#7b4fc0",roughness:0.35},
  {name:"chloride",color:"#3fae4a",roughness:0.35},
  {name:"bond",color:"#b9c1ca",roughness:0.5},
  {name:"near",color:"#f2a81d",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const n = 4, step = 14, p = i => (i-1)*step;
for (let i=0;i<n;i++) for (let j=0;j<n;j++) for (let k=0;k<n;k++) {
  const sodium = (i+j+k)%2===1;
  add((sodium?"Na ":"Cl ")+i+j+k,sodium?"sodium":"chloride",
    {kind:"sphere",radius:sodium?2.6:4.6,segments:24},[p(i),p(j),p(k)]);
};
const line = (name,material,a,b,radius=0.5) =>
  add(name,material,{kind:"tube",points:[a,b],radius,segments:10,smooth:false});
for (let a=0;a<n;a++) for (let b=0;b<n;b++) {
  line("Row x "+a+b,"bond",[p(0),p(a),p(b)],[p(n-1),p(a),p(b)]);
  line("Row y "+a+b,"bond",[p(a),p(0),p(b)],[p(a),p(n-1),p(b)]);
  line("Row z "+a+b,"bond",[p(a),p(b),p(0)],[p(a),p(b),p(n-1)]);
};
const centre = [p(2),p(1),p(2)];
for (const [axis,s] of [[0,1],[0,-1],[1,1],[1,-1],[2,1],[2,-1]]) {
  const end = centre.slice(); end[axis] += s*step;
  line("Neighbour "+axis+(s>0?"a":"b"),"near",centre,end,0.9);
};
const pins = [
  {on:"Na 212",label:"Each Na+ has six Cl- neighbours"},
  {on:"Cl 033",label:"Chloride ion Cl-, larger"},
  {on:"Na 003",label:"Sodium ion Na+, smaller"},
  {on:"Row x 03",label:"Ionic bonds hold every row"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-145,elevation:24},studio:{materials,exposure:1.05,ground:0.3}});
```

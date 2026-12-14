---
name: study-animal-cell
description: "Run this to draw a cutaway animal cell and compare the jobs of its organelles."
---

# Animal cell

The lower half of the cell holds a selection of enlarged organelles. The open nucleus shows the nucleolus. Follow proteins from the ribosomes on the rough ER to the Golgi stack.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Organelles share the work of an animal cell"});
const materials = [
  {name:"membrane",color:"#237483",roughness:0.68},
  {name:"matrix",color:"#8ccfc8",roughness:0.68},
  {name:"nuclear",color:"#62519c",roughness:0.68},
  {name:"interior",color:"#b599d1",roughness:0.68},
  {name:"body",color:"#733775",roughness:0.68},
  {name:"violet",color:"#836ab0",roughness:0.68},
  {name:"folds",color:"#36899c",roughness:0.68},
  {name:"dots",color:"#173c60",roughness:0.68},
  {name:"gold",color:"#e48832",roughness:0.68},
  {name:"amber",color:"#ffbd4e",roughness:0.68},
  {name:"shell",color:"#c44829",roughness:0.68},
  {name:"inner",color:"#ffaa59",roughness:0.68},
  {name:"crista",color:"#a73522",roughness:0.68}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const oval = (name,material,at,scale,turn=0) =>
  add(name,material,{kind:"sphere",radius:1,segments:12},at,{scale,rotate:[0,0,turn]});
const half = (name,material,radius,at,scale,sweep=180) =>
  add(name,material,{kind:"sphere",radius,segments:52,sweep},at,{scale,rotate:[-90,0,0]});
half("Cell membrane","membrane",55,[0,0,0],[1.17,1,0.76]);
half("Cytoplasm","matrix",52.8,[0,0,0.15],[1.17,1,0.76]);
half("Nuclear envelope","nuclear",19,[-13,-6,3],[1.06,1,1],260);
half("Nucleus","interior",17.6,[-12.8,-6,3.3],[1.06,1,1],260);
oval("Nucleolus","body",[-9,-5,7],[7,7,7]);
for (let i=0;i<4;i++) {
  const radius = 23+i*4;
  const points = Array.from({length:15},(_,j)=>{
    const a = (j*8+118+i*4)*Math.PI/180;
    return [-13+radius*Math.cos(a),-6+radius*Math.sin(a),4+1.6*Math.sin(3*a+i)];
  });
  add("Rough ER "+i,"folds",{kind:"tube",points,radius:1.8,segments:12},
    [0,0,-3],{scale:[1,1,1.9]});
  points.forEach(([x,y,z],j)=>oval("Ribosome "+i+" "+j,"dots",[x,y,1.9*z+0.45],[0.88,0.88,0.88]));
};
for (let i=0;i<5;i++) {
  const x = 24+i*2.9, z = 3+i*1.3;
  const points = [[x+5,-33,z+2],[x,-27,z],[x-1,-19,z],[x+1,-11,z],[x+6,-8,z+2]];
  add("Golgi sac "+i,"gold",{kind:"tube",points,radius:1.5,segments:16},[0,0,-6],{scale:[1,1,1.85]});
  oval("Vesicle "+i,"amber",[x+7+Math.cos(i)*3,-5+i*2,1.8*z-3],[1.8,1.8,1.8]);
};
const mitochondrion = (id,x,y,turn) => {
  const a = turn*Math.PI/180;
  const at = (u,v,h) => [x+u*Math.cos(a)-v*Math.sin(a),y+u*Math.sin(a)+v*Math.cos(a),h];
  const layer = (name,material,scale,z) =>
    add(name+" "+id,material,{kind:"sphere",radius:1,sweep:180,segments:36},
      [x,y,z],{rotate:[-90,0,turn],scale});
  layer("Mitochondrion","shell",[13,6,6.4],4);
  layer("Matrix","inner",[11.8,5.4,5.4],4.15);
  for (let j=-4;j<=4;j++) {
    const u = j*2.25, side = j%2?1:-1;
    const v = side*5.45*Math.sqrt(1-(u/11.8)**2);
    const points = [at(u,v,4.12),at(u+0.6,v*0.34,4.12),at(u,-v*0.44,4.12)];
    add("Crista "+id+" "+j,"crista",{kind:"tube",points,radius:0.58,segments:8});
  }
};
mitochondrion(1,24,20,-28);
mitochondrion(2,-24,29,25);
mitochondrion(3,1,-35,8);
for (const [i,x,y,r] of [[1,6,30,5],[2,42,7,4],[3,-45,10,4],[4,8,-22,3],[5,-8,39,3]])
  oval("Lysosome "+i,"violet",[x,y,3],[r,r,r]);
const pins = [
  {on:"Cell membrane",label:"Cell membrane controls entry and exit"},
  {on:"Nucleus",label:"Nucleus stores DNA"},
  {on:"Nucleolus",label:"Nucleolus assembles ribosome subunits"},
  {on:"Rough ER 2",label:"Ribosomes on rough ER make proteins"},
  {on:"Golgi sac 3",label:"Golgi apparatus sorts proteins"},
  {on:"Mitochondrion 1",label:"Mitochondrion makes ATP"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:83,elevation:46},studio:{materials,shadows:{occlusion:0},exposure:1.08,ground:0}});
```

---
name: study-transformer
description: "Run this to compare the turns and voltages of two windings on a closed iron core."
---

# Step-down transformer

Count the turns from bottom to top. With AC on the primary, both coils link the changing flux in the core. The ideal voltage ratio equals the turns ratio. Real cores lose some energy.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Half as many turns give half the AC voltage"});
const materials = [
  {name:"core",finish:"steel"},
  {name:"edge",color:"#3d4c5b",roughness:0.68},
  {name:"insulator",color:"#22313a",roughness:0.68},
  {name:"primary",finish:"copper"},
  {name:"secondary",finish:"brass"},
  {name:"blue",color:"#1d6082",roughness:0.68},
  {name:"red",color:"#ae4030",roughness:0.68}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const primary = 16, secondary = primary/2;
const outline = [[-60,-52],[60,-52],[60,52],[-60,52]];
const holes = [{outline:[[-32,-32],[32,-32],[32,32],[-32,32]]}];
add("Iron core","core",{kind:"extrude",outline,holes,height:21,bevel:0.42},
  [0,0,0],{rotate:[90,0,0]});
for (const z of [-52,52]) {
  add("Lamination edges "+z,"edge",{kind:"box",size:[118,0.55,0.25]},
    [0,-9,z],{repeat:{count:13,step:[0,1.5,0]}});
};
const winding = (name,material,color,x,turns,radius) => {
  const s = Math.sign(x);
  add(name+" sleeve","insulator",{kind:"cylinder",radius:18.3,bore:17.6,height:55,
    segments:56},[x,0,0]);
  const r = 18.4+radius;
  add(name,material,{kind:"helix",radius:r,tube:radius,height:48,turns,segments:48},
    [x,0,0],{rotate:[0,0,x<0?180:0]});
  for (const end of [-1,1]) {
    const z = 24*end, u = x+s*r;
    add(name+" flange "+end,"insulator",{kind:"cylinder",radius:25,bore:17.6,height:2,
      bevel:0.5,segments:56},[x,0,end*28]);
    const lead = (id,mat,points,width) =>
      add(name+id+end,mat,{kind:"tube",points,radius:width,segments:20});
    const dy = -end*s;
    lead(" wire ",material,[[u,0,z],[u,dy*7,z],[u+s*5,dy*13,z],[u+s*13,dy*14,z]],radius);
    lead(" lead ",color,[[u+s*13,dy*14,z],[u+s*20,dy*14,z],[u+s*31,dy*14,z]],radius+0.55);
    lead(" tip ",material,[[u+s*31,dy*14,z],[u+s*38,dy*14,z]],radius);
  }
};
winding("Primary","primary","red",46,primary,1.34);
winding("Secondary","secondary","blue",-46,secondary,2.7);
const pins = [
  {on:"Primary",label:"Primary winding, "+primary+" turns"},
  {on:"Secondary",label:"Secondary winding, "+secondary+" turns"},
  {on:"Iron core",label:"Iron core links both coils"},
  {on:"Primary lead 1",label:"AC input"},
  {on:"Secondary lead 1",label:"Half the input voltage"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:112,elevation:23},studio:{materials,exposure:1.1,ground:0.3}});
```

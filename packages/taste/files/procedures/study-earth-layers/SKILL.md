---
name: study-earth-layers
description: "Run this to cut away a quarter of the Earth and show its layers from crust to inner core."
---

# Earth's layers

Layer radii are to scale except the crust, which is thickened so it shows. The outer core is liquid and the inner core is solid. The arrow shows slow convection in the mantle.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Earth is layered from a thin crust to a solid inner core"});
const materials = [
  {name:"ocean",color:"#2f6fa6",roughness:0.5},
  {name:"crust",color:"#8a6a4b",roughness:0.8},
  {name:"upper",color:"#9e3b26",roughness:0.75},
  {name:"lower",color:"#e8873a",roughness:0.75},
  {name:"outer",color:"#f2b33d",roughness:0.6},
  {name:"inner",color:"#fff3c4",roughness:0.5},
  {name:"flow",color:"#ffe27a",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const arc = (r,from,to,n=24) => Array.from({length:n+1},(_,i)=>{
  const a = (from+(to-from)*i/n)*Math.PI/180;
  const z = r*Math.sin(a), q = r*Math.cos(a);
  return [Math.abs(z)<1e-9?0:z,Math.abs(q)<1e-9?0:q];
});
const shell = (name,material,outside,inside) => add(name,material,{kind:"lathe",segments:96,sweep:270,
  profile:inside?[...arc(outside,-90,90),...arc(inside,90,-90)]:[...arc(outside,-90,90)]},[0,0,0],{rotate:[0,0,0]});
const km = r => r/6371*60;
shell("Crust","crust",60,57.4);
shell("Upper mantle","upper",57.4,km(5701));
shell("Lower mantle","lower",km(5701),km(3480));
shell("Outer core","outer",km(3480),km(1221));
shell("Inner core","inner",km(1221));
shell("Ocean","ocean",60.3,60);
add("Convection","flow",{kind:"arrow",arc:[9,300],radius:0.8},[1,-38,-20],{rotate:[0,90,0]});
const pins = [
  {on:"Crust",at:[0,-27.56,51.83],label:"Crust: 5 to 70 km of rock"},
  {on:"Upper mantle",at:[0,-37.2,41.32],label:"Upper mantle"},
  {on:"Lower mantle",at:[0,-38.11,22.0],label:"Lower mantle: hot, slowly flowing rock"},
  {on:"Outer core",at:[0,-21.79,3.06],label:"Outer core: liquid iron and nickel"},
  {on:"Inner core",at:[0,-4.33,-2.5],label:"Inner core: solid iron, 5,400 C"},
  {on:"Convection",label:"Mantle convection moves the plates"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-10,elevation:18},studio:{materials,exposure:1.08,ground:0}});
```

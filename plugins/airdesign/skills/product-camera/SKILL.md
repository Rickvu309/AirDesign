---
name: product-camera
description: "Run this to draw a rangefinder with a leather body, a machined top plate and a 50 mm lens."
---

# Rangefinder

`colour` tints the leather. `finish` is the top plate and the dials: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#24211e";
const finish = "aluminum";
const angle = 62;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A leather body under a machined top plate"});
const r = (v) => Math.round(v*100)/100 || 0;
const rrect = (w,d,c,n = 8) => {
  const out = [];
  for (const [sx,sy,a0] of [[1,1,0],[-1,1,90],[-1,-1,180],[1,-1,270]])
    for (let i = 0; i < n; i++) { const a = (a0+90*i/n)*Math.PI/180; out.push([r(sx*(w/2 - c)+c*Math.cos(a)),r(sy*(d/2 - c)+c*Math.sin(a))]); }
  return out;
};
const flutes = (count,outer,inner) => {
  const out = [];
  for (let f = 0; f < count; f++) for (let i = 0; i < 3; i++) {
    const a = (f+i*0.28)/count*2*Math.PI,d = outer - (outer - inner)*Math.sin(i/2*Math.PI);
    out.push([r(d*Math.cos(a)),r(d*Math.sin(a))]);
  }
  return out;
};
const materials = [
  {name:"Hide",color:colour,roughness:0.7,pattern:{kind:"leather",pitch:1.6,strength:0.2,bump:0.5}},
  {name:"Plate",finish,roughness:0.3,grain:{kind:"brushed",pitch:0.12,strength:0.4}},
  {name:"Turned",finish,roughness:0.26,grain:{kind:"turned",pitch:0.18,strength:0.5}},
  {name:"Bright",finish:"chrome",roughness:0.1},
  {name:"Black",finish:"plastic",color:"#151617",roughness:0.4,metalness:0.2},
  {name:"Glass",finish:"glass",color:"#a5ebfc",transmission:0.85},
  {name:"Frost",color:"#e9ece8",roughness:0.5},
  {name:"Amber",finish:"enamel",color:"#e0801c",coat:0.9}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
const slab = (name,material,w,d,c,z,h) => add(name,material,{kind:"extrude",outline:rrect(w,d,c),height:h,bevel:0.4},[0,0,z+h/2]);
slab("Base plate","Plate",138,32,13,0,5.6);
slab("Body","Hide",138.4,32.4,13.2,5.6,48);
slab("Top plate","Plate",138,32,13,53.6,22);
const lens = (name,material,profile,more = {}) => add(name,material,{kind:"lathe",segments:80,profile},[-6,16,30.5],{rotate:[-90,0,0],...more});
lens("Mount","Bright",[[0,23.4],[1.6,23.4],[2.2,22.8],[2.2,19],[0,19]]);
lens("Aperture ring","Turned",[[2.2,19.6],[7.4,19.6],[7.8,19.2],[7.8,16.6],[2.2,16.6]],{print:[{text:"16  11  8  5.6  4  2.8  2",size:1.5,at:[0,0,5],facing:"-y",wrap:"z",color:"#16171a"}]});
add("Focus grip","Black",{kind:"extrude",outline:flutes(24,20.2,18.6),height:8,holes:[{center:[0,0],radius:15,segments:48}]},[-6,28.8,30.5],{rotate:[-90,0,0]});
lens("Barrel","Bright",[[18.4,16.8],[24,16.8],[24.6,16.2],[24.6,14.6],[25.2,14.2],[25.2,12],[18.4,12]]);
lens("Front element","Glass",[[21.4,0],...Array.from({length:9},(_,i) => [r(22.2+2.4*Math.cos(i*Math.PI/16)),r(10.8*Math.sin(i*Math.PI/16))]),[21.4,10.8]]);
const dial = (name,x,y,rad,h) => {
  add(name+" base","Bright",{kind:"cylinder",radius:rad+0.6,height:1.6,bevel:0.5,segments:64},[x,y,77]);
  add(name,"Turned",{kind:"extrude",outline:flutes(48,rad,rad - 0.7),height:h},[x,y,77.8+h/2]);
  add(name+" cap","Bright",{kind:"cylinder",radius:rad - 0.8,height:1.2,bevel:0.4,segments:64},[x,y,78.4+h]);
};
dial("Speed dial",36,-1.5,12,5.4);
dial("Rewind knob",-49,-1,9.8,6.4);
add("Speed marks","Black",{kind:"box",size:[2.6,0.5,0.3]},[45.6,-1.5,84.5],{repeat:{count:10,turn:24,center:[36,-1.5,0]}});
add("Rewind crank","Plate",{kind:"extrude",outline:[[-1.4,-2.2],[12.4,-1.6],[13.6,0],[12.4,1.6],[-1.4,2.2]],height:0.9},[-49,-1,86.6],{rotate:[0,0,132]});
add("Crank knob","Black",{kind:"cylinder",radius:1.6,height:3.4,bevel:0.5},[-57.1,8.1,88.6]);
add("Focus tab","Black",{kind:"box",size:[7,6,8],bevel:2},[-16.6,34.4,13]);
lens("Lens well","Black",[[17.5,0],[17.5,12],[21.4,12],[21.4,11],[18.5,11],[18.5,0]]);
add("Advance lever","Plate",{kind:"extrude",outline:[[0,-3.4],[20,-4],[22.6,-2.8],[22.2,1.6],[0,3.4],[-5.4,0]],height:1.4},[56,2,80],{rotate:[0,0,245]});
add("Shutter release","Amber",{kind:"lathe",segments:48,profile:[[0,0],[0,3.3],[2.2,3.3],[3.2,2.9],[3.6,2],[3.75,0]]},[56,2,81]);
add("Hot shoe","Bright",{kind:"box",size:[18,17,1.6],bevel:0.5},[8,-0.5,77.8]);
const win = (name,x,z,w,h,material) => {
  add(name+" bezel","Bright",{kind:"box",size:[w+2.4,1.2,h+2.4],bevel:0.5},[x,16,z]);
  add(name,material,{kind:"box",size:[w,1.1,h],bevel:0.25},[x,16.4,z]);
};
win("Finder window",44,66,19,10.5,"Glass");
win("Frame window",18,66.4,12,7.2,"Frost");
win("Range window",-52,66.2,10,8.4,"Glass");
add("Strap lugs","Bright",{kind:"cylinder",radius:2.4,height:3,bevel:0.6},[69.6,0,66],{rotate:[0,90,0],repeat:{count:2,turn:180}});
const pins = [
  {on:"Body",label:"Leather body"},
  {on:"Top plate",label:"Machined top plate"},
  {on:"Focus grip",label:"Focus ring"},
  {on:"Barrel",label:"Prime lens"},
  {on:"Speed dial",label:"Shutter speed dial"},
  {on:"Finder window bezel",label:"Viewfinder"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:24},
  studio:{materials,ground:0.5,exposure:1.08,light:[-0.55,-0.8,0.7],
    environment:{preset:"softbox",rotation:24,intensity:1.2},shadows:{softness:0.4,occlusion:0.85,radius:30}}});
```

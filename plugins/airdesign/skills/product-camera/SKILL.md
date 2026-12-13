---
name: product-camera
description: "Run this to draw a rangefinder with a leather body and a machined top plate."
---

# Rangefinder

`colour` tints the leather. `finish` is the top plate. `angle` is the azimuth. Read `studio` to change a shape.

```
const colour = "#2a2118";
const finish = "aluminum";
const angle = 34;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A leather body and a machined top plate"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const rrect = (w,d,r,n = 4) => {
  const hw = w / 2 - r,hd = d / 2 - r,out = [];
  for (const [cx,cy,a0] of [[hw,hd,0],[-hw,hd,90],[-hw,-hd,180],[hw,-hd,270]]) {
    for (let i = 0; i < n; i++) {
      const a = (a0 + (90 * i) / n) * Math.PI / 180;
      out.push([round(cx + r * Math.cos(a)),round(cy + r * Math.sin(a))]);
    }
  }
  return out;
};
const flutes = (count,outer,inner) => {
  const out = [];
  for (let f = 0; f < count; f++) {
    for (let i = 0; i <= 2; i++) {
      const g = i / 2,a = ((f + g * 0.58) / count) * Math.PI * 2;
      const radius = outer - (outer - inner) * Math.sin(g * Math.PI);
      out.push([round(radius * Math.cos(a)),round(radius * Math.sin(a))]);
    }
  }
  return out;
};
const materials = [
  {name:"Hide",color:colour,roughness:0.66,pattern:{kind:"leather",pitch:6,strength:0.1,bump:0.04}},
  {name:"Plate",finish,roughness:0.28,grain:{kind:"brushed",pitch:0.45,strength:0.5}},
  {name:"Bright",finish:"chrome",roughness:0.1},
  {name:"Ink",finish:"enamel",color:"#141516",roughness:0.38,coat:0.3},
  {name:"Dial",finish,roughness:0.32,pattern:{kind:"knurl",pitch:1.35,strength:0.85,bump:0.55}},
  {name:"Glass",finish:"glass",color:"#b7e4f2",transmission:0.66,roughness:0.03},
  {name:"Optic",finish:"enamel",color:"#0c3c48",roughness:0.08,metalness:0.2,coat:0.75},
  {name:"Amber",finish:"enamel",color:"#e08a28",roughness:0.2,coat:0.9},
  {name:"Frost",color:"#d7e6ec",roughness:0.32,pattern:{kind:"frosted",pitch:1.4,strength:0.45,bump:0.2}}
];
const parts = [];
const add = (name,material,shape,at = [0,0,0],options = {}) => { parts.push({name,material,shape,at,...options}); };
const slab = (name,material,w,d,r,z,h) => {
  add(name,material,{kind:"extrude",outline:rrect(w,d,r),height:h,bevel:0.35},[0,0,round(z + h / 2)]);
};
const axis = [-90,0,0];
slab("Base","Bright",142,38,8,0,3.4);
slab("Body","Hide",134,31.5,6.4,3.4,55.4);
slab("Seam","Ink",136,32.6,6.6,58.8,1);
slab("Top plate","Plate",138,34,7,59.8,11.2);
add("Mount","Bright",{kind:"cylinder",radius:23.5,bore:18,height:5.2,bevel:0.3,segments:40},[-30,19.2,34],{rotate:axis});
add("Focus ring","Ink",{kind:"extrude",outline:flutes(36,21.6,19.7),height:7.4,holes:[{center:[0,0],radius:15.4,segments:40}]},[-30,25.6,34],{rotate:axis});
add("Step","Plate",{kind:"cylinder",radius:18.6,bore:15.2,height:2.8,bevel:0.2,segments:40},[-30,30.4,34],{rotate:axis});
add("Front ring","Bright",{kind:"cylinder",radius:16.6,bore:13.6,height:4.6,bevel:0.25,segments:40},[-30,34.2,34],{rotate:axis,print:[{text:"50",font:"Source Serif 4",size:3,at:[0,0,0.2],facing:"+x",wrap:"z",color:"#1a1c1e"}]});
add("Glass","Glass",{kind:"cylinder",radius:12.4,height:1.2,bevel:0.12,segments:36},[-30,35.2,34],{rotate:axis});
add("Optic","Optic",{kind:"cylinder",radius:11.4,height:0.8,segments:48},[-30,27.4,34],{rotate:axis});
add("Shutter dial","Dial",{kind:"cylinder",radius:8.4,height:5.6,bevel:0.35,segments:48},[34,-1,74.6]);
add("Release","Ink",{kind:"cylinder",radius:2.5,height:1.7,bevel:0.25,segments:28},[34,-1,78.2]);
add("Advance","Plate",{kind:"box",size:[15,3.1,1.5],bevel:0.25},[52,3,73.4],{rotate:[0,0,-16]});
add("Rewind","Dial",{kind:"cylinder",radius:5.8,height:4.2,bevel:0.3,segments:40},[-52,0,73.6]);
add("Shoe","Ink",{kind:"box",size:[18,4,2.2],bevel:0.2},[0,-7,74.2]);
add("Window plate","Plate",{kind:"box",size:[36,1.5,13],bevel:0.2},[26,17.4,64.2]);
add("Viewfinder","Frost",{kind:"box",size:[15,1.1,9],bevel:0.15},[17,17.8,64.4]);
add("Rangefinder","Frost",{kind:"box",size:[8.5,1.1,8],bevel:0.15},[34,17.8,64.4]);
add("Meter","Amber",{kind:"box",size:[7,1.1,5],bevel:0.15},[48,16.2,28]);
add("Left lug","Bright",{kind:"torus",radius:3.5,tube:0.9,segments:24},[-67.7,0,32],{rotate:[0,90,0]});
add("Right lug","Bright",{kind:"torus",radius:3.5,tube:0.9,segments:24},[67.7,0,32],{rotate:[0,90,0]});
add("Left screw","Bright",{kind:"fastener",form:"socket screw",size:"M3",length:5,thread:false},[-18,9,71]);
add("Right screw","Bright",{kind:"fastener",form:"socket screw",size:"M3",length:5,thread:false},[20,9,71]);
const pins = [
  {on:"Body",label:"Leather body"},
  {on:"Top plate",label:"Machined top plate"},
  {on:"Focus ring",label:"Focus ring"},
  {on:"Front ring",label:"Front ring"},
  {on:"Shutter dial",label:"Shutter dial"},
  {on:"Window plate",label:"Viewfinder"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:20},
  studio:{materials,ground:0.82,exposure:1.14,light:[-0.48,-0.92,0.58],
    environment:{preset:"softbox",rotation:22,intensity:1.25},
    shadows:{softness:0.36,occlusion:0.92,radius:32}}});
```

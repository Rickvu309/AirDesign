---
name: construction-steel
description: "Run this to show a beam bolted to a column flange through an extended end plate."
---

# Extended end plate connection

`bolt` is the bolt size (M20, M24), `gauge` the horizontal bolt spacing in mm and `apart` opens the joint from 0 (bolted) to 1 (exploded). Keep the angle for the first render, then read `studio` to change a shape.

```
const bolt="M24";
const gauge=100;
const apart=1;
const slide=insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"An extended end plate bolts the beam to the column\u00a0flange"});
const materials=[
{name:"Steel",color:"#5d6670",metalness:0.55,roughness:0.5,pattern:{kind:"sandblasted",pitch:4,strength:0.3,bump:0.2}},{name:"Plate",color:"#6b747d",metalness:0.6,roughness:0.45,pattern:{kind:"sandblasted",pitch:4,strength:0.3,bump:0.2}},{name:"Weld",color:"#3f4448",metalness:0.5,roughness:0.75,pattern:{kind:"knurl",pitch:3,strength:0.4,bump:0.6}},{name:"Galvanised",finish:"steel",pattern:{kind:"galvanized",pitch:12,strength:0.45}}
];
const parts=[];
const add=(name,material,shape,at,options={})=>{ parts.push({name,material,shape,at,...options}); };
const I=(h,b,tw,tf,r,f)=>{ const out=[]; for (const [u,v] of [[-b/2,-h/2],[b/2,-h/2],[b/2,-h/2+tf],[tw/2+r,-h/2+tf],[tw/2,-h/2+tf+r],[tw/2,h/2-tf-r],[tw/2+r,h/2-tf],[b/2,h/2-tf],[b/2,h/2],[-b/2,h/2],[-b/2,h/2-tf],[-tw/2-r,h/2-tf],[-tw/2,h/2-tf-r],[-tw/2,-h/2+tf+r],[-tw/2-r,-h/2+tf],[-b/2,-h/2+tf]]) out.push(f(u,v)); return out; };
const [ch,cb,ctw,ctf]=[260,256,10.3,17.3],[bh,bb,btw,btf]=[453,190,8.5,12.7];
const face=ch/2,plate=20,zb=760,ext=100;
const rows=[zb+bh/2+55,zb+bh/2-btf-55,zb-bh/2+btf+60];
const holes=(x0,dz)=>{ const out=[]; for (const z of rows) for (const s of [-1,1]) out.push({kind:"cylinder",radius:13,height:120,segments:24,rotate:[0,90,0],at:[x0,s*gauge/2,z-dz]}); return out; };
add("Column", "Steel",{kind:"boolean",op:"subtract",shapes:[
{kind:"extrude",outline:I(ch,cb,ctw,ctf,13,(y,x)=>[x,y]),height:1500},...holes(face-ctf/2,750)]},[0,0,750]);
for (const z of [zb+bh/2-btf/2,zb-bh/2+btf/2]) for (const s of [-1,1])
add(`Stiffener ${z>zb?"top":"bottom"} ${s<0?"a":"b"}`, "Plate",{kind:"box",size:[ch-2*ctf,(cb-ctw)/2-15,15],chamfer:4},[0,s*(ctw/2+((cb-ctw)/2-15)/2),z]);
add("Beam", "Steel",{kind:"extrude",outline:I(bh,bb,btw,btf,10,(y,z)=>[-z,y]),height:900},[face+plate+450,0,zb],{rotate:[0,90,0],group:"Beam end"});
add("End plate", "Plate",{kind:"boolean",op:"subtract",shapes:[{kind:"box",size:[plate,200,bh+ext+60],bevel:1,at:[0,0,(ext-60)/2]},...holes(0,zb)]},[face+plate/2,0,zb],{group:"Beam end"});
const weld=(name,at,rotate,length)=>add(name, "Weld",{kind:"extrude",outline:[[0,0],[9,0],[0,9]],height:length},at,{rotate,group:"Beam end"});
for (const [z,up] of [[zb+bh/2,1],[zb+bh/2-btf,-1],[zb-bh/2+btf,1],[zb-bh/2,-1]])
weld(`Flange weld ${z}`,[face+plate,0,z],up>0?[90,0,0]:[-90,0,0],bb);
parts.push({name:"Web weld a",material:"Weld",shape:{kind:"box",size:[9,6,bh-2*btf-20],chamfer:2.5},at:[face+plate+4.5,-btw/2-3,zb],group:"Beam end"});
parts.push({name:"Web weld b",material:"Weld",shape:{kind:"box",size:[9,6,bh-2*btf-20],chamfer:2.5},at:[face+plate+4.5,btw/2+3,zb],group:"Beam end"});
for (const [i,z] of rows.entries()) for (const s of [-1,1]) {
const tag=`${i+1}${s<0?"a":"b"}`;
add(`Bolt ${tag}`, "Galvanised",{kind:"fastener",form:"hex bolt",size:bolt,length:75},[face+plate,s*gauge/2,z],{rotate:[0,90,0],group:"Bolts"});
add(`Washer ${tag}`, "Galvanised",{kind:"fastener",form:"washer",size:bolt},[face-ctf,s*gauge/2,z],{rotate:[0,-90,0]});
add(`Nut ${tag}`, "Galvanised",{kind:"fastener",form:"hex nut",size:bolt},[face-ctf-4,s*gauge/2,z],{rotate:[0,-90,0]});
};
const pins=[
{on:"Beam",label:"457 UB beam"},{on:"End plate",label:"Extended end plate, 20 mm"},{on:"Bolt 1a",label:"Preloaded "+bolt+" bolts, grade 8.8"},{on:"Web weld a",label:"Fillet welds to the end plate"},{on:"Stiffener top a",label:"Web stiffener at the flange"},{on:"Column",label:"254 UC column"}
];
const v=variables({}),left=v["layout.margin.side"],upper=v["layout.region.body.y"],wide=v["layout.region.body.w"],high=v["layout.region.body.h"];
insert({kind:"text",parent:slide,textStyle:"body2",box:{x:left,y:upper,w:wide*0.3,h:high},text:"**1. Weld.** In the shop the beam is fillet welded to a 20 mm end plate that extends above the top\u00a0flange.\n\n**2. Bolt.** On site, preloaded bolts pass through the end plate and the column\u00a0flange.\n\n**3. Pull.** The top bolts carry the tension from the beam's moment, and the bottom flange pushes on the\u00a0column.\n\n**4. Stiffen.** Web stiffeners in line with the beam flanges stop the column flange and web from\u00a0buckling."});
insert({kind:"block",block:"figure",parent:slide,box:{x:left+wide*0.32,y:upper,w:wide*0.68,h:v["layout.region.source.y"]-upper},parts,pins,pose:{apart},groups:[{name:"Beam end",apart:[260,0,0]},{name:"Bolts",apart:[430,0,0]}],camera:{azimuth:-28,elevation:18},studio:{materials,ground:0.4,exposure:1.08,light:[-0.3,0.6,0.8],environment:{preset:"softbox",rotation:-30,intensity:1.1},shadows:{softness:0.45,occlusion:0.8,radius:120}}});
```

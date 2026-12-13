---
name: construction-stud
description: "Run this to show a timber frame wall built up from studs to cladding."
---

# Timber frame wall

`spacing` is the stud centres in mm, `stud` the stud depth in mm and `height` the stud length. Each layer stops short of the one beneath it so every layer shows. Keep the angle for the first render, then read `studio` to change a shape.

```
const spacing=600;
const stud=140;
const height=1500;
const slide=insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A timber frame wall is built in layers from the studs\u00a0outward"});
const materials=[
{name:"Pine",color:"#d9b27c",roughness:0.65,pattern:{kind:"wood",pitch:140,strength:0.45,bump:0.2}},{name:"OSB",color:"#c79a5c",roughness:0.8,pattern:{kind:"stone",pitch:25,strength:0.6,bump:0.35}},{name:"Wool",color:"#d6c48a",roughness:1,pattern:{kind:"fabric",pitch:5,strength:0.45,bump:0.7}},{name:"Membrane",color:"#e8ecef",roughness:0.6,pattern:{kind:"fabric",pitch:2,strength:0.15,bump:0.2}},{name:"Batten",color:"#a9825a",roughness:0.75,pattern:{kind:"wood",pitch:60,strength:0.4}},{name:"Cladding",color:"#9a6b45",roughness:0.7,pattern:{kind:"wood",pitch:90,strength:0.35,bump:0.25}},{name:"Plasterboard",color:"#ecebe6",roughness:0.9},{name:"VCL",color:"#e9edf0",roughness:0.4,coat:0.4},{name:"Concrete",color:"#b7b3aa",roughness:0.9,pattern:{kind:"stone",pitch:70,strength:0.3,bump:0.3}},{name:"DPC",finish:"rubber",color:"#151617"},{name:"Steel",finish:"steel",pattern:{kind:"galvanized",pitch:10,strength:0.4}}
];
const n=3,L=n*spacing+38,parts=[];
const box=(name,material,[x0,x1],[y0,y1],[z0,z1],options={})=>parts.push({name,material,shape:{kind:"box",size:[x1-x0,y1-y0,z1-z0],...options.shape},at:[(x0+x1)/2,(y0+y1)/2,(z0+z1)/2],...options.part});
const base=150,top=base+38+height,d=stud;
box("Slab edge", "Concrete",[-60,L+60],[-400,d+60],[0,base-3]);
box("DPC", "DPC",[-20,L+20],[-5,d+5],[base-3,base]);
box("Sole plate", "Pine",[0,L],[0,d],[base,base+38],{shape:{bevel:1}});
box("Head binder", "Pine",[0,L],[0,d],[top,top+38],{shape:{bevel:1}});
box("Top plate", "Pine",[0,L],[0,d],[top+38,top+76],{shape:{bevel:1}});
for (let i=0; i<=n; i++) {
const x=Math.min(i*spacing,L-38);
box("Stud "+(i+1), "Pine",[x,x+38],[0,d],[base+38,top],{shape:{bevel:1}});
if (i<n) {
box("Noggin "+(i+1), "Pine",[x+38,Math.min((i+1)*spacing,L-38)],[0,d],[base+38+height/2-19+(i % 2)*38,base+38+height/2+19+(i % 2)*38],{shape:{bevel:1}});
box("Wool "+(i+1), "Wool",[x+38,Math.min((i+1)*spacing,L-38)],[2,d-2],[base+40,top-2]);
};
};
for (const x of [spacing/2,L-spacing/2]) parts.push({name:"Holding down bolt "+Math.round(x),material:"Steel",shape:{kind:"fastener",form:"hex bolt",size:"M12",length:150},at:[x,d/2,base+38]});
box("OSB sheathing", "OSB",[0,L*0.52],[d,d+11],[base,top+76]);
box("Breather membrane", "Membrane",[0,L*0.4],[d+11,d+12],[base,top+76]);
for (const x of [0,600]) box("Batten "+(x/600+1), "Batten",[x+(x?-12:0),x+(x?13:25)],[d+12,d+37],[base+60,top+76]);
for (let k=0,z=base+80; z+150<top+76; k++,z += 140)
parts.push({name:"Board "+(k+1),material:"Cladding",at:[L*0.12,d+37,z+75],shape:{kind:"extrude",height:L*0.24,outline:[[75,0],[75,22],[-75,6],[-75,0]]},rotate:[0,90,0]});
box("Vapour control layer", "VCL",[L*0.12,L],[-1,0],[base+38,top]);
box("Plasterboard", "Plasterboard",[L*0.3,L],[-13.5,-1],[base+38,top]);
const pins=[
{on:"Stud 4",label:"38 x "+stud+" studs at "+spacing+" mm centres"},{on:"Wool 2",label:"Mineral wool between studs"},{on:"OSB sheathing",label:"OSB sheathing braces the frame"},{on:"Breather membrane",label:"Breather membrane"},{on:"Batten 2",label:"Battens drain and vent the cavity"},{on:"Board 4",label:"Timber cladding"},{on:"Sole plate",label:"Sole plate on a DPC, bolted down"}
];
const v=variables({}),left=v["layout.margin.side"],upper=v["layout.region.body.y"],wide=v["layout.region.body.w"],high=v["layout.region.body.h"];
insert({kind:"text",parent:slide,textStyle:"body2",box:{x:left,y:upper,w:wide*0.3,h:high},text:"**1. Frame.** Studs at 600 mm centres stand between a sole plate and a head binder, with noggins between\u00a0them.\n\n**2. Insulate.** Mineral wool fills each bay between the\u00a0studs.\n\n**3. Brace.** OSB sheathing nailed to the studs keeps the frame square and\u00a0stiff.\n\n**4. Shed water.** A breather membrane and battens make a drained, vented cavity behind the\u00a0cladding."});
insert({kind:"block",block:"figure",parent:slide,box:{x:left+wide*0.32,y:upper,w:wide*0.68,h:v["layout.region.source.y"]-upper},parts,pins,camera:{azimuth:128,elevation:24},studio:{materials,ground:0.4,exposure:1.05,light:[0.4,0.6,0.8],environment:{preset:"daylight",rotation:-20,intensity:1},shadows:{softness:0.5,occlusion:0.85,radius:100},dimensions:[{from:{on:"Stud 3",at:[0,d/2,height/2]},to:{on:"Stud 4",at:[0,d/2,height/2]},value:spacing,unit:"mm"}]}});
```

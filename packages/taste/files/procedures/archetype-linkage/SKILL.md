---
name: archetype-linkage
description: "Run this for a mechanism with no recipe of its own: a lid, hatch, pedal, hinged panel, arm or door that turns on pins, lifted or pulled by hydraulic cylinders, gas struts, springs or linear actuators, posed mid-motion with arrows and labels."
---

# Linkage mechanism

An archetype: rigid bodies that turn on pins, moved by actuators. Copy this script first and make it your subject: a body, a lid on a `hinge`, one `ram` on each side from body to lid, an arc arrow about the pin, and labels away from the hinge. `spot` gives a point in a body's own frame, so the ram gets its length from its two pins and stays attached in every pose.

Change these to make your subject:

- `span`, `high`, `deep` size the body. Replace its box with your subject's shape (a bin, a car body, a bed frame, a cabinet), and keep the hinge on its edge.
- `open` poses the lid in degrees. Keep it between 35 and 65 so the ram and the gap show.
- `base` is where the ram meets the body; `[ride,-1]` is its head on the lid, in the lid's frame. Move both, never the ram's length.
- `bore` keeps the ram thick enough to see at slide size; never below 3.
- Rename the parts and labels. Pin the parts far from the hinge, and the hinge once.

```
const open=50;
const span=90;
const high=50;
const deep=60;
const bore=3.5;
const ride=28;
const angle=-62;
const slide=insert({kind:"slide"});
const r=(n)=>Math.round(n*100)/100;
const deg=(a)=>a*180/Math.PI;
const materials=[
{name:"Body",finish:"enamel",color:"#3d5a73"},
{name:"Lid",finish:"enamel",color:"#d4d8dc"},
{name:"Pin",finish:"chrome"},
{name:"Barrel",finish:"enamel",color:"#24282d"},
{name:"Rod",finish:"chrome"},
{name:"Move",color:"#e0452b",roughness:0.4}];
const parts=[];
const add=(name,material,shape,at,rotate=[0,0,0])=>parts.push({name,material,shape,at:at.map(r),rotate:rotate.map(r)});
const hinge=(pin,turn,side=1)=>({pin,turn,side});
const spot=(body,[u,v],a=body.turn*Math.PI/180)=>[body.pin[0]+body.side*(u*Math.cos(a)-v*Math.sin(a)),body.pin[1]+u*Math.sin(a)+v*Math.cos(a)];
const tilt=(from,to)=>deg(Math.atan2(to[1]-from[1],to[0]-from[0]));
const beam=(name,material,from,to,y,width,thick)=>add(name,material,{kind:"box",size:[Math.hypot(to[0]-from[0],to[1]-from[1]),width,thick]},[(from[0]+to[0])/2,y,(from[1]+to[1])/2],[0,-tilt(from,to),0]);
const pin=(name,p,y,length,radius=2.2)=>add(name,"Pin",{kind:"cylinder",radius,height:length,segments:24},[p[0],y,p[1]],[90,0,0]);
const ram=(name,from,to,y,barrel)=>{
const len=Math.hypot(to[0]-from[0],to[1]-from[1]),k=(t)=>[from[0]+(to[0]-from[0])*t,y,from[1]+(to[1]-from[1])*t];
const turn=[0,90-tilt(from,to),0];
add(name+" barrel","Barrel",{kind:"cylinder",radius:bore,height:barrel,segments:32},k(barrel/2/len),turn);
add(name+" rod","Rod",{kind:"cylinder",radius:bore*0.45,height:len-barrel+4,segments:20},k(1-(len-barrel+4)/2/len),turn);
pin(name+" base pin",from,y,6,bore*0.8);
pin(name+" rod pin",to,y,6,bore*0.8);
};
const pivot=[0,high];
const lid=hinge(pivot,open);
add("Body","Body",{kind:"box",size:[span,deep,high]},[span/2,0,high/2]);
beam("Lid","Lid",spot(lid,[0,1.5]),spot(lid,[span,1.5]),0,deep+2,3);
pin("Hinge pin",pivot,0,deep+8);
const base=[span*0.55,high*0.4];
const barrel=Math.hypot(...spot(hinge(pivot,0),[ride,-1]).map((n,i)=>n-base[i]))-3;
for (const y of [-1,1]) ram("Ram "+(y<0?"front":"back"),base,spot(lid,[ride,-1]),y*(deep/2+bore+1),barrel);
const arc=[...Array(5)].map((_,i)=>spot(hinge(pivot,Math.max(0,open-30)+i*7.5),[span+8,0]));
add("Lid opens","Move",{kind:"arrow",points:arc.map(p=>[p[0],-deep/2-10,p[1]]),radius:1.4,head:7},[0,0,0]);
insert({kind:"text",parent:slide,textStyle:"title",text:"Two rams hold the lid "+open+" degrees open"});
const pins=[
{on:"Lid",label:"Lid turns on the hinge"},
{on:"Ram front barrel",label:"Ram pushes the lid up"},
{on:"Body",label:"Body carries the hinge and the ram base"},
{on:"Hinge pin",label:"Hinge pin"},
{on:"Lid opens",label:"Lid swings up about the pin"}];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:14},
studio:{materials,ground:0.4,exposure:1.1,environment:{preset:"softbox",rotation:300,intensity:1.2},
shadows:{softness:0.5,occlusion:0.8,radius:14}}});
```

## The full example: a drawbridge

Two leaves hinge on trunnion pins at the piers, and two cylinders under each leaf push it up. `open` sets the pose in degrees.

Change these to grow it into a larger mechanism:

- `hinge` makes a body that turns about a pin by an angle; side -1 points it toward -x. Give it a parent body to hang an arm on an arm: its pin rides on the parent.
- `beam` draws a panel, arm or link between two points; `width` is its depth across the slide.
- `ram` draws a cylinder or linear actuator between a fixed point and a point on a body. For a gas strut give it a thin rod; for a spring use a `helix` between the same two points.
- Put a `pin` at every joint and both ends of every actuator.
- Pose the bodies mid-motion with the named angles, and show the motion with `arrow` parts in a bright material.
- Pin 4 to 6 parts. Keep `angle` for the first render.

```
const open=55;
const half=60;
const deck=40;
const width=56;
const angle=-70;
const slide=insert({kind:"slide"});
const r=(n)=>Math.round(n*100)/100;
const deg=(a)=>a*180/Math.PI;
const materials=[
{name:"Stone",finish:"stone",color:"#a9a49b"},
{name:"Water",color:"#3f7896",roughness:0.15},
{name:"Road",color:"#3a3d42",roughness:0.9},
{name:"Leaf",finish:"enamel",color:"#2f6b4f"},
{name:"Pin",finish:"chrome"},
{name:"Barrel",finish:"enamel",color:"#e2b33c"},
{name:"Rod",finish:"chrome"},
{name:"Move",color:"#e0452b",roughness:0.4}];
const parts=[];
const add=(name,material,shape,at,rotate=[0,0,0])=>parts.push({name,material,shape,at:at.map(r),rotate:rotate.map(r)});
const hinge=(pin,turn,side=1,parent)=>({pin:parent?spot(parent,pin):pin,turn:turn+(parent?parent.turn:0),side:side*(parent?parent.side:1)});
const spot=(body,[u,v],a=body.turn*Math.PI/180)=>[body.pin[0]+body.side*(u*Math.cos(a)-v*Math.sin(a)),body.pin[1]+u*Math.sin(a)+v*Math.cos(a)];
const tilt=(from,to)=>deg(Math.atan2(to[1]-from[1],to[0]-from[0]));
const beam=(name,material,from,to,y,width,thick)=>{
const len=Math.hypot(to[0]-from[0],to[1]-from[1]);
add(name,material,{kind:"box",size:[len,width,thick]},[(from[0]+to[0])/2,y,(from[1]+to[1])/2],[0,-tilt(from,to),0]);
};
const pin=(name,p,y,length,radius=2.2)=>add(name,"Pin",{kind:"cylinder",radius,height:length,segments:24},[p[0],y,p[1]],[90,0,0]);
const ram=(name,from,to,y,barrel,bore=4.5)=>{
const len=Math.hypot(to[0]-from[0],to[1]-from[1]),k=(t)=>[from[0]+(to[0]-from[0])*t,y,from[1]+(to[1]-from[1])*t];
const turn=[0,90-tilt(from,to),0];
add(name+" barrel","Barrel",{kind:"cylinder",radius:bore,height:barrel,segments:40},k(barrel/2/len),turn);
add(name+" rod","Rod",{kind:"cylinder",radius:bore*0.45,height:len-barrel+6,segments:20},k(1-(len-barrel+6)/2/len),turn);
pin(name+" base pin",from,y,10);
pin(name+" rod pin",to,y,10);
reach.push(len);
};
add("Water","Water",{kind:"box",size:[2*half+140,150,2]},[0,0,1]);
const reach=[];
for (const side of [-1,1]) {
const name=side<0?"Left":"Right";
const pivot=[side*half,deck];
add(name+" pier","Stone",{kind:"box",size:[60,width+14,deck-3]},[side*(half+30),0,(deck-3)/2]);
add(name+" road","Road",{kind:"box",size:[58,width,5]},[side*(half+31),0,deck]);
const leaf=hinge(pivot,open,-side);
const flat=hinge(pivot,0,-side);
beam(name+" leaf","Leaf",spot(leaf,[0,0]),spot(leaf,[half-1,0]),0,width,4);
beam(name+" leaf road","Road",spot(leaf,[0,2.5]),spot(leaf,[half-1,2.5]),0,width-8,1);
for (const y of [-1,1]) beam(name+" rail "+(y<0?"front":"back"),"Leaf",spot(leaf,[0,5]),spot(leaf,[half-1,5]),y*(width/2-1),1.2,4);
for (const y of [-1,1]) beam(name+" girder "+(y<0?"front":"back"),"Leaf",spot(leaf,[0,-5]),spot(leaf,[half-1,-5]),y*(width/2-3),5,8);
beam(name+" lift beam","Leaf",spot(leaf,[20,-7]),spot(leaf,[26,-7]),0,width-10,6);
pin(name+" trunnion",pivot,0,width+12,4);
const base=[side*(half-3),8];
const barrel=Math.hypot(...spot(flat,[23,-10]).map((n,i)=>n-base[i]))-4;
const tip=spot(leaf,[23,-10]);
for (const y of [-1,1]) ram(name+" cylinder "+(y<0?"front":"back"),base,tip,y*16,barrel);
const rodAt=(t)=>[base[0]+(tip[0]-base[0])*t,-30,base[1]+(tip[1]-base[1])*t];
add(name+" rod extends","Move",{kind:"arrow",points:[rodAt(0.45),rodAt(0.95)],radius:1.2,head:6},[0,0,0]);
const arc=[...Array(5)].map((_,i)=>spot(hinge(pivot,Math.max(0,open-30)+i*7.5,-side),[half+6,0]));
add(name+" leaf rises","Move",{kind:"arrow",points:arc.map(p=>[p[0],-width/2-8,p[1]]),radius:1.4,head:7},[0,0,0]);
};
const most=Math.max(...reach)/10;
insert({kind:"text",parent:slide,textStyle:"title",text:"Cylinders that reach "+most.toFixed(1)+" m hold each leaf "+open+" degrees open"});
const pins=[
{on:"Left trunnion",label:"Each leaf turns on a trunnion pin"},
{on:"Left cylinder front barrel",label:"Hydraulic cylinder pushes the leaf up"},
{on:"Left girder front",label:"Steel girders stiffen the leaf"},
{on:"Right pier",label:"Pier carries the pin and the cylinder base"},
{on:"Right leaf road",label:"Leaves meet in the middle to carry the road"}];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:12},
studio:{materials,ground:0.4,exposure:1.1,environment:{preset:"softbox",rotation:300,intensity:1.2},
shadows:{softness:0.5,occlusion:0.8,radius:18}}});
```

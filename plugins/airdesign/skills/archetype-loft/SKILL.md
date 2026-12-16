---
name: archetype-loft
description: "Run this to draw a loft, duplex or mezzanine home on two levels for a client: a double-height living space, an upper floor, an open oak stair that rises from the floor and lands on it, a steel beam and columns that carry it, railings, and a dollhouse cut that shows both levels, with finish labels and width and depth in metres."
---

# Loft

Run the whole script. It draws one double-height room of height `H` with a loft at `L` along the left wall, set `F` back from the front wall. An open stair, oak treads on two steel stringers, rises from the floor along the back wall and its top tread lands on the loft edge. A steel beam on two columns carries both open edges of the loft, and railings run along both open edges and the open side of the stair. The front and left walls are cut low, so both levels and the loft slab show.

- Keep `L` from 250 to 300 and `H` near `2*L`. The stair takes `L/18` risers, rounded, and its treads fill the width beside the loft, so keep `W-M` at least `1.2*L` for treads 21 deep. The stair, its rail, the beam and the loft gap all follow `L`, so change `L`, never the stair alone. A stair whose top tread meets no floor is named in `problems`.
- Every open edge of the loft gets a railing. A loft that stops at a wall needs none there; keep `F` at least 80 so the front edge reads as open.
- Furniture on the loft stands at height `L`. The room under the loft has 2.3 m of headroom below the beam: put dining, a desk or a sofa there, clear of the columns.
- Windows are at most 300 tall. For glass up a double-height wall, stack two windows with a 16 cm transom, as here.
- Pin parts by name. The stair's pin sits on its middle tread. When a note offers a point, use that point; it shows clear of the parts in front.
- For one room on one floor use `archetype-room`. For a section through a whole house use `archetype-house`.

```
const W=640,D=500,H=540,T=12,L=270,M=260,F=100,near=24;
const steps=Math.round(L/18),tread=Math.min(26,Math.floor((W-M-10)/steps)),run=steps*tread,edge=-W/2+M;
const openings=[
{name:"Tall window",wall:"right",kind:"window",at:40,width:220,height:250,sill:20},
{name:"Upper window",wall:"right",kind:"window",at:40,width:220,height:200,sill:286},
{name:"Bedroom window",wall:"back",kind:"window",at:-230,width:120,height:120,sill:L+90},
{name:"Entry",wall:"front",kind:"door",at:-150,width:90,height:210}];
const slide=insert({kind:"slide"});
const v=variables({}),m=v["layout.margin.side"],w=v["layout.region.body.w"],u=v["gap.group"],top=v["gap.section"],titleH=top+u;
insert({kind:"text",parent:slide,textStyle:"title",text:"An oak stair rises to a sleeping loft over the dining table",box:{x:m,y:top,w,h:titleH}});
const materials=[["Wall","f4ecdd"],["Floor","b99473",{pattern:{kind:"planks",pitch:20},roughness:0.66}],
["Ceiling","efe8dc"],["Dark","42281f",{roughness:0.5}],
["Glass","f7f8f6",{finish:"glass",roughness:0.08}],["Oak","875738",{pattern:{kind:"wood",pitch:30,strength:0.9,bump:0.18},roughness:0.56}],
["Fabric","d6c5ad",{pattern:{kind:"fabric",pitch:0.3,strength:0.5,bump:0.55}}],["Accent","b75531"],["Linen","f5ead6"],
["Rug","e2d3ba",{pattern:{kind:"fabric",pitch:1,strength:0.6,bump:0.6},roughness:1}],["Stone","e4d8c6",{pattern:{kind:"quartz",pitch:4},roughness:0.38}],
["Shade","fff2db",{emission:0.68}],["Leaf","526438"],["Shoot","90934c"],
["Steel","3b3a38",{finish:"steel",roughness:0.4}]].map(([name,color,more])=>({name,color:"#"+color,roughness:0.9,...more}));
const parts=[];
const r=n=>Math.round(n*100)/100;
const add=(name,material,shape,at,more={})=>parts.push({name,material,shape,at:at.map(r),...more});
const box=(x,y,z,bevel=0)=>({kind:"box",size:[x,y,z].map(r),bevel});
const rect=(a,b,z,top)=>[[a,z],[b,z],[b,top],[a,top]].map(p=>p.map(r));
const walls={back:[0,D/2,0,W+2*T,H],left:[-W/2,0,90,D,near],front:[0,-D/2,180,W+2*T,near],right:[W/2,0,270,D,H]};
add("Floor slab","Dark",box(W+2*T,D+2*T,10),[0,0,-7]);
add("Plank floor","Floor",box(W,D,2),[0,0,-1]);
for (const [side,[x,y,t,len,h]] of Object.entries(walls)) {
const [c,s]=[Math.cos(t*Math.PI/180),Math.sin(t*Math.PI/180)];
const spot=(u,off)=>[x+c*u+s*off,y+s*u-c*off];
if (h<H) add(side+" enclosure","Wall",box(len,T,H),[...spot(0,-T/2),H/2],{rotate:[0,0,t],seen:false});
const pane=(name,material,outline,off,height,holes=[])=>add(name,material,{kind:"extrude",outline,...(holes.length?{holes}:{}),height,bevel:0},[...spot(0,off),0],{rotate:[90,0,t]});
const wall=side[0].toUpperCase()+side.slice(1)+" wall";
const mine=openings.filter(o=>o.wall===side);
const doors=mine.filter(o=>o.kind==="door").sort((p,q)=>p.at-q.at);
const cuts=[-len/2,...doors.flatMap(o=>[o.at-o.width/2,o.at+o.width/2]),len/2];
for (let k=0;k<cuts.length;k+=2) {
const [a,b]=cuts.slice(k,k+2);
const n=k?" "+(k/2+1):"";
const holes=h<H?[]:mine.filter(o=>o.kind==="window"&&o.at>a&&o.at<b).map(o=>({outline:rect(o.at-o.width/2,o.at+o.width/2,o.sill,o.sill+o.height)}));
if (b-a>1) pane(wall+n,h<H?"Dark":"Wall",rect(a,b,0,h),-T/2,T,holes);
};
if (h<H) continue;
for (const {name,kind,at,width,height,sill=0} of mine) {
const door=kind==="door";
if (door) pane(name+" head","Wall",rect(at-width/2,at+width/2,height,h),-T/2,T);
add(name,door?"Oak":"Dark",{kind,width,height,depth:T,finishes:door?{handles:"Steel",frame:"Dark"}:{glass:"Glass"}},[...spot(at,-T/2),sill],{rotate:[0,0,t]});
};
};
add("Ceiling","Ceiling",box(W+2*T,D+2*T,6),[0,0,H+3],{seen:false});
const P=D-F,front=D/2-P;
add("Loft slab","Wall",box(M,P,18),[-W/2+M/2,F/2,L-11]);
add("Loft floor","Floor",box(M,P,2),[-W/2+M/2,F/2,L-1]);
add("Edge beam","Steel",box(16,P,20),[edge-8,F/2,L-30]);
add("Front beam","Steel",box(M-16,16,20),[edge-M/2,front+8,L-30]);
add("Columns","Steel",box(14,14,L-40),[edge-8,front+8,L/2-20],{repeat:{count:2,step:[0,P/2,0],turn:0}});
add("Oak stair","Oak",{kind:"stair",width:90,steps,height:L,tread,open:true,finishes:{treads:"Oak",stringers:"Steel"}},[edge+run/2,D/2-45,0],{rotate:[0,0,90]});
const gap=D/2-90,rail=gap-front;
add("Loft balusters","Steel",box(2,2,96),[edge-3,front+6,L+48],{repeat:{count:Math.floor((rail-12)/12)+1,step:[0,12,0],turn:0}});
add("Loft rail","Oak",box(6,rail,5),[edge-3,(gap+front)/2,L+98]);
add("Front balusters","Steel",box(2,2,96),[-W/2+6,front+3,L+48],{repeat:{count:Math.floor((M-12)/12)+1,step:[12,0,0],turn:0}});
add("Front rail","Oak",box(M,6,5),[edge-M/2,front+3,L+98]);
const pitch=Math.atan2(L,run)*180/Math.PI;
add("Stair balusters","Steel",box(2,2,90),[edge+run-tread/2,gap+3,L/steps+45],{repeat:{count:Math.ceil(steps/2),step:[-2*tread,0,2*L/steps],turn:0}});
add("Stair rail","Oak",box(Math.hypot(run,L),6,5),[edge+run/2,gap+3,L/2+L/steps/2+90],{rotate:[0,pitch,0]});
const turn=t=>({rotate:[0,0,t]});
const pendant=(x,y,z,from,width=48)=>add("Pendant "+x,"Dark",{kind:"pendant",height:from-z,width,finishes:{shade:"Shade"}},[x,y,z]);
add("Bed","Linen",{kind:"bed",finishes:{base:"Oak",headboard:"Fabric",shams:"Fabric",throw:"Accent"}},[-W/2+130,D/2-112,L]);
add("Loft rug","Rug",{kind:"rug",width:230,depth:160,finishes:{binding:"Accent"}},[-W/2+130,-40,L]);
add("Table","Oak",{kind:"diningTable"},[-W/2+130,-70,0],turn(90));
for (const s of [-1,1]) add("Chairs "+s,"Dark",{kind:"chair",finishes:{seat:"Fabric"}},[-W/2+130+s*55,-130,0],{...turn(s>0?90:270),repeat:{count:2,step:[0,60,0],turn:0}});
pendant(-W/2+130,-70,150,L-20);
add("Rug","Rug",{kind:"rug",width:240,depth:300,finishes:{binding:"Fabric"}},[160,-60,0]);
add("Sofa","Fabric",{kind:"sofa",finishes:{base:"Dark",cushions:"Accent"}},[130,-190,0],turn(180));
add("Coffee table","Dark",{kind:"coffeeTable",finishes:{top:"Oak"}},[130,-70,2]);
add("Fig","Stone",{kind:"plant",finishes:{stem:"Dark",leaves:"Leaf",shoots:"Shoot"}},[280,-210,0]);
const mid=Math.ceil(steps/2);
const pins=[["Bed","Linen bed on the loft"],["Oak stair",steps+" oak treads up "+L/100+" m",[0,tread*(mid-0.5)-run/2,mid*L/steps]],["Tall window",H/100+" m of glass"],["Columns","Steel beam and columns"],["Table","Dining under the loft"],["Sofa","Linen sofa"]].map(([on,label,at])=>({on,label,...(at?{at:at.map(r)}:{})}));
const dim=(a,b,value)=>({from:{on:"Floor slab",at:a},to:{on:"Floor slab",at:b},value,unit:"m",offset:20});
const dimensions=[dim([-W/2,D/2+T,H+7],[W/2,D/2+T,H+7],W/100),dim([W/2+T,-D/2,H+7],[W/2+T,D/2,H+7],D/100)];
insert({kind:"block",block:"figure",parent:slide,box:{x:m,y:top+titleH+u,w,h:v["layout.region.body.y"]+v["layout.region.body.h"]-top-titleH},parts,pins,camera:{azimuth:-110,elevation:32},
studio:{materials,dimensions,ground:0.17,room:{sun:[1,-0.3,0.6],sky:2}}});
```

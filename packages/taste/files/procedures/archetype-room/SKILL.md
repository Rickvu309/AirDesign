---
name: archetype-room
description: "Run this to draw a room or home interior in 3D for a client: a living room, bedroom, kitchen, dining room, home office or bathroom as a dollhouse view with walls, doors, windows, a plank floor, ceiling and pendant, furniture, finish labels and width and depth in metres."
---

# Room

An archetype: one furnished room seen from above at a corner, with the two near walls cut low so the client reads their own room at a glance. Sizes are in centimetres. `openings` cut doors and windows into the walls. The ceiling is a faint shell, so the pendant hangs from it.

Change these to make your room:

- `W`, `D`, `H`: the room's inside width (x), depth (y) and height. Dimensions print in metres.
- `openings`: `wall` is `back`, `left`, `front` or `right`; `at` is the centre from the wall's middle, plus to your right as you face the wall from inside. A window needs `sill`; a door swings into the room.
- `plank` and the colours in `materials`: name the client's finishes in the pins, such as "Oak boards, 20 cm wide".
- `light` points to its source as [right, down, toward viewer]; aim it from the window: [0.4,-0.6,-0.6] for the back wall, [-0.7,-0.6,-0.4] for the left.
- `near`: the front and right walls stop at 24 cm in the slab colour, and doors there show as gaps. `near:90` cuts them at 90 cm, `near:0` leaves them out.
- `eye:true` stands the client by the front wall at 150 cm under a solid ceiling; turn its `azimuth` to what they see first. Put it on the next slide.
- Each helper gets a name, a floor spot `x,y` (0,0 is the centre) and a `turn`: the front faces -y at 0, -x at -90 and +x at 90, so the back meets its wall.
- Living room: `sofa`, `rug`, `table` for a round coffee table, `cabinets` for a low media unit and a sideboard with a stone top, and `plant`. For a bedroom or a kitchen with dining, replace the lines from `rug` to `pendant` with its line below and rewrite the pins. A home office is a 74 cm `cabinets` desk and 35 cm deep shelves; a bathroom an 85 cm vanity and a box shower tray.
- Keep 4 to 7 pins on visible pieces, in material words. Pin a window by its `frame`.

```
const claim="A calm living room arranged around the tall window";
const W=500;
const D=400;
const H=270;
const T=12;
const plank=20;
const openings=[
{name:"Tall window",wall:"back",kind:"window",at:60,width:180,height:220,sill:20},
{name:"Door",wall:"left",kind:"door",at:-145,width:90,height:210},
{name:"Entry",wall:"right",kind:"door",at:-110,width:90,height:210}];
const eye=false;
const near=eye?H:24;
const ceiling=true;
const angle=-55;
const slide=insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:claim});
const materials=[["Wall","f4ecdd"],["Floor","b99473",{pattern:{kind:"wood",pitch:3,strength:0.5,bump:0.18},roughness:0.66}],
["Ceiling","efe8dc",eye?{emission:0.6}:{finish:"ghost",ghost:0.3}],["Dark","42281f",{roughness:0.5}],
["Glass","f7f8f6",{finish:"glass",roughness:0.08,emission:0.72}],["Oak","71442f",{pattern:{kind:"wood",pitch:2.4,strength:0.43,bump:0.18},roughness:0.56}],
["Fabric","d6c5ad",{pattern:{kind:"fabric",pitch:1.6,strength:0.5,bump:0.55}}],["Accent","b75531"],["Linen","f5ead6"],
["Rug","e2d3ba",{pattern:{kind:"fabric",pitch:2.1,strength:0.6,bump:0.6},roughness:1}],["Stone","ddc9aa",{pattern:{kind:"stone",pitch:3.2,strength:0.32,bump:0.18},roughness:0.64}],
["Shade","fff2db",{emission:0.38}],["Leaf","5f6b3a"]].map(([name,color,more])=>({name,color:"#"+color,...(more?.ghost?{}:{roughness:0.9}),...more}));
const parts=[];
const r=n=>Math.round(n*100)/100;
const add=(name,material,shape,at,more={})=>parts.push({name,material,shape,at:at.map(r),...more});
const box=(x,y,z,bevel=0)=>({kind:"box",size:[x,y,z].map(r),bevel});
const rect=(a,b,z,top)=>[[a,z],[b,z],[b,top],[a,top]].map(p=>p.map(r));
const walls={back:[0,D/2,0,W+2*T,H],left:[-W/2,0,90,D,H],front:[0,-D/2,180,W+2*T,near],right:[W/2,0,270,D,near]};
add("Floor slab","Dark",box(W+2*T,D+2*T,10),[0,0,-7]);
add("Plank floor","Floor",box(W,plank-0.6,2,0.3),[0,-D/2+plank/2,-1],{repeat:{count:Math.floor(D/plank),turn:0,step:[0,plank,0]}});
for (const [side,[x,y,t,len,h]] of Object.entries(walls)) {
if (h<=0) continue;
const [c,s]=[Math.cos(t*Math.PI/180),Math.sin(t*Math.PI/180)];
const spot=(u,off)=>[x+c*u+s*off,y+s*u-c*off];
const pane=(name,material,outline,off,height,holes=[])=>add(name,material,{kind:"extrude",outline,...(holes.length?{holes}:{}),height,bevel:0},[...spot(0,off),0],{rotate:[90,0,t]});
const wall=side[0].toUpperCase()+side.slice(1)+" wall";
const inner=t%180?D/2:W/2;
const mine=openings.filter(o=>o.wall===side);
const doors=mine.filter(o=>o.kind==="door").sort((p,q)=>p.at-q.at);
const cuts=[-len/2,...doors.flatMap(o=>[o.at-o.width/2,o.at+o.width/2]),len/2];
for (let k=0;k<cuts.length;k+=2) {
const [a,b]=cuts.slice(k,k+2);
const n=k?" "+(k/2+1):"";
const holes=h<H?[]:mine.filter(o=>o.kind==="window"&&o.at>a&&o.at<b).map(o=>({outline:rect(o.at-o.width/2,o.at+o.width/2,o.sill,o.sill+o.height)}));
if (b-a>1) pane(wall+n,h<H?"Dark":"Wall",rect(a,b,0,h),-T/2,T,holes);
if (h===H&&Math.min(b,inner)-Math.max(a,-inner)>1) pane(wall+" skirting"+n,"Wall",rect(Math.max(a,-inner),Math.min(b,inner),0,8),0.75,1.5);
};
if (h<H) continue;
for (const o of doors) {
const [a,b,top]=[o.at-o.width/2,o.at+o.width/2,o.height];
pane(o.name+" head","Wall",rect(a,b,top,h),-T/2,T);
const [hx,hy]=spot(a+2,2);
const swing=(t-60)*Math.PI/180;
add(o.name,"Oak",box(o.width-4,4,top-2,0.5),[hx+Math.cos(swing)*(o.width-4)/2,hy+Math.sin(swing)*(o.width-4)/2,top/2],{rotate:[0,0,t-60]});
};
for (const o of mine.filter(o=>o.kind==="window")) {
const [a,b,z,top]=[o.at-o.width/2,o.at+o.width/2,o.sill,o.sill+o.height];
pane(o.name+" frame","Dark",rect(a-5,b+5,z-5,top+5),-T/2,T+2,[{outline:rect(a,b,z,top)}]);
pane(o.name+" mullion","Dark",rect(o.at-2,o.at+2,z,top),-T/2,6);
pane(o.name,"Glass",rect(a,b,z,top),-T+1,1);
};
};
if (ceiling) add("Ceiling","Ceiling",box(W+2*T,D+2*T,6),[0,0,H+3]);
const piece=(name,x,y,turn=0)=>(part,material,shape,[a,b,z],more={})=>{
const t=turn*Math.PI/180;
add(name+part,material,shape,[x+a*Math.cos(t)-b*Math.sin(t),y+a*Math.sin(t)+b*Math.cos(t),z],{rotate:[0,0,turn],...more});
};
const sofa=(name,x,y,turn,w=280,d=98,seats=3)=>{
const p=piece(name,x,y,turn);
const seat=(w-36)/seats;
p(" plinth","Dark",box(w-20,d-18,10),[0,0,5]);
p(" base","Fabric",box(w,d,18,4),[0,0,18]);
p(" back","Fabric",box(w,22,56,6),[0,d/2-11,47]);
for (const s of [-1,1]) p(" arm "+s,"Fabric",box(18,d-18,34,6),[s*(w/2-9),-9,44]);
for (let i=0;i<seats;i++) {
p(" seat "+(i+1),"Fabric",box(seat-1,d-24,16,6),[-w/2+18+seat/2+i*seat,-10,34]);
p(" cushion "+(i+1),"Fabric",box(seat-2,18,42,8),[-w/2+18+seat/2+i*seat,d/2-28,62],{rotate:[-14,0,turn]});
};
p(" pillow","Accent",box(42,16,42,8),[-w/2+50,d/2-44,60],{rotate:[-20,0,turn+12]});
};
const rug=(name,x,y,w=324,d=224)=>add(name,"Rug",box(w,d,2,0.6),[x,y,1]);
const table=(name,x,y,radius=46,h=36)=>{
add(name+" top","Oak",{kind:"cylinder",radius,height:4,segments:64,bevel:1},[x,y,h-2]);
add(name+" base","Oak",{kind:"cylinder",radius:25,height:h-4,segments:48},[x,y,(h-4)/2]);
};
const bed=(name,x,y,turn,w=180,l=200)=>{
const p=piece(name,x,y,turn);
p(" frame","Oak",box(w+13,l+12,26,2),[0,0,13]);
p(" mattress","Linen",box(w,l,23,5),[0,0,37.5]);
p(" duvet","Fabric",box(w+8,l*0.72,8,4),[0,-l*0.14,51]);
p(" fold","Linen",box(w+8,24,10,4),[0,l*0.22+4,52]);
for (const s of [-1,1]) p(" pillow "+s,"Linen",box(w/2-14,40,16,7),[s*w/4,l/2-28,56],{rotate:[-18,0,turn]});
p(" headboard","Fabric",box(w+30,10,107,4),[0,l/2+11,53.5]);
};
const cabinets=(name,x,y,turn,w=120,d=45,h=73,doors=2,top=true)=>{
const p=piece(name,x,y,turn);
const t=turn*Math.PI/180;
const dw=w/doors;
const step={repeat:{count:doors,turn:0,step:[r(dw*Math.cos(t)),r(dw*Math.sin(t)),0]}};
p(" plinth","Dark",box(w-12,d-10,10),[0,5,5]);
p(" case","Oak",box(w,d,h-13,0.6),[0,0,(h-3)/2+5]);
p(" fronts","Linen",box(dw-3,2,h-19,0.3),[-w/2+dw/2,-d/2-1,(h-3)/2+5],step);
p(" pulls","Dark",box(2,3,16,0.4),[-w/2+dw-8,-d/2-3,h-28],step);
if (top) p(" top","Stone",box(w+2,d+3,3,0.4),[0,0,h-1.5]);
};
const dining=(name,x,y,w=180,d=90,each=3)=>{
const two=(more={})=>({repeat:{count:2,turn:180,center:[x,y,0]},...more});
add(name+" top","Oak",box(w,d,4,1),[x,y,73]);
add(name+" legs","Oak",box(6,d-20,71),[x+w/2-14,y,35.5],two());
for (let k=0;k<each;k++) {
const cx=x-w/2+(w/each)*(k+0.5);
add(name+" chair "+(k+1),"Fabric",box(44,44,6,2),[cx,y-d/2-12,45],two());
add(name+" chair back "+(k+1),"Oak",box(44,4,42,1),[cx,y-d/2-34,69],two());
add(name+" chair stem "+(k+1),"Dark",{kind:"cylinder",radius:3,height:42},[cx,y-d/2-12,21],two());
};
};
const plant=(name,x,y,h=170)=>{
add(name+" pot","Stone",{kind:"lathe",segments:48,profile:[[0,0],[0,16],[4,18],[40,23],[40,20],[35,20],[35,0]]},[x,y,0]);
add(name+" stem","Dark",{kind:"tube",points:[[0,0,36],[2,-3,h*0.45],[-8,8,h*0.9]],radius:1.4},[x,y,0]);
const leaves=Array.from({length:24},(_,i)=>({kind:"ellipsoid",at:[24*Math.cos(i*2.4),24*Math.sin(i*2.4),h*(0.4+i/40)].map(r),radii:[16,6,2],rotate:[0,-24,i*137]}));
add(name,"Leaf",{kind:"sculpt",blend:0.5,resolution:64,primitives:leaves},[x,y,0]);
};
const pendant=(name,x,y,hang=90)=>{
add(name+" canopy","Dark",{kind:"cylinder",radius:6,height:2,segments:32},[x,y,H-1]);
add(name+" cord","Dark",{kind:"cylinder",radius:0.6,height:hang,segments:8},[x,y,H-2-hang/2]);
add(name,"Shade",{kind:"lathe",segments:48,profile:[[0,0],[0,9],[15,25],[31,21],[38,0]]},[x,y,H-2-hang-38]);
};
rug("Rug",-10,-10);
sofa("Sofa",150,-10,-90);
table("Coffee table",-15,-15);
cabinets("Media unit",-W/2+27,40,90,200,42,47,4);
cabinets("Sideboard",-150,D/2-25,0);
plant("Fig",205,160);
if (ceiling) pendant("Pendant",-15,-15);
const pins=[
{on:"Sofa seat 2",label:"Linen sofa, 2.8 m"},
{on:"Tall window frame",label:"Tall window, 1.8 x 2.2 m"},
{on:"Coffee table top",label:"Round oak table"},
{on:"Rug",label:"Wool rug, 3.2 x 2.2 m"},
{on:"Plank floor",label:"Oak boards, 20 cm wide"},
{on:"Fig",label:"Fiddle-leaf fig"}];
if (ceiling) pins.push({on:"Pendant",label:"Paper pendant"});
const z=H+7;
const dim=(a,b,value)=>({from:{on:"Floor slab",at:a},to:{on:"Floor slab",at:b},value,unit:"m",offset:20});
const dimensions=[dim([-W/2,D/2+T,z],[W/2,D/2+T,z],W/100),dim([-W/2-T,-D/2,z],[-W/2-T,D/2,z],D/100)];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:eye?{eye:[-120,-D/2+20,150],azimuth:-118,elevation:10,lens:24}:{azimuth:angle,elevation:35},
studio:{materials,dimensions:eye?[]:dimensions,ground:0.17,light:[0.4,-0.6,-0.6],exposure:1.04,shadows:{softness:0.28,occlusion:1,radius:40},
environment:{preset:"dark",intensity:1.28,lights:[{direction:[-0.45,-0.28,1],color:"#fff5ec",size:0.68,intensity:1.25}]}}});
```

Bedroom, then kitchen with dining:

```
bed("Bed",-W/2+118,0,90);cabinets("Wardrobe",W/2-110,D/2-31,0,200,60,230,4,false);plant("Fig",W/2-40,-D/2+50);pendant("Pendant",0,0);
cabinets("Kitchen run",0,D/2-30,0,360,60,90,6);cabinets("Tall units",-W/2+30,60,90,160,60,230,3,false);dining("Table",40,-60);pendant("Pendant",40,-60,110);
```

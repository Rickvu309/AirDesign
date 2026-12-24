---
name: archetype-room
description: "Run this to draw a room or home interior in 3D for a client: a living room, bedroom, kitchen, dining room, home office or bathroom at eye level or as a dollhouse view with walls, doors, windows, a plank floor, ceiling and pendant, furniture, finish labels and width and depth in metres."
---

# Room

{{deck}}
For wet rooms or up to 10 m², run `small-room` facing the fixture wall. Otherwise lead with the full-height room on a wide slide. Run again with `eye=false` for the labelled dollhouse, or run only that for a single cutaway. Set `room` to "living", "bedroom", "kitchen" (island) or "dining". For new decks see `room-spreads`.
{{page}}
For wet rooms or up to 10 m², run `small-room` facing the fixture wall. Otherwise lead with the full-height room. Run again with `eye=false` for the labelled dollhouse, or run only that for a single cutaway. Set `room` to "living", "bedroom", "kitchen" (island) or "dining".
{{end}}

- Use plan dimensions in cm. Facing a wall from inside, measure `at` right from centre. `near` cuts front and right.
- Aim from opposite the group. For the back wall use `azimuth:-90` (+y), left 0, right 180. Check the edges, entry and pins.
- Point `sun` at the window or set `skylight=true`. Walls and ceiling with `seen:false` still block light. See `studio-light`.
- Centre each piece. Turn 0 faces -y, 90 faces +x. See `studio-furniture` and `studio-fixtures`.
- Match labels and samples to `materials`. Try Japandi oak ad8963, flax e4dac8 and olive 777e5b or Indochine timber 432a22, ivory ecdebd and jade 216356.

{{page}}
On a page, leave out the title and note, and give the figure a box inside the page: the numbers below are for a slide 1920 wide.

{{end}}
```
const room="living";
const eye=true;
const skylight=false;
const W=500,D=400,H=270,T=12;
const dining=room==="dining",kitchen=dining||room==="kitchen",sleep=room==="bedroom";
const near=eye?H:24;
const openings=[
{name:"Window",wall:"back",kind:"window",at:sleep||kitchen?-50:60,width:180,height:kitchen?135:220,sill:kitchen?105:20},
{name:"Entry",wall:"front",kind:"door",at:sleep?-110:130,width:90,height:210}];
const title=dining?"A table\nfor six":kitchen?"Three at\nthe island":sleep?"Pale oak\nand olive":"A chaise\nin the sun";
const note=dining?"Oak and linen":kitchen?"Oak and quartz":sleep?"Linen and wool":"Oak and linen";
const materials=[["Wall","f4ecdd"],["Floor","b99473",{pattern:{kind:"planks",pitch:20},roughness:0.66}],
["Ceiling","efe8dc"],["Dark","42281f",{roughness:0.5}],
["Glass","f7f8f6",{finish:"glass",roughness:0.08}],["Oak",sleep?"ad8963":"875738",{pattern:{kind:"wood",pitch:30,strength:0.9,bump:0.18},roughness:0.56}],
["Fabric","d6c5ad",{pattern:{kind:"fabric",pitch:1.6,strength:0.5,bump:0.55}}],["Accent",sleep?"777e5b":"b75531"],["Linen","f5ead6"],
["Rug","e2d3ba",{pattern:{kind:"fabric",pitch:1,strength:0.6,bump:0.6},roughness:1}],["Stone","e4d8c6",{pattern:{kind:"quartz",pitch:4},roughness:0.38}],
["Shade","fff2db",{emission:0.68}],["Celadon","83856b",{roughness:0.32,coat:0.42}],["Leaf","526438"],["Shoot","90934c"],
["Brass","b58a52",{finish:"brass",roughness:0.32}],["Steel","b1aaa3",{finish:"steel",roughness:0.35}]].map(([name,color,more])=>({name,color:"#"+color,roughness:0.9,...more}));
const parts=[];
const r=n=>Math.round(n*100)/100;
const add=(name,material,shape,at,more={})=>parts.push({name,material,shape,at:at.map(r),...more});
const box=(x,y,z,bevel=0)=>({kind:"box",size:[x,y,z].map(r),bevel});
const rect=(a,b,z,top)=>[[a,z],[b,z],[b,top],[a,top]].map(p=>p.map(r));
const walls={back:[0,D/2,0,W+2*T,H],left:[-W/2,0,90,D,H],front:[0,-D/2,180,W+2*T,near],right:[W/2,0,270,D,near]};
add("Floor slab","Dark",box(W+2*T,D+2*T,10),[0,0,-7]);
add("Plank floor","Floor",box(W,D,2),[0,0,-1]);
for (const [side,[x,y,t,len,h]] of Object.entries(walls)) {
const [c,s]=[Math.cos(t*Math.PI/180),Math.sin(t*Math.PI/180)];
const spot=(u,off)=>[x+c*u+s*off,y+s*u-c*off];
if (h<H) add(side+" enclosure","Wall",box(len,T,H),[...spot(0,-T/2),H/2],{rotate:[0,0,t],seen:false});
if (h<=0) continue;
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
const finishes=door?{handles:"Brass",frame:"Dark"}:{glass:"Glass"};
add(name,door?"Oak":"Dark",{kind,width,height,depth:T,finishes},[...spot(at,-T/2),sill],{rotate:[0,0,t]});
};
};
const sky=rect(40,200,30,150),lid=rect(-W/2-T,W/2+T,-D/2-T,D/2+T);
add("Ceiling","Ceiling",skylight?{kind:"extrude",outline:lid,holes:[{outline:sky}],height:6,bevel:0}:box(W+2*T,D+2*T,6),[0,0,skylight?H:H+3],{seen:eye});
if (skylight) add("Skylight","Glass",{kind:"extrude",outline:sky,height:1,bevel:0},[0,0,H+5],{seen:eye});
const turn=t=>({rotate:[0,0,t]});
const pendant=(x,y,z,width=52)=>{
if (!eye) add("Ceiling track","Ceiling",box(x+W/2,4,2),[(x-W/2)/2,y,H-1]);
add("Pendant","Dark",{kind:"pendant",height:H-z-(eye?0:2),width,finishes:{shade:"Shade"}},[x,y,z]);
};
const plant=(x,y)=>add("Fig","Stone",{kind:"plant",finishes:{stem:"Dark",leaves:"Leaf",shoots:"Shoot"}},[x,y,0]);
const dish=(x,y,z)=>add("Dish","Celadon",{kind:"lathe",profile:[[0,0],[0,6],[2,9],[6,15],[6,14],[2,7],[1,0]]},[x,y,z]);
const print=(side,y,z)=>{
const x=side*W/2;
add("Frame","Dark",box(4,114,83),[x-side*2,y,z]);
add("Mat","Linen",box(1,110,79),[x-side*4.5,y,z]);
add("Sun","Accent",{kind:"cylinder",radius:24,height:1},[x-side*5.5,y+13,z+5],{rotate:[0,90,0]});
add("Horizon","Oak",box(1,98,10),[x-side*6.5,y,z-22]);
};
let labels;
if (sleep) {
add("Rug","Rug",{kind:"rug",width:245,depth:300,finishes:{binding:"Accent"}},[-75,0,0]);
add("Bed","Linen",{kind:"bed",finishes:{base:"Oak",headboard:"Fabric",shams:"Fabric",throw:"Accent"}},[-W/2+123,0,0],turn(90));
add("Oak ledge","Oak",box(10,320,114),[-W/2+5,0,57]);
add("Wardrobe","Oak",{kind:"wardrobe",width:170,doors:4,finishes:{handles:"Brass",base:"Dark"}},[145,D/2-30,0]);
add("Bedside ledge","Oak",box(42,48,8,1),[-W/2+31,-134,44]);
pendant(-W/2+31,-134,128,38);
add("Bedside table","Oak",box(42,48,8,1),[-W/2+31,134,44]);
add("Lamp","Celadon",{kind:"tableLamp",finishes:{shade:"Shade"}},[-W/2+31,134,48]);
add("Drapes","Linen",{kind:"curtain",width:70,height:H,finishes:{rail:"Dark"}},[-168,D/2-16,0]);
print(-1,0,174);
labels=[["Bed","Linen bedding"],["Oak ledge","Oak panelling"],["Wardrobe","Oak wardrobe"],["Rug","Wool rug"]];
} else if (kitchen) {
plant(-197,78);
print(-1,-42,155);
const finishes={base:"Dark",top:"Stone",handles:"Brass"};
add("Kitchen run","Oak",{kind:"kitchen",width:340,finishes:{...finishes,hardware:"Steel",sink:"Steel",hob:"Dark"}},[-30,D/2-32.5,0]);
add("Fridge","Steel",{kind:"fridge",finishes:{base:"Dark",handles:"Dark"}},[189,D/2-42,0]);
if (dining) {
add("Table","Oak",{kind:"diningTable"},[20,-20,0]);
for (const s of [-1,1]) add("Chairs "+s,"Dark",{kind:"chair",finishes:{seat:"Fabric"}},[-40,-20+s*64,0],{...turn(s>0?0:180),repeat:{count:3,step:[60,0,0],turn:0}});
pendant(20,-20,148);
dish(20,-20,75);
} else {
add("Island","Oak",{kind:"island",finishes},[20,-15,0],turn(180));
add("Stools","Dark",{kind:"stool",finishes:{seat:"Oak"}},[-46,-72,0],{repeat:{count:3,step:[66,0,0],turn:0}});
pendant(20,-15,164);
dish(55,-22,90);
};
labels=[["Kitchen run","Quartz worktop",[18,-18,90]],["Fridge","Brushed steel"],dining?["Table","Oak table"]:["Island","Oak island"],["Plank floor","Oak boards"]];
} else {
add("Rug","Rug",{kind:"rug",width:245,depth:320,finishes:{binding:"Fabric"}},[42,0,0]);
add("Sofa","Fabric",{kind:"sofa",chaise:"left",finishes:{base:"Dark",cushions:"Accent"}},[W/2-60,0,0],turn(-90));
add("Coffee table","Dark",{kind:"coffeeTable",finishes:{top:"Oak"}},[55,-38,2]);
add("Media ledge","Oak",box(40,220,12,1),[-W/2+24,0,38]);
add("Album","Dark",box(24,32,3,0.3),[50,-56,39.5],turn(-9));
add("Pages","Linen",box(24.1,32.1,2.4),[50,-56,39.5],turn(-9));
dish(62,-22,38);
if (eye) {
print(1,24,152);
add("Panelling","Oak",box(3,94,H),[W/2-1.5,-153,H/2]);
add("Reeds","Dark",box(2,2,H),[W/2-4,-195,H/2],{repeat:{count:15,step:[0,6,0],turn:0}});
};
add("Slats","Oak",box(4,5,H),[-W/2+2,-120,H/2],{repeat:{count:31,turn:0,step:[0,8,0]}});
add("TV","Dark",box(5,144,82),[-W/2+6,0,120]);
plant(76,150);
add("Curtains","Linen",{kind:"curtain",width:70,height:H,finishes:{rail:"Dark"}},[166,D/2-16,0]);
pendant(109,-105,147,43);
labels=[["Slats","Oak battens"],["Sofa","Linen L sofa",[-80,-93,42]],["Coffee table","Oak table",[24,-12,36]],["Rug","Wool rug"],["Curtains","Linen curtains"]];
};
const pins=eye?[]:[...labels,["Pendant","Paper pendant",sleep?[0,-19,14]:null]].map(([on,label,at])=>({on,label,...(at?{at}:{})}));
const z=H+7;
const dim=(a,b,value)=>({from:{on:"Floor slab",at:a},to:{on:"Floor slab",at:b},value,unit:"m",offset:20});
const dimensions=[dim([-W/2,D/2+T,z],[W/2,D/2+T,z],W/100),dim([-W/2-T,-D/2,z],[-W/2-T,D/2,z],D/100)];
const camera=eye?{eye:kitchen?[W/2-10,-D/2+8,143]:[sleep?W/2-12:50-W/2,0,122],azimuth:kitchen?-42:sleep?0:180,elevation:kitchen?18:9,lens:kitchen?20:sleep?29:25}:{azimuth:-55,elevation:32};
const studio={materials,dimensions:eye?[]:dimensions,ground:0.17,room:{sun:skylight?[0.3,0.4,1]:[sleep?0.56:-0.48,1,0.64],sky:2}};
const slide=insert({kind:"slide"});
const frame=(x,y,w,h)=>({x,y,w,h});
const say=(text,textStyle,x,y,w,h,color="text")=>insert({kind:"text",parent:slide,text,textStyle,color,box:frame(x,y,w,h)});
if (eye) {
say(room==="living"?"LIVING ROOM":room.toUpperCase(),"label",40,68,328,48,"accent1");
say(title,"title",40,386,328,300);
say(note,"body2",40,916,328,120,"text2");
} else say(title.replace("\n"," "),"title",120,40,1680,80);
insert({kind:"block",block:"figure",parent:slide,box:eye?frame(368,0,1552,1080):frame(48,120,1824,944),parts,pins,camera,studio});
```

Price the rooms with `product-list`: it adds every line, room and the total. Give each item a `picture`, an https address or a hash. Over 10 items, list one room per slide with `rooms:["Kitchen"]`. `view:"rooms"` gives the budget by room.

```
const items=[{room:"Living room",name:"Linen sofa",size:"280 x 95 cm",code:"FB-01",quantity:1,price:62},
{room:"Kitchen",name:"Dining chair",size:"45 cm seat",code:"WD-01",quantity:4,price:3.5}];
insert({kind:"block",block:"product-list",parent:insert({kind:"slide"}),unit:"Million VND",items});
insert({kind:"block",block:"product-list",parent:insert({kind:"slide"}),unit:"Million VND",view:"rooms",items});
```

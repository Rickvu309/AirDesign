---
name: study-water-cycle
description: "Run this to cut a landscape from sea to mountain and follow water through the water cycle."
---

# Water cycle

The sun evaporates sea water. The vapour cools into clouds that wind carries inland, and rain falls on high ground. Rivers carry runoff back to the sea. Some water soaks into the soil and flows slowly through the rock below as groundwater. Plants return vapour by transpiration. Heights are exaggerated.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Water evaporates, condenses, falls and flows back to the sea"});
const materials = [
  {name:"grass",color:"#7fa65a",roughness:0.85},
  {name:"soil",color:"#8a6440",roughness:0.9},
  {name:"aquifer",color:"#6f9bc0",roughness:0.8},
  {name:"rock",color:"#7d7772",roughness:0.9},
  {name:"sea",color:"#2f78b8",roughness:0.25},
  {name:"river",color:"#3d8fd0",roughness:0.25},
  {name:"tree",color:"#2f6a2e",roughness:0.8},
  {name:"trunk",color:"#6b4a2c",roughness:0.8},
  {name:"cloud",color:"#f4f6f8",roughness:0.9},
  {name:"raincloud",color:"#aeb6bf",roughness:0.9},
  {name:"rain",color:"#4a90d0",roughness:0.4},
  {name:"sun",color:"#ffc21a",emission:3},
  {name:"vapour",color:"#e0401a",roughness:0.4},
  {name:"water",color:"#1d4f8c",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const r1 = v => Math.round(v*10)/10;
const X0 = -100, X1 = 100, Y0 = -40, Y1 = 40, base = -30;
const ramp = (a,b,x) => { const t = Math.min(1,Math.max(0,(x-a)/(b-a))); return t*t*(3-2*t); };
const riverY = x => -8*Math.sin(x/22);
const h = (x,y) => -14+18*ramp(-62,-36,x)+44*Math.exp(-((x-62)**2/600+(y-4)**2/1100))+6*ramp(-30,60,x)-
  5*Math.exp(-((y-riverY(x))**2)/30)*ramp(-50,-38,x)*(1-ramp(40,58,x));
const field = (name,material,nx,ny) => {
  const vertices = [], faces = [], id = (i,j) => j*(nx+1)+i;
  for (let j=0;j<=ny;j++) for (let i=0;i<=nx;i++) {
    const x = X0+(X1-X0)*i/nx, y = Y0+(Y1-Y0)*j/ny; vertices.push([r1(x),r1(y),r1(h(x,y))]);
  }
  for (let j=0;j<ny;j++) for (let i=0;i<nx;i++) faces.push([id(i,j),id(i+1,j),id(i+1,j+1),id(i,j+1)]);
  const ring = [];
  for (let i=0;i<nx;i++) ring.push(id(i,0));
  for (let j=0;j<ny;j++) ring.push(id(nx,j));
  for (let i=nx;i>0;i--) ring.push(id(i,ny));
  for (let j=ny;j>0;j--) ring.push(id(0,j));
  const low = ring.map(k => { vertices.push([vertices[k][0],vertices[k][1],base]); return vertices.length-1; });
  ring.forEach((k,n) => { const m = (n+1)%ring.length; faces.push([k,low[n],low[m],ring[m]]); });
  vertices.push([(X0+X1)/2,(Y0+Y1)/2,base]);
  const c = vertices.length-1;
  low.forEach((k,n) => faces.push([c,low[(n+1)%low.length],k]));
  add(name,material,{kind:"mesh",vertices,faces});
};
field("Land","grass",44,18);
const strip = (name,material,top,bottom) => {
  const xs = Array.from({length:45},(_,i)=>X0+(X1-X0)*i/44);
  const outline = [...xs.map(x=>[r1(x),r1(top(x))]),...xs.reverse().map(x=>[r1(x),r1(bottom(x))])];
  add(name,material,{kind:"extrude",outline,height:0.6},[0,Y0-0.6,0],{rotate:[90,0,0]});
};
const ground = x => h(x,Y0);
strip("Soil","soil",ground,x=>ground(x)-4);
strip("Groundwater","aquifer",x=>ground(x)-4,x=>Math.min(ground(x)-5,-14+6*ramp(-40,80,x)-2));
strip("Bedrock","rock",x=>Math.min(ground(x)-5,-14+6*ramp(-40,80,x)-2),()=>base);
add("Sea","sea",{kind:"box",size:[46,80,16],bevel:0},[-77,0,-8]);
const river = Array.from({length:23},(_,i)=>{const x = 46-i*4; const y = riverY(x); return [r1(x),r1(y),r1(h(x,y)+0.6)];});
add("River","river",{kind:"tube",points:river,radius:1.6,segments:10});
const trees = [[-24,18],[-14,24],[-6,14],[4,26],[12,18]];
trees.forEach(([x,y],i) => {
  const z = h(x,y);
  add(`Trunk ${i}`,"trunk",{kind:"cylinder",radius:0.8,height:5,segments:12},[x,y,z+2]);
  add(`Tree ${i}`,"tree",{kind:"lathe",segments:24,profile:[[0,0],[0,5],[10,0.3],[10,0]]},[x,y,z+3.5]);
});
const puff = (name,material,at,size) => add(name,material,{kind:"sculpt",resolution:48,blend:3,primitives:[
  {kind:"sphere",at:[0,0,0],radius:7*size},{kind:"sphere",at:[8*size,0,-1],radius:5.5*size},
  {kind:"sphere",at:[-8*size,0,-1.5],radius:5*size},{kind:"sphere",at:[3*size,-2,4*size],radius:5*size}]},at);
puff("Cloud over the sea","cloud",[-48,0,42],1);
puff("Rain cloud","raincloud",[46,4,58],1.15);
[-6,0,6].forEach((dx,k) => add(`Rain ${k}`,"rain",{kind:"cylinder",radius:0.35,height:5,segments:8},[38+dx,4,44-k*3],{repeat:{count:5,step:[4,0,0]}}));
add("Sun","sun",{kind:"sphere",radius:7,segments:32},[-90,0,40]);
const flow = (name,material,points,radius=1.1) => add(name,material,{kind:"arrow",radius,points});
flow("Evaporation","vapour",[[-70,-10,2],[-66,-10,16],[-62,-10,32]]);
flow("Condensation","vapour",[[-34,0,46],[-4,0,52],[26,0,56]]);
flow("Precipitation","water",[[46,-6,48],[44,-6,40],[42,-6,32]]);
flow("Surface runoff","water",[[30,-12,22],[0,-14,10],[-28,-12,4]]);
flow("Infiltration","water",[[2,Y0-1.5,10],[2,Y0-1.5,4],[2,Y0-1.5,-4]],0.8);
flow("Groundwater flow","water",[[56,Y0-1.5,8],[14,Y0-1.5,-3],[-28,Y0-1.5,-9]],0.8);
flow("Transpiration","vapour",[[-6,14,24],[-8,12,32],[-12,10,40]],0.8);
const pins = [
  {on:"Evaporation",label:"Evaporation: the sun heats the sea"},
  {on:"Condensation",label:"Condensation: vapour cools into clouds"},
  {on:"Precipitation",label:"Precipitation: rain falls on high ground"},
  {on:"Surface runoff",label:"Runoff: rivers carry water to the sea"},
  {on:"Infiltration",label:"Infiltration: water soaks into the soil"},
  {on:"Groundwater flow",label:"Groundwater flows toward the sea"},
  {on:"Transpiration",label:"Transpiration: plants release vapour"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:-100,elevation:26},studio:{materials,exposure:1.05,ground:0}});
```

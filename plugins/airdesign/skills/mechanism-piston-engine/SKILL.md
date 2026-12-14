---
name: mechanism-piston-engine
description: "Run this to draw a four-stroke cylinder in section with its valves and cams."
---

# Four-stroke cylinder

`crank` is the angle from top dead centre over the 720° cycle: intake to 180, then compression, power and exhaust. The piston follows the slider crank of `stroke` and `rod`, and the half-speed cams lift each valve by its lobe.

```
const crank=90;
const stroke=80;
const rod=140;
const angle=292;
const slide=insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"On the intake stroke the cam holds the intake valve open"});
const round=n=>{const v=Math.round(n*1000)/1000; return Math.abs(v)<1e-12?0:v};
const rad=d=>d*Math.PI/180;
const r=stroke/2;
const pinX=round(r*Math.sin(rad(crank)));
const pinZ=round(r*Math.cos(rad(crank)));
const wrist=round(pinZ+Math.sqrt(rod*rod-pinX*pinX));
const hull=points=>{
  const p=[...points].sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  const cross=(o,a,b)=>(a[0]-o[0])*(b[1]-o[1])-(a[1]-o[1])*(b[0]-o[0]);
  const half=list=>{ const h=[]; for (const q of list) { while (h.length>1 && cross(h.at(-2),h.at(-1),q)<=0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p),...half([...p].reverse())].map(q=>q.map(round));
};
const circle=(cx,cz,radius,n=24)=>Array.from({length:n},(_,i)=>[cx+radius*Math.cos(2*Math.PI*i/n),cz+radius*Math.sin(2*Math.PI*i/n)]);
const materials=[
  {name:"Block",color:"#7d848c",roughness:0.62,pattern:{kind:"sandblasted",strength:0.5}},
  {name:"Head",finish:"aluminum",color:"#b9bec4",roughness:0.45},
  {name:"Piston",finish:"aluminum",roughness:0.3},
  {name:"Forged",finish:"steel",color:"#5d646c",roughness:0.36},
  {name:"Ground",finish:"steel",roughness:0.16},
  {name:"Valve",finish:"chrome",roughness:0.14},
  {name:"Spring",finish:"steel",color:"#3d6fa1",roughness:0.3,coat:0.3},
  {name:"Ceramic",color:"#f1efe9",roughness:0.3,coat:0.5},
  {name:"Ring",finish:"steel",color:"#2b2e33",roughness:0.3}
];
const parts=[];
const add=(name,material,shape,at=[0,0,0],options={})=>{ parts.push({name,material,shape,at,...options}); };
const across={rotate:[90,0,0]};
add("Cylinder wall","Block",{kind:"lathe",profile:[[70,52],[224,52]],wall:10,sweep:180,segments:72});
add("Cylinder head","Head",{kind:"boolean",op:"subtract",shapes:[
  {kind:"box",size:[120,54,46],at:[0,27,247]},
  {kind:"cylinder",radius:40,height:8,at:[0,0,226],segments:48},
  {kind:"tube",points:[[-20,0,230],[-30,0,246],[-62,0,256]],radius:11,segments:20},
  {kind:"tube",points:[[20,0,230],[30,0,246],[62,0,256]],radius:10,segments:20}
]});
add("Piston","Piston",{kind:"cylinder",radius:39.5,height:52,bevel:1.2,segments:64},[0,0,round(wrist+4)]);
for (let i=0; i<3; i += 1) add("Piston ring "+(i+1),"Ring",{kind:"torus",radius:39.4,tube:0.9,segments:64},[0,0,round(wrist+25-i*5)]);
add("Wrist pin","Ground",{kind:"cylinder",radius:9,height:66},[0,33,wrist],across);
const rodOutline=hull([...circle(pinX,pinZ,19),...circle(0,wrist,12)]);
add("Connecting rod","Forged",{kind:"extrude",outline:rodOutline,holes:[{center:[pinX,pinZ],radius:12,segments:28},{center:[0,wrist],radius:9,segments:24}],height:20,bevel:1},[0,10,0],across);
add("Crank pin","Ground",{kind:"cylinder",radius:12,height:24},[pinX,12,pinZ],across);
const web=hull([...circle(0,0,22),...circle(pinX,pinZ,18),...circle(round(-pinX*1.1),round(-pinZ*1.1),34,32)]);
for (const y of [-12,22]) add((y<0?"Front":"Rear")+" crank web","Forged",{kind:"extrude",outline:web,height:10,bevel:1},[0,y,0],across);
add("Main journal","Ground",{kind:"cylinder",radius:14,height:90},[0,0,0],across);
const lobe=(name,peak,x)=>{
  const dir=-90+(crank-peak)/2;
  const lift=phi=>{ const t=Math.abs(((phi+540) % 360)-180); return t<60?8*Math.pow(Math.cos(rad(t*1.5)),2):0; };
  const outline=Array.from({length:72},(_,i)=>{ const a=i*5; const rr=14+lift(a-dir); return [round(rr*Math.cos(rad(a))),round(rr*Math.sin(rad(a)))]; });
  add(name,"Ground",{kind:"extrude",outline,holes:[{center:[0,0],radius:5,segments:20}],height:14,bevel:0.8},[x,7,318],across);
  return round(lift(-90-dir));
};
const intakeLift=lobe("Intake cam",90,-26);
const exhaustLift=lobe("Exhaust cam",630,26);
for (const x of [-26,26]) add("Camshaft "+x,"Ground",{kind:"cylinder",radius:5,height:60},[x,30,318],across);
const valve=(name,x,lift,head)=>{
  const z=226-lift;
  add(name,"Valve",{kind:"lathe",profile:[[0,0],[0,head],[2,head],[6,3.5],[70,3.5],[70,0]],segments:40},[x,0,z]);
  add(name+" spring","Spring",{kind:"helix",radius:10,tube:1.4,height:round(30+lift),turns:6,segments:20},[x,0,266]);
  add(name+" tappet","Ground",{kind:"cylinder",radius:13,height:10,bevel:0.8},[x,0,round(z+75)]);
};
valve("Intake valve",-26,intakeLift,17);
valve("Exhaust valve",26,exhaustLift,15);
add("Spark plug","Ceramic",{kind:"lathe",profile:[[0,0],[0,4],[14,6],[30,6],[30,9],[40,9],[40,5],[62,5],[62,0]]},[0,0,228]);
const pins=[
  {on:"Piston",label:"Piston falls, drawing in air and fuel"},
  {on:"Connecting rod",label:"Connecting rod"},
  {on:"Front crank web",label:"Crankshaft"},
  {on:"Intake valve",label:intakeLift>0?"Intake valve open":"Intake valve closed"},
  {on:"Exhaust cam",label:"Cams turn at half crank speed"},
  {on:"Spark plug",label:"Spark plug"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:14},
  studio:{materials,ground:0.5,exposure:1.1,environment:{preset:"softbox",rotation:20,intensity:1.2},
    shadows:{softness:0.5,occlusion:0.8,radius:18}}});
```

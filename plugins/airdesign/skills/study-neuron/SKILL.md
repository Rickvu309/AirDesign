---
name: study-neuron
description: "Run this to follow a nerve impulse from the dendrites down a myelinated axon to a synapse."
---

# Neuron and synapse

The cell body is cut open to show the nucleus, and one synaptic knob is cut to show its vesicles. The impulse runs one way, from dendrites to axon terminals. Myelin segments leave gaps called nodes of Ranvier. The axon is shortened and the synapse enlarged.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A signal runs from dendrites down the axon to the synapse"});
const materials = [
  {name:"cell",color:"#9b7fd1",roughness:0.55},
  {name:"nucleus",color:"#4b3a8a",roughness:0.5},
  {name:"myelin",color:"#f1d58a",roughness:0.5},
  {name:"vesicle",color:"#e0861f",roughness:0.4},
  {name:"target",color:"#6fb3a8",roughness:0.55},
  {name:"signal",color:"#e0401a",roughness:0.4}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const sx = -70;
const branch = (a,e,len,r) => {
  const ca = Math.cos(a*Math.PI/180), sa = Math.sin(a*Math.PI/180), ce = Math.cos(e*Math.PI/180), se = Math.sin(e*Math.PI/180);
  const end = [sx+len*ca*ce,len*se*0.6,len*sa*ce];
  return {kind:"capsule",points:[[sx+9*ca,0,9*sa],end],radius:[r,1]};
};
const primitives = [];
for (const [a,e,len] of [[110,10,34],[150,-15,38],[190,20,36],[230,-10,34],[70,-20,30],[270,15,30],[135,35,28],[205,-35,28]]) {
  primitives.push(branch(a,e,len,3.2));
  const ca = Math.cos(a*Math.PI/180), sa = Math.sin(a*Math.PI/180);
  for (const s of [-1,1]) {
    const b = a+s*28, mid = len*0.7;
    const from = [sx+mid*ca,0,mid*sa];
    primitives.push({kind:"capsule",points:[from,[from[0]+14*Math.cos(b*Math.PI/180),s*4,from[2]+14*Math.sin(b*Math.PI/180)]],radius:[1.7,1]});
  }
};
add("Dendrites","cell",{kind:"sculpt",blend:2,resolution:96,primitives});
add("Cell body","cell",{kind:"sphere",radius:12,segments:56,sweep:180},[sx,0,0],{rotate:[0,0,180]});
add("Axon hillock","cell",{kind:"lathe",segments:32,profile:[[0,0],[0,7],[10,3],[20,2.2],[20,0]]},[sx+8,0,0],{rotate:[0,90,0]});
add("Nucleus","nucleus",{kind:"sphere",radius:5,segments:40,sweep:180},[sx-1,0.2,1],{rotate:[0,0,180]});
add("Axon","cell",{kind:"cylinder",radius:2.2,height:118,segments:24},[sx+20+59,0,0],{rotate:[0,90,0]});
for (let i=0;i<6;i++) {
  const x = sx+26+i*19;
  add("Myelin "+i,"myelin",{kind:"cylinder",radius:5.4,bore:2.3,height:16,bevel:1.4,segments:48,sweep:i===0?180:360},
    [x+8,0,0],{rotate:[i===0?180:0,90,0]});
};
const tx = sx+138;
const knobs = [[18,10],[22,0],[18,-10]];
knobs.forEach(([dx,dz],i) => {
  add("Terminal branch "+i,"cell",{kind:"tube",points:[[tx,0,0],[tx+dx*0.5,0,dz*0.6],[tx+dx,0,dz]],radius:1.4,segments:12});
  add("Synaptic knob "+i,"cell",{kind:"sphere",radius:4.4,segments:32,sweep:i===1?180:360},[tx+dx+3,0,dz],i===1?{rotate:[0,0,180]}:{});
});
for (const [dx,dz] of [[0,1.8],[1.6,-1.6],[-1.4,-1.2],[2.4,1.2],[0.2,-3]])
  add("Vesicle "+dx,"vesicle",{kind:"sphere",radius:0.9,segments:14},[tx+25+dx,0.4,dz]);
add("Next neuron","target",{kind:"sculpt",blend:2,primitives:[
  {kind:"capsule",points:[[tx+37,0,-14],[tx+35,0,0],[tx+37,0,14]],radius:3.2},
  {kind:"capsule",points:[[tx+37,0,0],[tx+50,0,2]],radius:[3,1.2]}]});
add("Impulse","signal",{kind:"arrow",radius:1.1,points:[[sx+22,8,10],[sx+70,8,11],[sx+128,8,10]]});
add("Neurotransmitter","signal",{kind:"arrow",radius:0.6,head:2.4,points:[[tx+26,6,0],[tx+33,6,0]]});
const pins = [
  {on:"Dendrites",label:"Dendrites receive signals"},
  {on:"Nucleus",label:"Nucleus in the cell body"},
  {on:"Axon",label:"Axon"},
  {on:"Myelin 3",label:"Myelin sheath speeds the signal"},
  {on:"Impulse",label:"Impulse runs one way"},
  {on:"Synaptic knob 1",label:"Terminal releases neurotransmitter"},
  {on:"Next neuron",label:"Next cell across the synapse"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:80,elevation:18},studio:{materials,exposure:1.06,ground:0}});
```

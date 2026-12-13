---
name: study-brain
description: "Run this to locate the four cerebral lobes, cerebellum and brainstem from the side."
---

# Brain, lateral view

The forehead is on the left. Colour separates regions of one hemisphere. The folds are illustrative and each label gives one role among many.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Different brain regions work together"});
const materials = [
  {name:"frontal",color:"#d67960",roughness:0.9,emission:0.08},
  {name:"parietal",color:"#e7ae58",roughness:0.9,emission:0.08},
  {name:"occipital",color:"#7297c8",roughness:0.9,emission:0.08},
  {name:"temporal",color:"#46a397",roughness:0.9,emission:0.08},
  {name:"hindbrain",color:"#ab6863",roughness:0.9,emission:0.08},
  {name:"stem",color:"#eab789",roughness:0.9,emission:0.08}
];
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const oval = (at,radii,angle=0) => ({kind:"ellipsoid",at,radii,rotate:[0,angle,0]});
const fold = (radius,...points) => ({kind:"capsule",points,radius});
const lobe = (name,material,primitives) =>
  add(name,material,{kind:"sculpt",resolution:32,blend:3.8,primitives});
lobe("Brainstem","stem",[
  fold([12,10,7,6],[1,0,1],[2,0,-20],[10,0,-39],[11,0,-53]),
  oval([-1,1,-22],[13,15,11],-20)
]);
lobe("Cerebellum","hindbrain",[
  oval([33,1,-25],[26,24,17],-12),
  ...Array.from({length:8},(_,i)=>{
    const s = Math.sqrt(1-((i-3.5)/4.6)**2);
    return {...oval([33,4,-38+3.65*i],[26*s,24*s,3.4],-10),blend:1.5};
  })
]);
lobe("Frontal lobe","frontal",[
  oval([-36,0,22],[41,27,31],-29),oval([-17,0,32],[25,25,28],-16),
  fold(8,[-69,6,5],[-67,16,17],[-60,20,19],[-60,18,28],[-52,15,38],[-34,8,51],[-14,6,55]),
  fold(7,[-61,20,6],[-55,26,13],[-47,28,13],[-45,29,22],[-51,24,29],[-40,24,39],[-25,21,46]),
  fold(7,[-55,19,-3],[-46,27,2],[-34,32,4],[-34,34,14],[-26,35,17]),
  fold(7,[-11,32,9],[-18,35,14],[-16,34,23],[-24,34,29],[-34,32,25],[-36,31,18]),
  fold(7,[-36,30,31],[-26,30,36],[-16,29,34],[-12,28,43],[-15,22,50]),
  fold(7,[-3,8,54],[-1,19,48],[-4,29,38],[-2,34,31],[-6,36,20],[-4,35,10])
]);
lobe("Parietal lobe","parietal",[
  oval([26,0,28],[32,26,28],22),oval([12,0,39],[19,25,21]),
  fold(7,[9,10,54],[12,22,46],[8,30,37],[10,35,30],[6,36,22],[10,36,12]),
  fold(7,[21,14,48],[26,23,42],[22,30,34],[23,35,23],[18,35,18]),
  fold(7,[36,14,43],[36,23,36],[46,23,27],[37,29,21],[33,32,28]),
  fold(7,[19,37,10],[28,34,13],[35,32,9],[45,27,14],[51,21,19])
]);
lobe("Occipital lobe","occipital",[
  oval([56,0,7],[23,21,24],-35),
  fold(6,[49,12,33],[59,15,25],[56,21,18],[65,20,12],[74,8,8]),
  fold(6,[44,23,3],[53,26,8],[59,26,3],[68,20,-2],[72,10,-5]),
  fold(5,[45,18,-8],[53,22,-5],[60,19,-10],[66,10,-10])
]);
lobe("Temporal lobe","temporal",[
  oval([-1,9,-8],[45,24,19],-7),
  fold(7,[-39,20,-10],[-32,30,-5],[-22,36,-3],[-13,36,-5],[-2,39,1],[12,38,0],[24,33,4],[36,28,2]),
  fold(7,[-37,15,-18],[-27,30,-16],[-14,35,-15],[-2,37,-11],[13,36,-12],[24,30,-7],[35,21,-7]),
  fold(6,[-20,24,-21],[-12,29,-23],[1,30,-20],[14,27,-21],[25,21,-16])
]);
const pins = [
  {on:"Frontal lobe",label:"Frontal lobe helps plan actions"},
  {on:"Parietal lobe",label:"Parietal lobe processes touch"},
  {on:"Temporal lobe",label:"Temporal lobe processes sound"},
  {on:"Occipital lobe",label:"Occipital lobe processes vision"},
  {on:"Cerebellum",label:"Cerebellum coordinates movement"},
  {on:"Brainstem",label:"Brainstem regulates breathing"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:86,elevation:10},studio:{materials,shadows:{occlusion:0,softness:0.55},exposure:1.11,light:[-0.65,-0.8,0.6],ground:0}});
```

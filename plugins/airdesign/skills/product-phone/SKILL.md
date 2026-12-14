---
name: product-phone
description: "Run this to draw two phones, one showing a three-lens camera and one its lock screen."
---

# Phone

`colour` tints the frosted glass back. `finish` is the frame and the lens rings: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#6f8796";
const finish = "aluminum";
const angle = 30;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Frosted glass, a satin frame and a three-lens camera"});
const r = (v) => Math.round(v * 1000) / 1000 || 0;
const rrect = (w,h,c,n = 6) => {
  const out = [];
  for (const [sx,sy,a0] of [[1,1,0],[-1,1,90],[-1,-1,180],[1,-1,270]])
    for (let i = 0; i < n; i++) { const a = (a0 + 90 * i / n) * Math.PI / 180; out.push([r(sx * (w / 2 - c) + c * Math.cos(a)),r(sy * (h / 2 - c) + c * Math.sin(a))]); }
  return out;
};
const materials = [
  {name:"Frame",finish,roughness:0.22,grain:{kind:"brushed",pitch:0.2,strength:0.35}},
  {name:"Back",color:colour,roughness:0.5,pattern:{kind:"frosted",pitch:0.6,strength:0.15}},
  {name:"Plateau",color:colour,roughness:0.08,coat:0.9},
  {name:"Screen",color:"#142338",roughness:0.05,coat:1,emission:0.4},
  {name:"Tile",color:"#3c4f6a",roughness:0.2,coat:0.6,emission:0.5},
  {name:"Icon",color:"#d9dfe8",roughness:0.2,coat:0.6,emission:0.6},
  {name:"Ink",color:"#050608",roughness:0.3},
  {name:"Ring",finish,roughness:0.12},
  {name:"Optic",finish:"enamel",color:"#0d2333",roughness:0.04,metalness:0.3,coat:1},
  {name:"Lens",finish:"glass",color:"#cfe3ea"},
  {name:"Flash",color:"#f3eee0",roughness:0.3,coat:0.6}
];
const parts = [];
const phone = (id,yaw,[bx,by],back) => {
  const c = Math.cos(yaw * Math.PI / 180),s = Math.sin(yaw * Math.PI / 180);
  const add = (name,material,shape,[x,y,z],more = {}) => parts.push({name:id + name,material,shape,
    rotate:[90,0,yaw],at:[r(bx + x * c + z * s),r(by + x * s - z * c),r(y + 75)],...more});
  add(" frame","Frame",{kind:"extrude",outline:rrect(71.5,147.6,11),height:6,bevel:1.5},[0,0,0]);
  add(" back","Back",{kind:"extrude",outline:rrect(70.2,146.2,10.4),height:1.2,bevel:0.5},[0,0,-3.4]);
  add(" glass","Screen",{kind:"extrude",outline:rrect(70.2,146.2,10.4),height:1.2,bevel:0.5},[0,0,3.4],back ? {} : {print:[
    {text:"10:08",size:12,at:[0,38,0.61],facing:"+z",color:"#f2f4f8",bold:true},
    {text:"Tuesday 9 June",size:2.6,at:[0,52,0.61],facing:"+z",color:"#c9d2e0"}]});
  add(" camera","Ink",{kind:"cylinder",radius:3.2,height:0.2,segments:32},[0,64,4.06]);
  for (const [n,y,l] of [["Action",47,6],["Volume up",35,12],["Volume down",20,12]])
    add(" " + n,"Frame",{kind:"box",size:[2.4,l,3],bevel:0.9},[36,y,0]);
  add(" side","Frame",{kind:"box",size:[2.4,22,3],bevel:0.9},[-36,30,0]);
  if (!back) {
    add(" dock","Tile",{kind:"extrude",outline:rrect(62,17,7),height:0.2},[0,-59,4.06]);
    for (const x of [-22.5,-7.5,7.5,22.5]) add(" app " + x,"Icon",{kind:"extrude",outline:rrect(11,11,3.2),height:0.3},[x,-59,4.1]);
    for (const x of [-15.5,15.5]) add(" widget " + x,"Tile",{kind:"extrude",outline:rrect(28,28,6),height:0.2},[x,-18,4.06]);
    return;
  }
  const pz = -4.4;
  add(" plateau","Plateau",{kind:"extrude",outline:rrect(19,56,9.5),height:1.6,bevel:0.6},[-20,47,pz - 0.6]);
  for (const [n,x,y] of [["Wide",-20,64],["Ultra wide",-20,48.4],["Tele",-20,32.8]]) {
    add(" " + n + " ring","Ring",{kind:"lathe",segments:64,profile:[[0,6.8],[0,7.3],[1.8,7.2],[2.4,6.6],[2.4,5.6],[0,5.6]]},[x,y,pz - 1.4],{rotate:[-90,0,yaw]});
    add(" " + n + " optic","Optic",{kind:"cylinder",radius:5.6,height:1.6,segments:48},[x,y,pz - 2.2]);
    add(" " + n + " lens","Lens",{kind:"lathe",segments:48,profile:[[0,0],[0,4.6],[0.5,4.2],[0.9,2.6],[1,0]]},[x,y,pz - 3.4],{rotate:[-90,0,yaw]});
  }
  add(" flash","Flash",{kind:"cylinder",radius:2.2,height:0.8,segments:32},[-4,64,pz - 1.8]);
  add(" sensor","Ink",{kind:"cylinder",radius:1.8,height:0.8,segments:32},[-4,57,pz - 1.8]);
};
phone("Back phone",angle + 180,[-34,30],true);
phone("Front phone",angle - 24,[40,-30],false);
const pins = [
  {on:"Back phone plateau",label:"Camera plateau"},
  {on:"Back phone Tele ring",label:"Telephoto lens"},
  {on:"Front phone camera",label:"Front camera"},
  {on:"Front phone frame",label:"Satin aluminum frame"},
  {on:"Front phone glass",label:"Edge-to-edge display"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle - 60,elevation:16},
  studio:{materials,ground:0.6,exposure:1.1,light:[-0.5,-1,0.5],
    environment:{preset:"softbox",rotation:-30,intensity:1.3},shadows:{softness:0.5,occlusion:0.7,radius:40}}});
```

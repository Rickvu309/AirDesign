---
name: product-computer-keyboard
description: "Run this to draw a compact mechanical keyboard with one keycap lifted off its switch."
---

# Mechanical keyboard

`colour` tints the case. `finish` is the case metal and the knob: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#8494a6";
const finish = "aluminum";
const angle = -108;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Swap any switch in seconds, no soldering needed"});
const u = 1.9;
const r = (v) => Math.round(v * 100) / 100 || 0;
const materials = [
  {name:"Case",finish,color:colour,roughness:0.32,pattern:{kind:"sandblasted",pitch:0.05,strength:0.3}},
  {name:"Plate",finish:"steel",color:"#2a2d32",roughness:0.4},
  {name:"Cream",color:"#ece5d6",roughness:0.6,pattern:{kind:"sandblasted",pitch:0.04,strength:0.2}},
  {name:"Grey",color:"#8d949d",roughness:0.6,pattern:{kind:"sandblasted",pitch:0.04,strength:0.2}},
  {name:"Accent",color:"#e0663a",roughness:0.55},
  {name:"Switch",color:"#2b2e33",roughness:0.35,coat:0.6},
  {name:"Stem",color:"#d9473a",roughness:0.4},
  {name:"Knurl",finish,color:"#3b3f46",roughness:0.45,pattern:{kind:"knurl",pitch:0.25,bump:0.7}},
  {name:"Rubber",finish:"rubber",color:"#17181b"}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
const cap = (w) => ({kind:"loft",power:4,segments:32,sections:[[0,r(w * u / 2 - 0.1),0.85],[0.35,r(w * u / 2 - 0.14),0.8],[1,r(w * u / 2 - 0.32),0.6]]});
const top = 1.6;
const layout = [
  [[1,1,"Accent","Escape"],[11,1,"Cream","Number keys"],[1,2,"Grey","Backspace"],[1,1,"Knob","Knob"]],
  [[1,1.5,"Grey","Tab"],[12,1,"Cream","Top letters"],[1,1.5,"Grey","Backslash"]],
  [[1,1.75,"Grey","Caps"],[2,1,"Cream","Home left"],[1,1,"Open","Open"],[8,1,"Cream","Home keys"],[1,2.25,"Accent","Enter"]],
  [[1,2.25,"Grey","Left shift"],[10,1,"Cream","Bottom letters"],[1,2.75,"Grey","Right shift"]],
  [[3,1.25,"Grey","Left mods"],[1,6.25,"Cream","Space bar"],[4,1.25,"Grey","Right mods"]]
];
layout.forEach((keys,i) => {
  let x = -7.5 * u;
  const y = r((2 - i) * u);
  for (const [count,w,material,name] of keys) {
    const centre = r(x + w * u / 2);
    if (material === "Knob") add("Knob","Knurl",{kind:"cylinder",radius:0.75,height:1.6,bevel:0.2,segments:48},[centre,y,top + 0.8]);
    else if (material === "Open") {
      add("Switch","Switch",{kind:"box",size:[1.6,1.6,1.3],bevel:0.25},[centre,y,top + 0.65]);
      add("Stem","Stem",{kind:"box",size:[0.7,0.24,0.8]},[centre,y,top + 1.7]);
      add("Stem cross","Stem",{kind:"box",size:[0.24,0.7,0.8]},[centre,y,top + 1.7]);
    } else add(name,material,cap(w),[centre,y,top + 0.7],count > 1 ? {repeat:{count,step:[r(w * u),0,0]}} : {});
    x += count * w * u;
  };
});
add("Case","Case",{kind:"box",size:[r(15 * u + 1.4),r(5 * u + 1.4),2.4],bevel:0.6},[0,0,0.9]);
add("Plate","Plate",{kind:"box",size:[r(15 * u),r(5 * u),0.3]},[0,0,2.15]);
add("Pads","Rubber",{kind:"box",size:[r(15 * u),1.2,0.3],bevel:0.1},[0,-3.6,-0.45],{repeat:{count:2,step:[0,7.2,0]}});
add("Loose cap","Cream",cap(1),[r(-0.5 * u),-8.4,-0.6]);
const pins = [
  {on:"Switch",label:"Pull a switch, press in a new one"},
  {on:"Loose cap",label:"Thick PBT keycaps"},
  {on:"Knob",label:"Machined volume knob"},
  {on:"Case",label:"Machined aluminum case"},
  {on:"Enter",label:"Sculpted, sound-dampened keys"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:44},
  studio:{materials,ground:0.6,exposure:1,light:[-0.5,-1,0.6],
    environment:{preset:"softbox",rotation:-30,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:8}}});
```

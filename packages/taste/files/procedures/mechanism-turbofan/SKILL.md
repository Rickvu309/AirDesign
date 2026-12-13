---
name: mechanism-turbofan
description: "Run this to draw a turbofan cut away: fan, compressor, combustor, turbines and bypass duct."
---

# Turbofan

Stages follow a CFM56-7B: fan, 3-stage booster, 9-stage compressor, annular combustor, 1 high and 4 low-pressure turbine stages. `fanBlades`, `booster`, `compressor` and `turbine` set the counts. `sweep:270` and `arc:270` cut a quarter; `roll` turns it to face the camera.

```
const fanBlades = 24;
const booster = 3;
const compressor = 9;
const turbine = 4;
const angle = 15;
const roll = 300;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A turbofan's fan pushes most of its air around the core, not through it"});
const materials = [
  {name:"Cowl",color:"#e6e9ed",roughness:0.35,coat:0.5},
  {name:"Case",finish:"aluminum",color:"#aab1b9",roughness:0.4},
  {name:"Core cowl",color:"#c9ced4",roughness:0.4,coat:0.3},
  {name:"Titanium",finish:"steel",color:"#b4bac1",roughness:0.22},
  {name:"Spinner",color:"#202429",roughness:0.3,coat:0.6},
  {name:"Steel",finish:"steel",color:"#b3b9c0",roughness:0.28},
  {name:"Hot",finish:"steel",color:"#a3876a",roughness:0.32},
  {name:"Liner",finish:"copper",color:"#d9773a",roughness:0.3},
  {name:"Shaft",finish:"chrome",roughness:0.12},
  {name:"Cold air",color:"#2f6fd6",roughness:0.5},
  {name:"Hot gas",color:"#d9482b",roughness:0.5}
];
const parts = [];
const add = (name,material,shape,x = 0,options = {}) => { parts.push({name,material,shape,at:[0,-x,0],rotate:[90,roll,0],...options}); };
const lathe = (name,material,profile,options = {}) => add(name,material,{kind:"lathe",profile,segments:96,...options});
const row = (name,material,x,hub,tip,chord,count,pitch,twist,camber,more = {}) =>
  add(name,material,{kind:"blades",count,hub,tip,chord,pitch,twist,camber,thickness:0.09,arc:270,segments:8,...more},x);
lathe("Nacelle","Cowl",[[-22,86],[-26,81],[-20,77],[20,79],[70,80],[140,75],[142,78],[70,89],[0,89],[-18,88]],{sweep:270});
lathe("Spinner","Spinner",[[-34,0],[-28,9],[-16,17],[-2,21],[6,22],[6,0]]);
row("Fan","Titanium",14,21,77,30,fanBlades,28,38,0.05,{thickness:0.06,taper:1.2,sweep:14,arc:360,segments:16});
lathe("Fan disc","Steel",[[4,0],[4,23],[24,25],[30,26],[30,0]]);
row("Outlet guide vanes","Case",66,44,80,12,40,-12,0,0.08,{segments:12});
lathe("Splitter and core cowl","Core cowl",[[34,38],[36,41],[60,44],[120,44],[190,37],[214,31],[214,29],[190,33],[120,36],[64,36],[40,37]],{sweep:270});
lathe("Booster drum","Steel",[[30,0],[30,24],[66,26],[66,0]],{sweep:270});
for (let i = 0; i < booster; i += 1) {
  const x = 38 + i * 9;
  row("Booster " + (i + 1),"Titanium",x,25,36 - i,4.5,24,38,10,0.07);
  row("Booster vane " + (i + 1),"Case",x + 4.5,25,36 - i,4,28,-30,0,0.07);
};
lathe("Compressor drum","Steel",[[72,0],[72,20],[96,23],[130,25],[130,0]],{sweep:270});
for (let i = 0; i < compressor; i += 1) {
  const x = 74 + i * 6.2;
  const hub = 20 + i * 0.6;
  const tip = 31 - i * 0.55;
  row("HP compressor " + (i + 1),"Titanium",x,hub,tip,3.6 - i * 0.12,24 + i,42,8,0.07);
  row("HP vane " + (i + 1),"Case",x + 3.1,hub,tip,3.2 - i * 0.1,28 + i,-34,0,0.07);
};
lathe("Compressor case","Case",[[70,36],[72,33],[130,27],[134,28],[132,31],[72,38]],{sweep:270});
lathe("Combustor","Liner",[[133,27],[136,21],[154,20],[161,23],[161,33],[154,36],[136,35],[133,31]],{sweep:270});
lathe("Combustor case","Case",[[132,31],[138,37],[158,37],[164,33],[164,30],[158,35],[138,35],[134,29]],{sweep:270});
row("HP turbine vanes","Hot",165,23,32,5,24,-50,0,0.12,{thickness:0.14});
row("HP turbine","Hot",171,23,32,5,40,50,6,0.12,{thickness:0.13});
lathe("HP turbine disc","Steel",[[167,0],[167,22],[175,22],[175,0]],{sweep:270});
for (let i = 0; i < turbine; i += 1) {
  const x = 182 + i * 9;
  const tip = 34 + i * 2.6;
  row("LP turbine vane " + (i + 1),"Hot",x,24,tip,5,26,-40,0,0.1,{thickness:0.12});
  row("LP turbine " + (i + 1),"Hot",x + 4.5,24,tip,5,30,44,8,0.1,{thickness:0.11});
};
lathe("Turbine case","Case",[[162,34],[214,44],[214,46],[162,36]],{sweep:270});
lathe("LP turbine drum","Steel",[[178,0],[178,23],[222,23],[222,0]],{sweep:270});
lathe("Exhaust plug","Hot",[[222,0],[222,24],[236,20],[254,9],[262,0]]);
add("LP shaft","Shaft",{kind:"cylinder",radius:5,height:230,segments:24},112);
const arrow = (name,material,from,to,r,turn = -60) => {
  const [cx,cy] = [r * Math.cos(turn * Math.PI / 180),r * Math.sin(turn * Math.PI / 180)].map((v) => Math.round(v * 100) / 100);
  add(name,material,{kind:"loft",sections:[[from,2,2,cx,cy],[to,2,2,cx,cy],[to + 0.1,5.5,5.5,cx,cy],[to + 13,0.1,0.1,cx,cy]],segments:16});
};
arrow("Bypass air","Cold air",68,116,61,-85);
arrow("Core air","Cold air",26,52,31);
arrow("Core exhaust","Hot gas",258,286,0);
const pins = [
  {on:"Fan",label:"Fan: " + fanBlades + " swept blades"},
  {on:"Bypass air",label:"Bypass duct: most of the air"},
  {on:"Booster 2",label:"Booster: " + booster + " stages"},
  {on:"HP compressor 5",label:"Compressor: " + compressor + " stages"},
  {on:"Combustor",label:"Annular combustor"},
  {on:"HP turbine",label:"Turbine drives the compressor"},
  {on:"LP turbine 2",label:"Turbine drives the fan: " + turbine + " stages"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:22},
  studio:{materials,ground:0.5,exposure:1.08,environment:{preset:"softbox",rotation:40,intensity:1.2},
    shadows:{softness:0.5,occlusion:0.8,radius:18}}});
```

---
name: mechanism-turbofan
description: "Run this to draw a turbofan cut away: fan, compressor, combustor, turbines and bypass duct."
---

# Turbofan

Stages follow a CFM56-7B. `fanBlades`, `booster`, `compressor` and `turbine` set the counts. `section` cuts the near half off, so each row shows as a column of blades. `shell` draws a thin casing.

```
const fanBlades=24;
const booster=3;
const compressor=9;
const turbine=4;
const angle=-90;
const slide=insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A turbofan gets most of its thrust from air that bypasses the core"});
const m=(name,color,roughness,more={})=>({name,color,roughness,...more});
const steel={finish:"steel"};
const materials=[m("Cowl","#e9ecef",0.35,{coat:0.4}),m("Case","#b9c0c7",0.4,{finish:"aluminum"}),
m("Fan","#a7b8c8",0.4,steel),m("HPC","#8c86b8",0.3,steel),m("Liner","#c8b8a4",0.4,steel),
m("Flame","#ff6a00",0.6,{emission:1.2}),m("Hot","#a0583a",0.35,steel),m("Spool","#8a939c",0.3,steel),m("LP","#4f9a6a",0.25,steel),
m("HP","#7a6fc0",0.25,steel),m("Spinner","#3a4048",0.3,{coat:0.6}),m("Cold air","#2f6fd6",0.5),m("Hot gas","#e0452b",0.5)];
const parts=[];
const add=(name,material,shape,x=0)=>{parts.push({name,material,shape,at:[x,0,0],rotate:[0,90,0]});};
const lathe=(name,material,profile,more={})=>add(name,material,{kind:"lathe",profile,segments:96,...more});
const row=(name,material,x,hub,tip,chord,count,pitch,more={})=>
add(name,material,{kind:"blades",count,hub,tip,chord,pitch,twist:pitch<0?0:12,camber:0.08,thickness:0.1,segments:8,...more},x);
lathe("Nacelle","Cowl",[[-31,84],[-27,80],[-12,78.5],[40,80],[100,77.5],[186,66],[187,66.5],[100,84],[40,88.6],[-15,88],[-27,86.6]]);
const shell=(name,material,line,t=2)=>lathe(name,material,[...line,...line.toReversed().map(([x,r])=>[x,r-t])]);
lathe("Spinner","Spinner",[[-28,0],[-22,9],[-12,17],[0,21],[8,22],[8,0]]);
row("Fan","Fan",16,22,77,26,fanBlades,40,{twist:22,thickness:0.07,taper:1.1,sweep:10,segments:16});
row("Fan vanes","Case",64,49,79,12,40,-12);
shell("Core cowl","Cowl",[[36,40.5],[70,49],[190,49],[215,48]],3);
shell("Nozzle","Cowl",[[215,48],[250,42]]);
shell("Booster drum","Spool",[[34,24],[68,26]],3);
for (let i=0;i<booster;i+=1) {
const x=40+i*27/booster,tip=38-i*3/booster;
row("Booster "+(i+1),"Fan",x,25,tip,13/booster,28,40);
row("Booster vane "+(i+1),"Case",x+13.5/booster,25,tip,12/booster,32,-30);
};
const step=63/compressor;
shell("HP drum","Spool",[[76,18],[144,24]],3);
for (let i=0;i<compressor;i+=1) {
const x=78+i*step,hub=18+i*6/compressor,tip=37-i*7/compressor;
row("HP compressor "+(i+1),"HPC",x,hub,tip,step*0.5,26+i,42);
row("HP vane "+(i+1),"Case",x+step*0.5,hub,tip,step*0.42,30+i,-34);
};
shell("HP case","Case",[[76,40],[146,33.5]]);
const ring={sweep:180,segments:48};
lathe("Combustor","Liner",[[147,30],[153,25],[177,26.5],[177,33.5],[153,38],[147,33.5],[148.5,33],[153.3,36.8],[176,32.8],[176,27.2],[153.3,26.2],[148.5,30.5]],ring);
lathe("Flame","Flame",[[151,31],[156,29],[170,28.6],[176,29.5],[176,32.5],[170,34.6],[156,34.2]],ring);
shell("Combustor case","Case",[[146,34],[154,41],[174,41],[180,38]]);
row("HP vanes","Hot",182,25,36,5,28,-50);
row("HP turbine","Hot",188,25,36,5,44,50);
shell("HP shaft","HP",[[76,14],[190,14]],4);
shell("Turbine case","Case",[[180,38.5],[232,43]],1.5);
for (let i=0;i<turbine;i+=1) {
const x=198+i*32/turbine,tip=37+i*5/turbine;
row("LP vane "+(i+1),"Hot",x,26,tip,16/turbine,30,-40);
row("LP turbine "+(i+1),"Hot",x+16/turbine,26,tip,16/turbine,34,44);
};
shell("LP drum","Spool",[[196,25],[236,25]]);
lathe("Exhaust plug","Case",[[236,0],[236,26],[252,23],[270,12],[282,0]]);
add("LP shaft","LP",{kind:"cylinder",radius:5,height:232,segments:24},120);
const flow=(name,material,points,radius)=>{parts.push({name,material,shape:{kind:"arrow",points:points.map(([x,z])=>[x,0,z]),radius}});};
const pair=(name,material,points,radius=1.8)=>{flow(name,material,points,radius);flow(name+" below",material,points.map(([x,z])=>[x,-z]),radius);};
pair("Bypass air","Cold air",[[36,63],[100,61],[170,58],[215,56],[255,55]]);
pair("Inlet air","Cold air",[[-40,55],[-6,55]]);
flow("Core air","Cold air",[[34,31.5],[70,30.5],[110,28],[142,28]],1.4);
pair("Core exhaust","Hot gas",[[180,31],[215,33],[248,35],[275,33],[300,32]],2);
const pins=[
{on:"Fan",at:[-68.2,7.2,1.4],label:"Fan: "+fanBlades+" swept blades"},
{on:"HP compressor "+Math.ceil(compressor/2),at:[-29.7,0,-0.2],label:"Compressor: "+booster+" low and "+compressor+" high-pressure stages"},
{on:"Bypass air below",at:[59.9,-1.8,-62],label:"Bypass duct: most of the air"},
{on:"HP turbine",at:[-33.4,2.9,0.9],label:"High-pressure turbine and outer shaft turn the compressor"},
{on:"LP turbine "+turbine,at:[-36,1,0],label:"Low-pressure turbine ("+turbine+" stages) and inner shaft turn the fan"},
{on:"Combustor",at:[34.7,0.4,165.3],label:"Combustion chamber"},
{on:"Core exhaust below",at:[262.2,-1.7,-35.1],label:"Core nozzle: hot gas leaves fast"}
];
const whole=["Spinner","Exhaust plug","LP shaft","Flame","Combustor","Fan",...parts.filter((p)=>p.shape.points).map((p)=>p.name)];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:12},
studio:{materials,ground:0.3,exposure:1.15,environment:{preset:"softbox",rotation:40,intensity:1.2},
    shadows:{softness:0.5,occlusion:0.8,radius:18},section:{toward:[0,-1,0],whole}}});
```

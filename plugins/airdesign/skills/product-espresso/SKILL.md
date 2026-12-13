---
name: product-espresso
description: "Run this to draw an espresso machine with two gauges, a group head and a steam wand."
---

# Espresso machine

`colour` tints the enamel side panels. `finish` is the steel casing: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#a8322a";
const finish = "steel";
const angle = -58;
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A steel group head, two gauges and a steam wand"});
const materials = [
  {name:"Panel",finish:"enamel",color:colour,roughness:0.18,coat:0.9},
  {name:"Steel",finish,roughness:0.42,grain:{kind:"brushed",pitch:0.08,strength:0.45}},
  {name:"Chrome",finish:"chrome",roughness:0.05},
  {name:"Grille",finish,roughness:0.3,pattern:{kind:"grille",pitch:1.1}},
  {name:"Bakelite",finish:"plastic",color:"#17181a",roughness:0.3,coat:0.5},
  {name:"Walnut",pattern:{kind:"wood",pitch:0.9},roughness:0.4,coat:0.5},
  {name:"Face",color:"#f2efe6",roughness:0.4},
  {name:"Glass",finish:"glass",color:"#f2f7f8"},
  {name:"Cup",finish:"enamel",color:"#f5f2ec",roughness:0.2,coat:0.8},
  {name:"Coffee",color:"#4a2c18",roughness:0.3},
  {name:"Lamp",color:"#ff9b3d",emission:3}
];
const parts = [];
const add = (name,material,shape,at,more = {}) => parts.push({name,material,shape,at,...more});
const front = (name,material,shape,[x,z],y = -20,more = {}) => add(name,material,shape,[x,y,z],{rotate:[90,0,0],...more});
add("Body","Panel",{kind:"box",size:[32,40,34],bevel:2.4},[0,0,24]);
add("Front plate","Steel",{kind:"box",size:[32.6,1.4,34.6],bevel:0.6},[0,-20,24]);
add("Top plate","Steel",{kind:"box",size:[33,41,1.4],bevel:0.6},[0,0,41.6]);
add("Plinth","Steel",{kind:"box",size:[33,46,5],bevel:1.2},[0,-3,5]);
add("Feet","Bakelite",{kind:"box",size:[30,40,2.6],bevel:1},[0,-3,1.3]);
for (const [name,x,label] of [["Boiler gauge",-7.4,"BOILER"],["Pump gauge",7.4,"PUMP"]]) {
  front(name + " bezel","Chrome",{kind:"lathe",segments:64,profile:[[0,4.2],[0,5],[1.4,4.9],[1.9,4.4],[1.9,4.2]]},[x,34.5],-20.7);
  front(name,"Face",{kind:"cylinder",radius:4.2,height:0.6,segments:64},[x,34.5],-21.4,{print:[
    {text:label,size:0.55,at:[0,-1.7,0.31],facing:"+z",color:"#1b1c1e",bold:true},
    {text:"0   5   10   15",size:0.5,at:[0,1.9,0.31],facing:"+z",color:"#1b1c1e"}]});
  front(name + " needle","Lamp",{kind:"box",size:[0.25,3,0.1]},[x + 0.6,35.6],-21.8,{rotate:[90,0,x > 0 ? -28 : 34]});
  front(name + " crystal","Glass",{kind:"lathe",segments:48,profile:[[0,0],[0,4.3],[0.4,4.1],[0.8,2.6],[0.9,0]]},[x,34.5],-21.6,{rotate:[-90,0,0]});
};
add("Group housing","Chrome",{kind:"box",size:[13,7,6],bevel:1.8},[0,-23.4,28.6]);
add("Group head","Chrome",{kind:"lathe",segments:72,profile:[[0,0],[0,4.6],[1.4,4.9],[2.4,4.9],[3.4,4.2],[5.6,4.2],[6,3.4],[6,0]]},[0,-26.4,20]);
add("Portafilter","Chrome",{kind:"lathe",segments:64,profile:[[0,0],[0,2.4],[0.6,3.4],[3.2,3.7],[4,4.3],[4.4,4.3],[4.4,0]]},[0,-26.4,16.2]);
add("Spouts","Chrome",{kind:"cylinder",radius:0.55,height:2.6,segments:16},[-1.2,-26.4,15],{repeat:{count:2,step:[2.4,0,0]}});
add("Handle","Walnut",{kind:"tube",radius:1.3,points:[[0,-30.6,19],[0,-36,18.4],[0,-44,17.2]]},[0,0,0]);
add("Drip tray","Grille",{kind:"box",size:[27,13,1],bevel:0.3},[0,-27,8]);
add("Tray","Steel",{kind:"box",size:[29,14.4,3.4],bevel:0.9},[0,-26.8,6.2]);
add("Cup","Cup",{kind:"lathe",segments:64,wall:0.35,profile:[[0,0],[0,2.2],[0.4,2.6],[5.4,3.2],[5.6,3.3],[5.6,0]]},[0,-26.4,8.6]);
add("Crema","Coffee",{kind:"cylinder",radius:2.9,height:0.2,segments:48},[0,-26.4,12.8]);
add("Cup handle","Cup",{kind:"torus",radius:1.4,tube:0.38,segments:24},[3.6,-26.4,11.4],{rotate:[90,0,0]});
add("Steam wand","Chrome",{kind:"tube",radius:0.55,points:[[13.4,-20.6,30],[14.2,-24.4,30],[15.6,-27,26.4],[16.6,-28,13]]},[0,0,0]);
add("Steam tip","Chrome",{kind:"cylinder",radius:0.75,height:1.4,bevel:0.3,segments:20},[16.6,-28,12.4]);
for (const x of [-12.6,12.6]) {
  front("Knob " + x,"Bakelite",{kind:"cylinder",radius:2.6,height:3,bevel:0.6,segments:32},[x,36],-22.2);
  front("Knob cap " + x,"Chrome",{kind:"cylinder",radius:1.4,height:0.6,segments:24},[x,36],-23.9);
};
front("Pilot lamp","Lamp",{kind:"sphere",radius:0.9,segments:16},[12.6,14],-20.9);
add("Cup rail","Chrome",{kind:"tube",radius:0.45,smooth:false,points:[[-15,-19,42.3],[-15,-19,45.6],[15,-19,45.6],[15,19,45.6],[-15,19,45.6],[-15,-19.4,45.6]]},[0,0,0]);
add("Warming cups","Cup",{kind:"lathe",segments:48,profile:[[0,0],[0,2.4],[6.2,3.4],[6.2,0]]},[-7,4,42.3],{repeat:{count:2,step:[14,0,0]}});
const pins = [
  {on:"Group head",label:"Chrome group head"},
  {on:"Boiler gauge",label:"Boiler gauge"},
  {on:"Handle",label:"Walnut portafilter"},
  {on:"Steam wand",label:"Steam wand"},
  {on:"Drip tray",label:"Drip tray"},
  {on:"Body",label:"Enamel body"}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera:{azimuth:angle,elevation:22},
  studio:{materials,ground:0.6,exposure:1.08,light:[-0.5,-1,0.55],
    environment:{preset:"softbox",rotation:-60,intensity:1.3},shadows:{softness:0.45,occlusion:0.8,radius:12}}});
```

---
name: mechanism-refrigerator
description: "Run this to draw a refrigerator's vapour-compression loop: compressor, condenser, expansion valve and evaporator."
---

# Refrigerator cycle

`cold` and `hot` are the evaporating and condensing temperatures in °C. The pipe colours follow the refrigerant: hot gas, warm liquid, a cold mixture after the valve, then cool vapour back to the compressor. Dark arrows follow the loop, red arrows show heat leaving the condenser, and blue arrows show heat entering the cabinet. `angle` is the azimuth.

```
const cold = -18;
const hot = 40;
const angle = 290;
const slide = insert({kind:"slide"});
const round = (n) => Math.abs(n) < 5e-4 ? 0 : Math.round(n * 1000) / 1000;
insert({kind:"text", parent:slide, textStyle:"title", text:"Refrigerant boils at " + cold + " °C inside and condenses at " + hot + " °C outside"});
const materials = [
  {name:"Hot gas", color:"#d9472b", roughness:0.3, coat:0.3},
  {name:"Liquid", color:"#e88a2e", roughness:0.3, coat:0.3},
  {name:"Cold mix", color:"#5fb3e6", roughness:0.3, coat:0.3},
  {name:"Cool vapour", color:"#3a72c4", roughness:0.3, coat:0.3},
  {name:"Shell", color:"#2d3238", roughness:0.35, coat:0.5},
  {name:"Fin", finish:"aluminum", color:"#c9cdd1", roughness:0.4},
  {name:"Brass", finish:"brass", roughness:0.25},
  {name:"Cabinet", color:"#eef0f2", roughness:0.5},
  {name:"Foam", color:"#e9d9a8", roughness:0.8},
  {name:"Heat out", color:"#e0452b", roughness:0.4},
  {name:"Heat in", color:"#2b8be0", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const coils = [];
const coil = (x0, x1, top, rows, gap) => {
  const points = [];
  for (let i = 0; i < rows; i += 1) {
    const z = top - i * gap, [a, b] = i % 2 ? [x1, x0] : [x0, x1];
    points.push([a, 0, z], [b, 0, z]);
    if (i < rows - 1) for (let k = 1; k < 6; k += 1) {
      const t = Math.PI * k / 6, side = (i % 2 ? -1 : 1) * Math.sign(x1 - x0);
      points.push([round(b + side * (gap / 2) * Math.sin(t)), 0, round(z - gap / 2 + (gap / 2) * Math.cos(t))]);
    }
  }
  coils.push(points);
};
const pipe = (name, material, points) => add(name, material, {kind:"tube", points, radius:3, smooth:false, segments:16});
add("Compressor", "Shell", {kind:"lathe", profile:[[0, 0], [0, 32], [44, 32], [58, 22], [64, 0]], segments:48}, [120, 0, -120]);
add("Compressor feet", "Shell", {kind:"box", size:[2 * 40, 50, 4], bevel:1}, [120, 0, -122]);
pipe("Discharge line", "Hot gas", [[120, 0, -56], [120, 0, 120], [110, 0, 120]]);
coil(110, -90, 120, 5, 12);
coil(-110, 10, -50, 5, 14);
add("Condenser", "Hot gas", {kind:"tube", points:coils[0], radius:3, smooth:false, segments:16});
add("Condenser fins", "Fin", {kind:"box", size:[0.8, 14, 60], bevel:0}, [-86, 0, 96], {repeat:{count:22, step:[9, 0, 0]}});
pipe("Liquid line", "Liquid", [[-90, 0, 72], [-150, 0, 72], [-150, 0, 11]]);
add("Filter drier", "Brass", {kind:"cylinder", radius:6, height:22, bevel:1, segments:24}, [-150, 0, 0]);
add("Expansion valve", "Brass", {kind:"box", size:[16, 16, 14], bevel:2}, [-150, 0, -22]);
pipe("Cold line", "Cold mix", [[-150, 0, -29], [-150, 0, -50], [-110, 0, -50]]);
add("Evaporator", "Cold mix", {kind:"tube", points:coils[1], radius:3, smooth:false, segments:16});
add("Evaporator fins", "Fin", {kind:"box", size:[0.8, 16, 64], bevel:0}, [-106, 0, -78], {repeat:{count:14, step:[9, 0, 0]}});
pipe("Suction line", "Cool vapour", [[10, 0, -106], [70, 0, -106], [70, 0, -96], [92, 0, -96]]);
add("Cabinet", "Cabinet", {kind:"boolean", op:"subtract", shapes:[
  {kind:"box", size:[170, 2 * 40, 110], bevel:3},
  {kind:"box", size:[150, 2 * 40, 90], at:[0, -12, 0]}
]}, [-50, 6, -78]);
add("Heat out", "Heat out", {kind:"arrow", points:[[0, 0, 140], [0, 0, 175]], radius:3, head:14}, [-60, 0, 0], {repeat:{count:3, step:[60, 0, 0]}});
add("Heat in", "Heat in", {kind:"arrow", points:[[0, -95, -60], [0, -30, -70]], radius:3, head:14}, [-95, 0, 0], {repeat:{count:3, step:[45, 0, 0]}});
materials.push({name:"Flow", color:"#263544", roughness:0.4});
add("Flow up", "Flow", {kind:"arrow", points:[[132, 0, -20], [132, 0, 40]], radius:1.8, head:10});
add("Flow down", "Flow", {kind:"arrow", points:[[-162, 0, 60], [-162, 0, 25]], radius:1.8, head:10});
add("Flow back", "Flow", {kind:"arrow", points:[[20, 0, -118], [60, 0, -118]], radius:1.8, head:10});
const pins = [
  {on:"Compressor", label:"Compressor raises pressure and heat"},
  {on:"Condenser", label:"Condenser gives heat to the room"},
  {on:"Expansion valve", label:"Expansion valve drops the pressure"},
  {on:"Evaporator", label:"Evaporator boils the refrigerant"},
  {on:"Heat in", label:"Heat leaves the food"},
  {on:"Suction line", label:"Cool vapour returns"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:18},
  studio:{materials, ground:0.55, exposure:1.1, environment:{preset:"softbox", rotation:20, intensity:1.2},
    shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

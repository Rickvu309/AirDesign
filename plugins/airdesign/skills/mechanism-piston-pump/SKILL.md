---
name: mechanism-piston-pump
description: "Run this to draw a crank-driven piston pump in section: crank, connecting rod, piston, cylinder and two check valves."
---

# Reciprocating piston pump

`crank` is the crank angle. The piston follows the slider crank of `r` and `rod`. From 0 to 180 is the suction stroke: the lower ball lifts and water comes up from the sump. From 180 to 360 the upper ball lifts and water leaves through the delivery pipe. The title, labels and blue arrow follow the stroke. `angle` is the azimuth.

```
const crank = 110;
const r = 30;
const rod = 120;
const angle = 116;
const slide = insert({kind:"slide"});
const round = (n) => Math.abs(n) < 5e-4 ? 0 : Math.round(n * 1000) / 1000;
const rad = (d) => d * Math.PI / 180;
const suction = ((crank % 360) + 360) % 360 < 180;
insert({kind:"text", parent:slide, textStyle:"title", text:suction ? "The suction stroke draws water in through the lower valve" : "The delivery stroke pushes water out through the upper valve"});
const pin = [round(-r * Math.cos(rad(crank))), round(r * Math.sin(rad(crank)))];
const wrist = round(pin[0] - Math.sqrt(rod * rod - pin[1] * pin[1]));
const stem = 2 * 40;
const piston = round(wrist - stem);
const materials = [
  {name:"Casting", color:"#5c7c99", roughness:0.55, coat:0.2, pattern:{kind:"sandblasted", strength:0.4}},
  {name:"Steel", finish:"steel", color:"#a3aab1", roughness:0.25},
  {name:"Bronze", finish:"brass", color:"#b9853f", roughness:0.3},
  {name:"Rubber", finish:"rubber", color:"#1d1f22"},
  {name:"Ball", finish:"rubber", color:"#c23b4a"},
  {name:"Chrome", finish:"chrome", roughness:0.1},
  {name:"Water", color:"#2f9fd8", roughness:0.3},
  {name:"Move", color:"#e0452b", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const along = {rotate:[0, 90, 0]};
const head = -r - rod - stem - 22;
add("Cylinder", "Casting", {kind:"lathe", profile:[[0, 30], [100, 30]], wall:6, segments:64}, [head, 0, 0], along);
add("Cylinder head", "Casting", {kind:"cylinder", radius:34, bore:9, height:10, bevel:1, segments:64}, [head - 5, 0, 0], along);
add("Gland", "Bronze", {kind:"cylinder", radius:34, bore:7, height:12, bevel:1, segments:64}, [head + 106, 0, 0], along);
add("Piston", "Bronze", {kind:"cylinder", radius:23.6, height:24, bevel:1, segments:64}, [piston, 0, 0], along);
add("Piston cup", "Rubber", {kind:"torus", radius:22.6, tube:1.2, segments:64}, [round(piston - 8), 0, 0], along);
add("Piston rod", "Chrome", {kind:"cylinder", radius:6, height:stem, segments:32}, [round(piston + 40), 0, 0], along);
add("Crosshead", "Steel", {kind:"box", size:[16, 18, 18], bevel:1.5}, [wrist, 0, 0]);
const len = Math.hypot(pin[0] - wrist, pin[1]);
const tilt = Math.atan2(pin[1], pin[0] - wrist) * 180 / Math.PI;
add("Connecting rod", "Steel", {kind:"box", size:[round(len), 8, 12], bevel:1.5}, [round((pin[0] + wrist) / 2), 0, round(pin[1] / 2)], {rotate:[0, round(-tilt), 0]});
add("Crank wheel", "Casting", {kind:"cylinder", radius:44, height:10, bevel:1.5, segments:64}, [0, 14, 0], {rotate:[90, 0, 0]});
add("Crank pin", "Chrome", {kind:"cylinder", radius:5, height:18, segments:24}, [pin[0], 4, pin[1]], {rotate:[90, 0, 0]});
add("Crankshaft", "Chrome", {kind:"cylinder", radius:8, height:30, segments:32}, [0, 30, 0], {rotate:[90, 0, 0]});
const chest = head - 50;
add("Valve chest", "Casting", {kind:"lathe", profile:[[-150, 16], [150, 16]], wall:4, segments:48}, [chest, 0, 0]);
add("Port", "Casting", {kind:"tube", points:[[chest + 12, 0, 0], [head - 6, 0, 0]], radius:9, wall:2, smooth:false, segments:32});
const valve = (name, z, open) => {
  add(name + " seat", "Bronze", {kind:"cylinder", radius:12.5, bore:5, height:6, bevel:0.6, segments:48}, [chest, 0, z]);
  add(name, "Ball", {kind:"sphere", radius:8.5, segments:28}, [chest, 0, round(z + (open ? 18 : 7))]);
};
valve("Suction valve", -60, suction);
valve("Delivery valve", 60, !suction);
const flow = suction ? [[chest, 0, -190], [chest, 0, -stem], [chest, 0, -34], [chest + 10, 0, -10], [head - 20, 0, 0]]
  : [[head - 20, 0, 0], [chest + 6, 0, 10], [chest, 0, 30], [chest, 0, 110], [chest, 0, 190]];
add(suction ? "Water drawn in" : "Water pushed out", "Water", {kind:"arrow", points:flow, radius:2.8, head:16});
add("Crank turns", "Move", {kind:"arrow", arc:[56, 150], radius:2, head:12}, [0, -8, 0], {rotate:[90, 0, 0]});
const whole = ["Piston", "Piston cup", "Piston rod", "Crosshead", "Connecting rod", "Crank wheel", "Crank pin", "Crankshaft", "Suction valve", "Delivery valve", suction ? "Water drawn in" : "Water pushed out", "Crank turns"];
const pins = [
  {on:"Piston", label:suction ? "Piston moves out" : "Piston moves in"},
  {on:"Connecting rod", label:"Connecting rod"},
  {on:"Crank wheel", label:"Crank turns the motion into strokes"},
  {on:"Suction valve", label:suction ? "Suction valve lifts open" : "Suction valve shut"},
  {on:"Delivery valve", label:suction ? "Delivery valve shut" : "Delivery valve lifts open"},
  {on:"Cylinder", label:"Cylinder"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:16},
  studio:{materials, ground:0.55, exposure:1.1, section:{toward:[0, 1, 0], whole},
    environment:{preset:"softbox", rotation:20, intensity:1.2}, shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

---
name: mechanism-gearbox
description: "Run this to draw a manual gearbox with the case cut open: input, countershaft, output gears, sleeves and forks."
---

# Manual gearbox

`gear` picks 1, 2 or 3. Its pair turns brass, its sleeve slides onto it, and the title computes the ratio from the tooth counts in `pairs` and `drive`. Every pair sums to 48 teeth, so all mesh at one centre distance. `angle` is the azimuth. The red arrow follows the power from the input through the chosen pair to the output.

```
const gear = 2;
const angle = 300;
const pairs = [[13, 35], [19, 29], [25, 23]];
const drive = [17, 31];
const slide = insert({kind:"slide"});
const ratio = (drive[1] / drive[0]) * (pairs[gear - 1][1] / pairs[gear - 1][0]);
insert({kind:"text", parent:slide, textStyle:"title", text:"In gear " + gear + " the sleeve picks one gear pair, for " + ratio.toFixed(2) + " to 1"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const module = 2.5;
const centre = module * 48 / 2;
const materials = [
  {name:"Gear", finish:"steel", roughness:0.22},
  {name:"Engaged", finish:"brass", color:"#d2a44a", roughness:0.24},
  {name:"Shaft", finish:"chrome", roughness:0.1},
  {name:"Sleeve", finish:"steel", color:"#3f5f80", roughness:0.3, coat:0.3},
  {name:"Fork", finish:"aluminum", color:"#9aa0a6", roughness:0.4},
  {name:"Case", finish:"aluminum", color:"#c9cdd1", roughness:0.5, pattern:{kind:"sandblasted", strength:0.5}}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const along = {rotate:[0, 90, 0]};
const helical = (teeth, helix, width = 14) => ({kind:"gear", module, teeth, width, bore:6, helix});
const top = centre;
add("Input shaft", "Shaft", {kind:"cylinder", radius:7, height:80, segments:32}, [-150, 0, top], along);
add("Output shaft", "Shaft", {kind:"cylinder", radius:8, height:200, segments:32}, [10, 0, top], along);
add("Countershaft", "Shaft", {kind:"cylinder", radius:8, height:230, segments:32}, [-20, 0, 0], along);
add("Input gear", "Engaged", helical(drive[0], 24), [-112, 0, top], along);
add("Countershaft drive gear", "Engaged", helical(drive[1], -24), [-112, 0, 0], along);
const xs = [70, 20, -40];
pairs.forEach(([counter, output], i) => {
  const on = i + 1 === gear;
  add("Gear " + (i + 1) + " on output", on ? "Engaged" : "Gear", helical(output, 24), [xs[i], 0, top], along);
  add("Gear " + (i + 1) + " on countershaft", on ? "Engaged" : "Gear", helical(counter, -24), [xs[i], 0, 0], along);
});
const hubs = [45, -78];
const slid = gear === 1 ? [12, 0] : gear === 2 ? [-12, 0] : [0, 12];
hubs.forEach((x, i) => {
  const s = x + slid[i];
  add("Synchro hub " + (i + 1), "Gear", {kind:"gear", module:1.5, teeth:30, width:10, bore:8}, [x, 0, top], along);
  add("Sleeve " + (i + 1), "Sleeve", {kind:"boolean", op:"subtract", shapes:[{kind:"cylinder", radius:27, bore:23, height:16, segments:56}, {kind:"cylinder", radius:28, bore:25, height:4, segments:56}]}, [s, 0, top], along);
  add("Fork " + (i + 1), "Fork", {kind:"cylinder", radius:31, bore:25.5, height:3.6, segments:48, sweep:180}, [s, 0, top], {rotate:[0, 90, 90]});
  add("Fork arm " + (i + 1), "Fork", {kind:"box", size:[8, 8, 30], bevel:1}, [s, 0, top + 44]);
});
add("Shift rail", "Shaft", {kind:"cylinder", radius:4, height:240, segments:20}, [-26, 0, top + 60], along);
add("Case", "Case", {kind:"boolean", op:"subtract", shapes:[
  {kind:"box", size:[262, 104, 176], bevel:5, at:[-26, 0, centre / 2]},
  {kind:"box", size:[254, 96, 168], at:[-26, 0, centre / 2]},
  {kind:"box", size:[300, 80, 260], at:[-26, -46, centre / 2 + 30]}
]});
materials.push({name:"Power", color:"#e0452b", roughness:0.35});
const y = -56;
add("Power path", "Power", {kind:"arrow", radius:3.2, head:20, points:[[-205, y, top], [-130, y, top], [-112, y, top / 2], [-95, y, 0], [xs[gear - 1] - 15, y, 0], [xs[gear - 1], y, top / 2], [xs[gear - 1] + 15, y, top], [130, y, top]]});
const pins = [
  {on:"Input gear", label:"Input from the clutch"},
  {on:"Countershaft drive gear", label:"Countershaft turns all the time"},
  {on:"Gear " + gear + " on output", label:"Gear " + gear + " carries the drive"},
  {on:"Sleeve " + (gear === 3 ? 2 : 1), label:"Sleeve locks the gear to the shaft"},
  {on:"Output shaft", label:"Output to the wheels"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:26},
  studio:{materials, ground:0.6, exposure:1.1, environment:{preset:"softbox", rotation:20, intensity:1.2},
    shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

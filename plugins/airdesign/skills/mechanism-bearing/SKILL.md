---
name: mechanism-bearing
description: "Run this to draw a deep-groove ball bearing cut away: races, balls, cage and seal."
---

# Ball bearing

`bore`, `outside` and `width` are the bearing's sizes in millimetres (25, 52 and 15 is a 6205), `balls` and `ball` the count and diameter. The balls ride on the pitch circle between the two groove profiles, the cage has one pocket per ball, and the races, balls and cage are cut in half so each ball shows between the two grooves. `angle` is the azimuth. The arc shows the inner race turning with the shaft.

```
const balls = 9;
const ball = 7.94;
const bore = 25;
const outside = 52;
const width = 15;
const angle = 284;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"Balls roll between two grooved races, so the shaft never slides"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const rad = (d) => d * Math.PI / 180;
const b = ball / 2;
const pitch = (bore + outside) / 4;
const materials = [
  {name:"Race", finish:"steel", roughness:0.14},
  {name:"Inner", finish:"steel", color:"#9ea5ad", roughness:0.22},
  {name:"Ball", finish:"chrome", roughness:0.14},
  {name:"Cage", finish:"brass", color:"#a8743a", roughness:0.35},
  {name:"Seal", finish:"rubber", color:"#1b1c1f", roughness:0.75},
  {name:"Face", finish:"steel", color:"#8f969d", roughness:0.32}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const groove = (from, to, side) => Array.from({length:13}, (_, i) => {
  const a = rad(from + (to - from) * i / 12);
  return [round(b * 1.04 * Math.sin(a)), round(pitch + side * b * 1.04 * Math.cos(a))];
});
const w = width / 2;
const outerR = outside / 2;
const innerR = bore / 2;
add("Outer race", "Race", {kind:"lathe", profile:[[-w, outerR], [w, outerR], [w, pitch + b * 0.55], ...groove(60, -60, 1), [-w, pitch + b * 0.55]], sweep:180, segments:96});
add("Inner race", "Inner", {kind:"lathe", profile:[[-w, innerR], [-w, pitch - b * 0.55], ...groove(-60, 60, -1), [w, pitch - b * 0.55], [w, innerR]], sweep:180, segments:96});
add("Balls", "Ball", {kind:"sphere", radius:b, segments:28}, [pitch, 0, 0], {repeat:{count:Math.ceil(balls / 2), turn:360 / balls}});
const pockets = Array.from({length:Math.ceil(balls / 2)}, (_, i) => ({kind:"sphere", radius:b * 1.08, segments:12, at:[round(pitch * Math.cos(rad(i * 360 / balls))), round(pitch * Math.sin(rad(i * 360 / balls))), 0]}));
add("Cage", "Cage", {kind:"boolean", op:"subtract", shapes:[{kind:"cylinder", radius:pitch + 1.2, bore:pitch - 1.2, height:b * 1.5, segments:48}, {kind:"box", size:[outside, outside / 2, width], at:[0, -outside / 4 - 0.01, 0]}, ...pockets]});
add("Seal", "Seal", {kind:"cylinder", radius:pitch + b * 0.9, bore:pitch - b * 0.9, height:0.8, segments:72, sweep:180}, [0, 0, round(w - 1)]);
materials.push({name:"Turn", color:"#e0452b", roughness:0.35});
add("Shaft turn", "Turn", {kind:"arrow", arc:[round(innerR + 2), 150], radius:1.1}, [0, 0, round(w + 3)], {rotate:[0, 0, 15]});
const pins = [
  {on:"Outer race", label:"Outer race, pressed into the housing"},
  {on:"Inner race", label:"Inner race turns with the shaft", at:[round(-innerR - 3), 0, round(w * 0.5)]},
  {on:"Balls", label:balls + " balls roll in the grooves"},
  {on:"Cage", label:"Cage keeps the balls apart"},
  {on:"Seal", label:"Seal keeps grease in"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:22},
  studio:{materials, ground:0.6, exposure:1.12, environment:{preset:"softbox", rotation:20, intensity:1.3},
    shadows:{softness:0.4, occlusion:0.85, radius:14}}});
```

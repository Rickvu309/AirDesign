---
name: mechanism-centrifugal-pump
description: "Run this to draw a centrifugal pump cut away: volute casing, backward-curved impeller, eye and discharge."
---

# Centrifugal pump

`vanes` sets the vane count and `sweepBack` how far each vane curves back against the turn. The volute radius grows around the impeller to the discharge, the direction the impeller turns. The suction cover is cut with `sweep` to show the vanes. `angle` is the azimuth. Blue arrows show water entering at the eye and spiralling out through the volute.

```
const vanes = 6;
const sweepBack = 70;
const angle = 228;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"The volute turns the speed the impeller gives water into pressure"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const rad = (d) => d * Math.PI / 180;
const polar = (r, a) => [round(r * Math.cos(rad(a))), round(r * Math.sin(rad(a)))];
const materials = [
  {name:"Casing", color:"#2f5d8a", roughness:0.55, coat:0.25, pattern:{kind:"sandblasted", strength:0.4}},
  {name:"Machined", finish:"steel", color:"#9aa1a8", roughness:0.3},
  {name:"Bronze", finish:"brass", color:"#b07a3c", roughness:0.32},
  {name:"Shaft", finish:"chrome", roughness:0.1},
  {name:"Seal", color:"#1d1f22", roughness:0.6},
  {name:"Bolt", finish:"steel", color:"#2a2d31", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const spiral = (wall, from, top, inner) => {
  const points = [];
  for (let a = from; a <= 360; a += 10) points.push(polar(58 + 24 * a / 360 + wall, a));
  points.push([82 + wall, top], [inner, top]);
  return points;
};
add("Volute casing", "Casing", {kind:"extrude", outline:spiral(7, 40, 120, 50), holes:[{outline:spiral(0, 0, 114, 68)}], height:30, bevel:0.5}, [0, 0, -12]);
add("Back plate", "Casing", {kind:"cylinder", radius:92, height:6, bevel:1, segments:72}, [0, 0, -15]);
add("Discharge nozzle", "Casing", {kind:"tube", points:[[75, 112, 3], [75, 132, 3]], radius:15, wall:3, smooth:false, segments:32});
add("Discharge flange", "Casing", {kind:"cylinder", radius:26, bore:14, height:6, bevel:0.8, segments:48}, [75, 132, 3], {rotate:[90, 0, 0]});
add("Flange bolts", "Bolt", {kind:"fastener", form:"hex nut", size:"M8"}, [95, 135, 3], {rotate:[-90, 0, 0]});
const line = [];
for (let r = 12; r <= 50; r += 4) line.push(polar(r, -sweepBack * (r - 12) / 38));
const side = (s) => line.map(([x, y], i) => {
  const [nx, ny] = line[Math.min(i + 1, line.length - 1)];
  const [px, py] = line[Math.max(i - 1, 0)];
  const dx = nx - px; const dy = ny - py; const len = Math.hypot(dx, dy);
  return [round(x - s * 1.6 * dy / len), round(y + s * 1.6 * dx / len)];
});
const vane = [...side(1), ...side(-1).reverse()];
add("Back shroud", "Bronze", {kind:"cylinder", radius:51, height:3, bevel:0.6, segments:72}, [0, 0, -8]);
add("Impeller vanes", "Bronze", {kind:"extrude", outline:vane, height:14, bevel:0.4}, [0, 0, -6.5], {repeat:{count:vanes, turn:360 / vanes}});
add("Impeller hub", "Bronze", {kind:"cylinder", radius:13, height:18, bevel:1, segments:40}, [0, 0, 0]);
add("Impeller nut", "Machined", {kind:"fastener", form:"hex nut", size:"M16"}, [0, 0, 9]);
add("Shaft", "Shaft", {kind:"cylinder", radius:8, height:110, segments:32}, [0, 0, -55]);
add("Shaft seal", "Seal", {kind:"cylinder", radius:16, bore:8, height:10, bevel:1, segments:40}, [0, 0, -24]);
add("Bearing housing", "Casing", {kind:"lathe", profile:[[-110, 26], [-34, 22], [-26, 30], [-20, 30]], wall:4, segments:48}, [0, 0, 0]);
add("Suction nozzle", "Casing", {kind:"lathe", profile:[[17, 94], [24, 94], [28, 40], [70, 34], [78, 46], [84, 46]], wall:5, sweep:150, segments:72}, [0, 0, -14], {rotate:[0, 0, 30]});
materials.push({name:"Water", color:"#4cc3ec", roughness:0.3});
add("Water in", "Water", {kind:"arrow", radius:3, head:16, points:[[-70, 70, 120], [-30, 30, 80], [0, 0, 26]]});
const swirl = [];
for (let a = 70; a <= 350; a += 20) swirl.push([...polar(66 + 18 * a / 360, a), -4]);
swirl.push([80, 30, -4], [77, 80, -2], [75, 168, 3]);
add("Water out", "Water", {kind:"arrow", radius:3, head:16, points:swirl});
const pins = [
  {on:"Impeller vanes", label:vanes + " backward-curved vanes"},
  {on:"Volute casing", label:"Volute widens toward the outlet"},
  {on:"Suction nozzle", label:"Water enters at the eye"},
  {on:"Water out", label:"Water leaves under pressure"},
  {on:"Impeller hub", label:"Impeller turns on the shaft"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:44},
  studio:{materials, ground:0.6, exposure:1.1, environment:{preset:"softbox", rotation:20, intensity:1.2},
    shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

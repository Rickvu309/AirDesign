---
name: mechanism-jack
description: "Run this to draw a scissor car jack: lead screw, four arms, meshing gear ends, saddle and base."
---

# Scissor jack

`turns` counts crank turns from nearly flat. Each turn closes the side pivots by `pitch`, and the arm angle follows from `arm`. The title gives the lift per turn, (a / b) × pitch, where a and b are the half widths of the rhombus. The gear ends turn with their arms and mesh half a tooth apart, so the saddle stays level. `angle` is the azimuth.

```
const turns = 30;
const pitch = 2;
const arm = 110;
const angle = 292;
const slide = insert({kind:"slide"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const deg = (r) => r * 180 / Math.PI;
const s = 12;
const a = 104 - turns * pitch / 2;
const b = round(Math.sqrt(arm * arm - a * a));
const perTurn = (a / b) * pitch;
insert({kind:"text", parent:slide, textStyle:"title", text:"At this height each turn of the screw lifts the saddle " + perTurn.toFixed(1) + " mm"});
const materials = [
  {name:"Arm", finish:"steel", color:"#2f4f6f", roughness:0.45, coat:0.25},
  {name:"Plate", finish:"steel", color:"#4a535c", roughness:0.5, pattern:{kind:"sandblasted", strength:0.4}},
  {name:"Screw", finish:"steel", color:"#c4c9ce", roughness:0.2},
  {name:"Pin", finish:"chrome", roughness:0.12},
  {name:"Gear", finish:"steel", color:"#8b939b", roughness:0.3},
  {name:"Rubber", finish:"rubber", color:"#1d1f22"},
  {name:"Move", color:"#e0452b", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const side = s + a;
const tilt = deg(Math.atan2(b, a));
const link = (name, sx, sz, y) => {
  const from = [sx * s, sz * b], to = [sx * side, 0];
  const mid = [round((from[0] + to[0]) / 2), round((from[1] + to[1]) / 2)];
  const phi = deg(Math.atan2(to[1] - from[1], to[0] - from[0]));
  const plate = (n, py) => add(n, "Arm", {kind:"box", size:[arm + 18, 3, 20], bevel:1}, [mid[0], py, mid[1]], {rotate:[0, round(-phi), 0]});
  plate(name, -y);
  plate(name + " rear", y);
};
link("Upper right arm", 1, 1, 9);
link("Upper left arm", -1, 1, 9);
link("Lower right arm", 1, -1, 13);
link("Lower left arm", -1, -1, 13);
const gear = (name, x, z, ry) => add(name, "Gear", {kind:"gear", module:2, teeth:12, width:6, bore:3.5}, [x, 0, z], {rotate:[90, round(ry), 0]});
gear("Top right gear", s, b, tilt + 15);
gear("Top left gear", -s, b, 180 - tilt);
gear("Bottom right gear", s, -b, -tilt + 15);
gear("Bottom left gear", -s, -b, 180 + tilt);
for (const [x, z] of [[s, b], [-s, b], [s, -b], [-s, -b], [side, 0], [-side, 0]]) {
  add("Pin " + x + " " + z, "Pin", {kind:"cylinder", radius:3.5, height:z === 0 ? 34 : 42, segments:20}, [round(x), 0, z], {rotate:[90, 0, 0]});
};
add("Saddle bracket", "Plate", {kind:"boolean", op:"subtract", shapes:[
  {kind:"box", size:[54, 46, 28], bevel:1.5, at:[0, 0, 4]},
  {kind:"box", size:[60, 38, 26], at:[0, 0, -4]},
  {kind:"box", size:[30, 20, 24], at:[0, -20, -6]}
]}, [0, 0, b]);
add("Saddle pad", "Rubber", {kind:"boolean", op:"subtract", shapes:[
  {kind:"box", size:[60, 46, 10], bevel:2},
  {kind:"box", size:[70, 8, 8], at:[0, 0, 5]}
]}, [0, 0, b + 23]);
add("Base", "Plate", {kind:"boolean", op:"union", shapes:[
  {kind:"box", size:[170, 70, 4], bevel:1, at:[0, 0, -18]},
  {kind:"boolean", op:"subtract", shapes:[{kind:"box", size:[54, 46, 24], bevel:1.5, at:[0, 0, -6]}, {kind:"box", size:[60, 38, 24], at:[0, 0, 4]}, {kind:"box", size:[30, 20, 24], at:[0, -20, 6]}]}
]}, [0, 0, -b]);
add("Screw trunnion", "Plate", {kind:"cylinder", radius:9, bore:3.5, height:22, bevel:1, segments:32}, [-side, 0, 0], {rotate:[90, 0, 0]});
add("Nut trunnion", "Plate", {kind:"cylinder", radius:9, bore:3.5, height:22, bevel:1, segments:32}, [side, 0, 0], {rotate:[90, 0, 0]});
const start = -side - 26;
add("Lead screw", "Screw", {kind:"thread", size:"M14", length:round(2 * side + 50)}, [start, 0, 0], {rotate:[0, 90, 0]});
add("Crank eye", "Screw", {kind:"cylinder", radius:9, bore:4, height:8, bevel:1, segments:32}, [start - 6, 0, 0], {rotate:[90, 0, 0]});
add("Screw turns", "Move", {kind:"arrow", arc:[16, 260], radius:1.6, head:10}, [start + 8, 0, 0], {rotate:[0, 90, 0]});
add("Saddle lifts", "Move", {kind:"arrow", points:[[0, 0, b + 40], [0, 0, b + 70]], radius:2, head:10});
const pins = [
  {on:"Lead screw", label:"M14 screw draws the side pivots together"},
  {on:"Saddle bracket", label:"Gear ends mesh here to keep the saddle level"},
  {on:"Upper left arm", label:"Arms fold up as the pivots close"},
  {on:"Saddle lifts", label:"Saddle rises"},
  {on:"Screw turns", label:"Turn the crank"},
  {on:"Base", label:"Base"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:16},
  studio:{materials, ground:0.55, exposure:1.1, environment:{preset:"softbox", rotation:300, intensity:1.2},
    shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

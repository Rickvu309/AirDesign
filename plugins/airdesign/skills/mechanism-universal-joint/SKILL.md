---
name: mechanism-universal-joint
description: "Run this to draw a universal (Cardan) joint: two yokes, the cross and its needle bearing cups."
---

# Universal joint

`bend` is the angle between the shafts, and `turn` is the input yoke's angle. The output angle comes from tan(out) = tan(turn) / cos(bend), so the output runs up to 1 / cos(bend) fast and cos(bend) slow twice a turn. The title computes both. An angle mark runs from the input shaft's line, carried past the joint, to the output shaft. `angle` is the azimuth.

```
const bend = 30;
const turn = 40;
const angle = 118;
const slide = insert({kind:"slide"});
const rad = (d) => d * Math.PI / 180;
const deg = (r) => r * 180 / Math.PI;
const round = (n) => Math.abs(n) < 5e-4 ? 0 : Math.round(n * 1000) / 1000;
const fast = Math.round((1 / Math.cos(rad(bend)) - 1) * 100);
const slow = Math.round((1 - Math.cos(rad(bend))) * 100);
insert({kind:"text", parent:slide, textStyle:"title", text:"A " + bend + "° bend makes the output run " + fast + "% fast, then " + slow + "% slow"});
const out = round(deg(Math.atan2(Math.sin(rad(turn)), Math.cos(rad(turn)) * Math.cos(rad(bend)))));
const axis = [-Math.cos(rad(bend)), Math.sin(rad(bend)), 0];
const along = (v, d) => v.map((c) => round(c * d));
const a = [0, Math.cos(rad(turn)), Math.sin(rad(turn))];
const b = [-Math.sin(rad(bend)) * Math.sin(rad(out)), -Math.cos(rad(bend)) * Math.sin(rad(out)), Math.cos(rad(out))];
const materials = [
  {name:"Forged", finish:"steel", color:"#9aa1a8", roughness:0.34},
  {name:"Cross", finish:"steel", color:"#c9a04a", roughness:0.26, coat:0.2},
  {name:"Cup", finish:"chrome", roughness:0.12},
  {name:"Shaft", finish:"steel", color:"#3a5f86", roughness:0.3, coat:0.3},
  {name:"Spin", color:"#e0452b", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const ear = (side, flip) => [
  {kind:"box", size:[24, 6, 20], at:[flip * -12, side === "y" ? 18 : 0, side === "z" ? 18 : 0], rotate:side === "z" ? [90, 0, 0] : [0, 0, 0]},
  {kind:"box", size:[24, 6, 20], at:[flip * -12, side === "y" ? -18 : 0, side === "z" ? -18 : 0], rotate:side === "z" ? [90, 0, 0] : [0, 0, 0]},
  {kind:"cylinder", radius:10, height:48, segments:40, rotate:side === "y" ? [90, 0, 0] : [0, 0, 0]}
];
const yoke = (side, flip) => ({kind:"boolean", op:"subtract", shapes:[
  {kind:"boolean", op:"union", shapes:[
    ...ear(side, flip),
    {kind:"box", size:[8, side === "y" ? 42 : 20, side === "z" ? 42 : 20], at:[flip * -26, 0, 0]},
    {kind:"cylinder", radius:13, height:24, segments:40, rotate:[0, 90, 0], at:[flip * -40, 0, 0]}
  ]},
  {kind:"cylinder", radius:6.2, height:60, segments:32, rotate:side === "y" ? [90, 0, 0] : [0, 0, 0]},
  {kind:"box", size:[22, side === "y" ? 30 : 40, side === "z" ? 30 : 40], at:[flip * 2, 0, 0]}
]});
add("Input yoke", "Forged", yoke("y", -1), [0, 0, 0], {rotate:[turn, 0, 0]});
add("Output yoke", "Forged", yoke("z", 1), [0, 0, 0], {rotate:[out, 0, -bend]});
add("Input shaft", "Shaft", {kind:"tube", points:[[95, 0, 0], [50, 0, 0]], radius:8, smooth:false, segments:32});
add("Output shaft", "Shaft", {kind:"tube", points:[along(axis, 50), along(axis, 95)], radius:8, smooth:false, segments:32});
add("Cross", "Cross", {kind:"boolean", op:"union", shapes:[
  {kind:"tube", points:[along(a, -18), along(a, 18)], radius:4.5, smooth:false, segments:24},
  {kind:"tube", points:[along(b, -18), along(b, 18)], radius:4.5, smooth:false, segments:24},
  {kind:"sphere", radius:8, segments:24}
]});
for (const [name, v] of [["Input bearing cups", a], ["Output bearing cups", b]]) {
  add(name, "Cup", {kind:"boolean", op:"union", shapes:[
    {kind:"tube", points:[along(v, 14), along(v, 25)], radius:6, smooth:false, segments:28},
    {kind:"tube", points:[along(v, -14), along(v, -25)], radius:6, smooth:false, segments:28}
  ]});
};
add("Input spin", "Spin", {kind:"arrow", arc:[17, 260], radius:1.4}, [76, 0, 0], {rotate:[0, 90, 0]});
add("Output spin", "Spin", {kind:"arrow", arc:[17, 260], radius:1.4}, along(axis, 76), {rotate:[0, 90, -bend]});
const pins = [
  {on:"Input yoke", label:"Input yoke, turned " + turn + " degrees"},
  {on:"Output yoke", label:"Output yoke, turned " + out.toFixed(1) + " degrees"},
  {on:"Cross", label:"Cross links the two yokes"},
  {on:"Input bearing cups", label:"Needle bearing cups"},
  {on:"Input spin", label:"Input turns at steady speed"},
  {on:"Output spin", label:"Output speeds up and slows twice a turn"}
];
const dimensions = [{vertex:{on:"Cross", at:[0, 0, 0]}, from:{on:"Input shaft", at:[-120, 0, 0]}, to:{on:"Output shaft", at:along(axis, 120)}, value:bend, unit:"°", offset:112}];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:40},
  studio:{materials, dimensions, ground:0.55, exposure:1.1, environment:{preset:"softbox", rotation:20, intensity:1.2},
    shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

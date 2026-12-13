---
name: product-sneaker
description: "Run this to draw a leather court shoe on a foam midsole."
---

# Court shoe

`colour` tints the leather upper. `finish` is the metal of the eyelets: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#f2f0ea";
const finish = "aluminum";
const angle = 58;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"A leather upper on a foam midsole"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const shoe = (length, heel, ball, toe) => {
  const pts = [], n = 28;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    let w = t < 0.4 ? heel + (ball - heel) * (t / 0.4) : ball + (toe - ball) * ((t - 0.4) / 0.6);
    if (t < 0.08) w *= Math.sin((t / 0.08) * Math.PI / 2);
    if (t > 0.9) w *= Math.cos(((t - 0.9) / 0.1) * Math.PI / 2);
    pts.push([round(-length / 2 + length * t), round(w / 2)]);
  }
  for (let i = n - 1; i > 0; i--) pts.push([pts[i][0], round(-pts[i][1])]);
  return pts;
};
const materials = [
  {name:"Upper", color:colour, roughness:0.55, pattern:{kind:"leather", pitch:14, strength:0.08, bump:0.03}},
  {name:"Foam", finish:"rubber", color:"#f7f4ef", roughness:0.8},
  {name:"Sole", finish:"rubber", color:"#2c241c", roughness:0.86},
  {name:"Lace", color:"#2a2622", roughness:0.55},
  {name:"Eyelet", finish, roughness:0.25},
  {name:"Tongue", color:"#e6e1d8", roughness:0.6, pattern:{kind:"fabric", pitch:5, strength:0.4, bump:0.2}}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
add("Outsole", "Sole", {kind:"extrude", outline:shoe(268, 78, 98, 68), height:10, bevel:0.6}, [0, 0, 5]);
add("Midsole", "Foam", {kind:"extrude", outline:shoe(258, 72, 92, 62), height:16, bevel:0.8}, [0, 0, 16]);
const sec = (z, h, w) => [z, h / 2, w / 2, -h / 2, 0, 0];
const upper = {kind:"loft", power:2.4, segments:36, sections:[
  sec(0, 10, 24), sec(16, 52, 66), sec(48, 60, 74), sec(100, 44, 72),
  sec(160, 34, 88), sec(214, 26, 76), sec(252, 16, 42), sec(270, 7, 14)
]};
add("Upper", "Upper", {kind:"boolean", op:"subtract", shapes:[
  upper,
  {kind:"box", size:[34, 42, 62], at:[-48, 0, 62]},
  {kind:"box", size:[12, 20, 96], at:[-30, 0, 168]}
]}, [-135, 0, 24], {rotate:[0, 90, 0]});
add("Tongue", "Tongue", {kind:"box", size:[88, 16, 8], bevel:1.2}, [26, 0, 52], {rotate:[6, 0, 0]});
for (let i = 0; i < 4; i++) {
  const x = -2 + i * 20;
  add("Lace " + i, "Lace", {kind:"tube", radius:2.1, segments:12, points:[[x, -15, 54],[x, 0, 64],[x, 15, 54]]});
  add("Eyelet " + i + " a", "Eyelet", {kind:"torus", radius:2.6, tube:0.65, segments:16}, [x, -15, 55]);
  add("Eyelet " + i + " b", "Eyelet", {kind:"torus", radius:2.6, tube:0.65, segments:16}, [x, 15, 55]);
};
const pins = [
  {on:"Upper", label:"Leather upper"},
  {on:"Midsole", label:"Foam midsole"},
  {on:"Outsole", label:"Rubber outsole"},
  {on:"Lace 1", label:"Laces"},
  {on:"Tongue", label:"Tongue"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:26},
  studio:{materials, ground:0.7, exposure:1.1, light:[-0.5, -0.8, 0.7],
    environment:{preset:"softbox", rotation:24, intensity:1.15},
    shadows:{softness:0.4, occlusion:0.7, radius:40}}});
```

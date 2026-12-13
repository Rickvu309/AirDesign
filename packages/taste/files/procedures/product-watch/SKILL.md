---
name: product-watch
description: "Run this to draw a steel wristwatch with a dark dial and a leather strap."
---

# Wristwatch

`colour` tints the dial. `finish` is the case and the crown: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#1a2744";
const finish = "steel";
const angle = 28;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"A steel case, a dark dial and a leather strap"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const materials = [
  {name:"Case", finish, roughness:0.22},
  {name:"Bright", finish:"chrome", roughness:0.08},
  {name:"Dial", color:colour, roughness:0.62, coat:0.02},
  {name:"Hide", color:"#7a4a32", roughness:0.64, pattern:{kind:"leather", pitch:3.5, strength:0.1, bump:0.04}},
  {name:"Glass", finish:"glass", color:"#f4f8f9", transmission:0.9, roughness:0.02},
  {name:"Ink", finish:"enamel", color:"#101114", roughness:0.4},
  {name:"Hand", finish:"chrome", roughness:0.12},
  {name:"Crown", finish, roughness:0.3, pattern:{kind:"knurl", pitch:0.7, strength:0.9, bump:0.6}},
  {name:"Amber", finish:"enamel", color:"#c4522a", roughness:0.28, coat:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const hand = (len, w) => [[w, 1.1], [w * 0.35, len], [-w * 0.35, len], [-w, 1.1]].map((p) => p.map(round));
add("Lower strap", "Hide", {kind:"extrude", outline:[[8.2, -20],[7.2, -74],[3.6, -82],[0, -84],[-3.6, -82],[-7.2, -74],[-8.2, -20]], height:2.4, bevel:0.2}, [0, 0, 2.6]);
add("Upper strap", "Hide", {kind:"extrude", outline:[[8.2, 20],[7.2, 74],[3.6, 82],[0, 84],[-3.6, 82],[-7.2, 74],[-8.2, 20]], height:2.4, bevel:0.2}, [0, 0, 2.6]);
add("Buckle", "Bright", {kind:"box", size:[16, 3.2, 1.4], bevel:0.2}, [0, -70, 4.4]);
add("Buckle frame", "Bright", {kind:"torus", radius:7.2, tube:0.7, segments:20}, [0, -62, 4.2], {scale:[1.3, 0.7, 1]});
for (const [name, x, y] of [["Lug a", -8, 16], ["Lug b", 8, 16], ["Lug c", -8, -16], ["Lug d", 8, -16]]) {
  add(name, "Case", {kind:"box", size:[3.6, 10, 4.2], bevel:0.3}, [x, y, 5.2]);
};
add("Case", "Case", {kind:"cylinder", radius:20.5, height:6.8, bevel:0.45, segments:80}, [0, 0, 6.4]);
add("Bezel", "Bright", {kind:"cylinder", radius:20.8, bore:17.4, height:2.6, bevel:0.25, segments:80}, [0, 0, 10.7]);
add("Dial", "Dial", {kind:"cylinder", radius:16.8, height:0.45, segments:64}, [0, 0, 10.15], {print:[{text:"AUTOMATIC", font:"Source Serif 4", size:1.7, at:[0, -6.4, 0.3], facing:"+z", color:"#d5dbe6"}]});
add("Index", "Bright", {kind:"box", size:[1.3, 3.8, 0.7]}, [0, 13.4, 10.7], {repeat:{count:12, turn:30}});
add("Pinion", "Hand", {kind:"cylinder", radius:1.1, height:0.8, segments:16}, [0, 0, 10.7]);
add("Crystal", "Bright", {kind:"torus", radius:17.2, tube:0.5, segments:48}, [0, 0, 11.7]);
add("Hour hand", "Hand", {kind:"extrude", outline:hand(9.2, 0.85), height:0.35}, [0, 0, 10.75]);
add("Minute hand", "Hand", {kind:"extrude", outline:hand(12.8, 0.55), height:0.28}, [0, 0, 11.05], {rotate:[0, 0, 68]});
add("Second hand", "Amber", {kind:"extrude", outline:hand(13.6, 0.22), height:0.16}, [0, 0, 11.3], {rotate:[0, 0, -40]});
add("Crown", "Crown", {kind:"cylinder", radius:2.3, height:3.4, bevel:0.25, segments:28}, [22.2, 0, 7.2], {rotate:[0, 90, 0]});
const pins = [
  {on:"Case", label:"Steel case"},
  {on:"Dial", label:"Dial"},
  {on:"Crystal", label:"Crystal"},
  {on:"Upper strap", label:"Leather strap"},
  {on:"Crown", label:"Crown"},
  {on:"Hour hand", label:"Hands"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:42},
  studio:{materials, ground:0.7, exposure:1.16, light:[-0.4, -1, 0.55],
    environment:{preset:"softbox", rotation:18, intensity:1.3},
    shadows:{softness:0.4, occlusion:0.85, radius:18}}});
```

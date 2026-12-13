---
name: product-lamp
description: "Run this to draw a desk lamp with a brass arm and a spun metal shade."
---

# Desk lamp

`colour` tints the shade. `finish` is the arm and the joint: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#efeae2";
const finish = "brass";
const angle = 50;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"A brass arm carries a spun metal shade"});
const materials = [
  {name:"Stone", color:"#e7e4de", roughness:0.32, pattern:{kind:"marble", pitch:28, strength:0.65, bump:0.2}},
  {name:"Metal", finish, roughness:0.28, grain:{kind:"turned", pitch:1.2, strength:0.4}},
  {name:"Shade", color:colour, roughness:0.4, coat:0.15, grain:{kind:"brushed", pitch:0.8, strength:0.25}},
  {name:"Ink", finish:"enamel", color:"#1c1a17", roughness:0.5},
  {name:"Bulb", color:"#ffc27a", roughness:0.4, emission:2.4},
  {name:"Glow", color:"#ffd7a8", roughness:0.5, emission:0.8},
  {name:"Joint", finish, roughness:0.22}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
add("Base", "Stone", {kind:"cylinder", radius:78, height:18, bevel:1.2, segments:64}, [0, 0, 9]);
add("Foot", "Metal", {kind:"cylinder", radius:22, height:8, bevel:0.4, segments:32}, [0, 0, 20]);
add("Lower arm", "Metal", {kind:"tube", radius:8, wall:1.4, segments:16, points:[[0, 0, 26],[0, -30, 70],[0, -90, 140],[0, -140, 210]]});
add("Weight", "Ink", {kind:"cylinder", radius:26, height:18, bevel:0.6, segments:32}, [0, 40, 26.6]);
add("Weight cap", "Metal", {kind:"cylinder", radius:27, height:3, bevel:0.3, segments:32}, [0, 40, 37.2]);
add("Elbow", "Joint", {kind:"sphere", radius:14, segments:32}, [0, -140, 214]);
add("Elbow screw", "Metal", {kind:"fastener", form:"socket screw", size:"M6", length:16, thread:false}, [0, -140, 214], {rotate:[0, 90, 0]});
add("Upper arm", "Metal", {kind:"tube", radius:7, wall:1.3, segments:16, points:[[0, -140, 226],[0, -90, 280],[0, -20, 324]]});
add("Shade", "Shade", {kind:"lathe", segments:64, wall:1.1, profile:[[0, 0],[0, 18],[8, 22],[46, 62],[58, 70],[58, 0]]}, [0, 8, 338], {rotate:[180, 0, 0]});
add("Shade ring", "Metal", {kind:"torus", radius:68, tube:1.6, segments:28}, [0, 8, 282]);
add("Glow", "Glow", {kind:"lathe", segments:40, profile:[[6, 0],[6, 10],[36, 36],[46, 44],[46, 0]]}, [0, 8, 328], {rotate:[180, 0, 0]});
add("Socket", "Ink", {kind:"cylinder", radius:10, height:14, bevel:0.4, segments:24}, [0, 8, 318]);
add("Bulb", "Bulb", {kind:"sphere", radius:11, segments:24}, [0, 8, 304]);
add("Switch", "Metal", {kind:"cylinder", radius:6, height:4, bevel:0.4, segments:20}, [36, 24, 20]);
const pins = [
  {on:"Base", label:"Stone base"},
  {on:"Lower arm", label:"Brass arm"},
  {on:"Elbow", label:"Joint"},
  {on:"Shade", label:"Spun shade"},
  {on:"Shade ring", label:"Shade ring"},
  {on:"Weight", label:"Counterweight"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:16},
  studio:{materials, ground:0.7, exposure:1.08, light:[-0.55, -0.85, 0.65],
    environment:{preset:"softbox", rotation:28, intensity:1.2},
    shadows:{softness:0.4, occlusion:0.8, radius:50}}});
```

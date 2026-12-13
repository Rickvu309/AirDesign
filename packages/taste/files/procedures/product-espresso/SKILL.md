---
name: product-espresso
description: "Run this to draw an enamel espresso machine with a steel group and a cup."
---

# Espresso machine

`colour` tints the enamel body. `finish` is the group, the knobs and the wand: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#e7e0d4";
const finish = "steel";
const angle = 36;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"An enamel body with a steel group and a cup"});
const materials = [
  {name:"Enamel", finish:"enamel", color:colour, roughness:0.28, coat:0.65},
  {name:"Metal", finish, roughness:0.2, grain:{kind:"brushed", pitch:0.6, strength:0.35}},
  {name:"Bright", finish:"chrome", roughness:0.1},
  {name:"Ink", finish:"enamel", color:"#1a1c1e", roughness:0.45, coat:0.2},
  {name:"Knob", finish, roughness:0.34, pattern:{kind:"knurl", pitch:1.6, strength:0.8, bump:0.5}},
  {name:"Tray", finish:"steel", roughness:0.32, pattern:{kind:"grille", pitch:4.5, strength:0.9, bump:0.55}},
  {name:"Cup", color:"#f4f1ea", roughness:0.62, coat:0.08},
  {name:"Coffee", finish:"enamel", color:"#4a3428", roughness:0.4, coat:0.35},
  {name:"Glass", finish:"glass", color:"#d5eef2", transmission:0.45, roughness:0.04}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const axis = [-90, 0, 0];
add("Base", "Ink", {kind:"box", size:[230, 180, 22], bevel:1.2}, [0, 16, 11]);
add("Body", "Enamel", {kind:"box", size:[196, 128, 150], bevel:3.5}, [0, 0, 97]);
add("Top", "Ink", {kind:"box", size:[178, 110, 5], bevel:0.4}, [0, -2, 172.5]);
add("Tray", "Tray", {kind:"box", size:[170, 70, 6], bevel:0.3}, [0, 112, 23]);
add("Group", "Metal", {kind:"cylinder", radius:24, bore:15, height:26, bevel:0.5, segments:48}, [-16, 78, 91], {rotate:axis});
add("Gasket", "Ink", {kind:"cylinder", radius:16, bore:12, height:3, segments:36}, [-16, 90, 91], {rotate:axis});
add("Basket", "Bright", {kind:"lathe", segments:40, profile:[[0, 0],[0, 20],[4, 22],[16, 22],[18, 18],[18, 0]]}, [-16, 96, 85], {rotate:axis});
add("Handle", "Ink", {kind:"tube", radius:5.5, wall:1.3, segments:16, points:[[-4, 104, 89],[28, 112, 91],[64, 108, 87]]});
add("Cup", "Cup", {kind:"lathe", segments:48, wall:1.5, profile:[[0, 0],[0, 15],[8, 17],[30, 19],[36, 23],[38, 23]]}, [30, 128, 26]);
add("Coffee", "Coffee", {kind:"cylinder", radius:14, height:1.2, segments:32}, [30, 128, 35]);
add("Cup handle", "Cup", {kind:"tube", radius:1.7, segments:14, points:[[46, 128, 39],[58, 128, 45],[60, 128, 55],[50, 128, 63]]});
add("Wand", "Metal", {kind:"tube", radius:2.2, segments:22, points:[[86, 22, 145],[96, 36, 127],[104, 52, 107],[106, 66, 85],[100, 78, 63],[92, 86, 45]]});
add("Wand tip", "Bright", {kind:"sphere", radius:2.5, segments:16}, [90, 88, 41]);
add("Knob a", "Knob", {kind:"cylinder", radius:11, height:8, bevel:0.4, segments:32}, [58, 70, 123], {rotate:axis});
add("Knob b", "Knob", {kind:"cylinder", radius:11, height:8, bevel:0.4, segments:32}, [58, 70, 81], {rotate:axis});
add("Gauge", "Ink", {kind:"cylinder", radius:16, height:5, bevel:0.3, segments:40}, [8, 66, 143], {rotate:axis});
add("Gauge glass", "Glass", {kind:"cylinder", radius:13, height:1.2, segments:36}, [8, 69, 143], {rotate:axis});
add("Needle", "Bright", {kind:"box", size:[1.1, 0.4, 9]}, [8, 69.2, 145]);
const pins = [
  {on:"Body", label:"Enamel body"},
  {on:"Group", label:"Group head"},
  {on:"Handle", label:"Portafilter"},
  {on:"Cup", label:"Cup"},
  {on:"Wand", label:"Steam wand"},
  {on:"Knob a", label:"Knob"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:34},
  studio:{materials, ground:0.7, exposure:1.1, light:[-0.5, -0.9, 0.6],
    environment:{preset:"softbox", rotation:26, intensity:1.2},
    shadows:{softness:0.38, occlusion:0.85, radius:40}}});
```

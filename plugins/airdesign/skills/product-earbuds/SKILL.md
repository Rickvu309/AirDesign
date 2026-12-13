---
name: product-earbuds
description: "Run this to draw two earbuds sitting in an open case."
---

# Earbuds

`colour` tints the case and the lid. `finish` is the hinge and the rim: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#d9d2c6";
const finish = "aluminum";
const angle = 42;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"Two earbuds sit in an open case"});
const materials = [
  {name:"Case", color:colour, roughness:0.42, coat:0.25},
  {name:"Lid", color:colour, roughness:0.38, coat:0.3},
  {name:"Metal", finish, roughness:0.22},
  {name:"Bud", finish:"plastic", color:"#2a2c30", roughness:0.45},
  {name:"Tip", finish:"rubber", color:"#1a1c20", roughness:0.72},
  {name:"Well", finish:"plastic", color:"#b7b1a6", roughness:0.55},
  {name:"Led", finish:"enamel", color:"#f4efe4", roughness:0.2, coat:0.6, emission:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const bud = (name, x, turn) => {
  const pose = {rotate:[-46, 0, turn]};
  add(name, "Bud", {kind:"sculpt", resolution:32, blend:1.6, primitives:[
    {kind:"capsule", points:[[0, 0, 0],[0, 0, 12]], radius:3.3},
    {kind:"ellipsoid", at:[0, 0.4, 14.2], radii:[7.4, 5.6, 6.2]}
  ]}, [x, -1, 15], pose);
  add(name + " tip", "Tip", {kind:"lathe", segments:28, profile:[[13, 2.6],[15, 4.4],[18, 6.6],[20.2, 6.2],[21.2, 4.6]]}, [x, -1, 15], pose);
};
add("Case", "Case", {kind:"sculpt", resolution:52, blend:3.5, primitives:[
  {kind:"ellipsoid", at:[0, 0, 14], radii:[34, 24, 15]},
  {kind:"box", at:[0, 2, 23], size:[46, 30, 16], round:4, subtract:true}
]});
add("Well", "Well", {kind:"box", size:[36, 22, 1.1], bevel:0.25}, [0, 2, 17.2]);
add("Lid", "Lid", {kind:"sculpt", resolution:40, blend:2, primitives:[
  {kind:"ellipsoid", at:[0, 18, 3], radii:[30, 16, 7]}
]}, [0, -22, 22], {rotate:[64, 0, 0]});
add("Hinge", "Metal", {kind:"cylinder", radius:1.8, height:36, bevel:0.25, segments:24}, [0, -22, 22], {rotate:[0, 90, 0]});
add("Rim", "Metal", {kind:"torus", radius:29, tube:0.65, segments:28}, [0, 1, 20], {scale:[1.08, 0.74, 1]});
bud("Left bud", -13, 20);
bud("Right bud", 13, -20);
add("Led", "Led", {kind:"sphere", radius:1.15, segments:16}, [0, 22, 12]);
const pins = [
  {on:"Case", label:"Case"},
  {on:"Lid", label:"Lid"},
  {on:"Hinge", label:"Hinge"},
  {on:"Left bud", label:"Left earbud"},
  {on:"Right bud", label:"Right earbud"},
  {on:"Left bud tip", label:"Silicone tip"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:32},
  studio:{materials, ground:0.72, exposure:1.12, light:[-0.45, -0.9, 0.65],
    environment:{preset:"softbox", rotation:16, intensity:1.15},
    shadows:{softness:0.42, occlusion:0.75, radius:16}}});
```

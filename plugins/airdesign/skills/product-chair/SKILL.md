---
name: product-chair
description: "Run this to draw a chair with a leather seat on tapered wooden legs."
---

# Chair

`colour` tints the leather seat and back. `finish` is the metal of the ferrules: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#6e442c";
const finish = "brass";
const angle = 38;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"A leather seat on tapered wooden legs"});
const materials = [
  {name:"Hide", color:colour, roughness:0.55, pattern:{kind:"leather", pitch:16, strength:0.3, bump:0.12}},
  {name:"Oak", color:"#c4925a", roughness:0.52},
  {name:"Metal", finish, roughness:0.28}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const leg = {kind:"lathe", segments:24, profile:[[0, 0],[0, 18],[6, 18],[400, 12],[420, 12],[420, 0]]};
for (const [name, x, y] of [["Leg a", -160, -140], ["Leg b", 160, -140], ["Leg c", -160, 150], ["Leg d", 160, 150]]) {
  add(name, "Oak", leg, [x, y, 0]);
  add(name + " shoe", "Metal", {kind:"cylinder", radius:20, height:14, bevel:0.4, segments:24}, [x, y, 7]);
};
add("Apron", "Oak", {kind:"box", size:[360, 300, 36], bevel:1.5}, [0, 10, 430]);
add("Seat", "Hide", {kind:"loft", power:6, segments:40, sections:[[0, 190, 175],[6, 215, 198],[26, 215, 198],[34, 188, 172]]}, [0, 8, 438]);
add("Back", "Hide", {kind:"loft", power:4, segments:28, sections:[[0, 168, 12],[12, 196, 18],[340, 180, 18],[390, 150, 12]]}, [0, -172, 452], {rotate:[-8, 0, 0]});
const pins = [
  {on:"Seat", label:"Leather seat"},
  {on:"Back", label:"Back"},
  {on:"Leg a", label:"Tapered leg"},
  {on:"Leg a shoe", label:"Ferrule"},
  {on:"Apron", label:"Wooden apron"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:18},
  studio:{materials, ground:0.65, exposure:1.08, light:[-0.4, -0.95, 0.6],
    environment:{preset:"softbox", rotation:20, intensity:1.1},
    shadows:{softness:0.42, occlusion:0.8, radius:80}}});
```

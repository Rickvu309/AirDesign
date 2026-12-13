---
name: product-phone
description: "Run this to draw a phone with a glass back on an aluminum frame."
---

# Phone

`colour` tints the glass back. `finish` is the frame and the camera island: steel, chrome, aluminum, copper or brass. `angle` is the azimuth in degrees. Keep that angle for the first render, then read `studio` to change a shape.

```
const colour = "#1c2128";
const finish = "aluminum";
const angle = 46;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"Glass on an aluminum frame, with a camera island"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const rrect = (w, d, r, n = 5) => {
  const hw = w / 2 - r, hd = d / 2 - r, out = [];
  for (const [cx, cy, a0] of [[hw, hd, 0], [-hw, hd, 90], [-hw, -hd, 180], [hw, -hd, 270]]) {
    for (let i = 0; i < n; i++) {
      const a = (a0 + (90 * i) / n) * Math.PI / 180;
      out.push([round(cx + r * Math.cos(a)), round(cy + r * Math.sin(a))]);
    }
  }
  return out;
};
const materials = [
  {name:"Frame", finish, roughness:0.26, grain:{kind:"brushed", pitch:0.35, strength:0.4}},
  {name:"Glass", finish:"glass", color:colour, transmission:0.22, roughness:0.05, coat:0.45},
  {name:"Screen", finish:"enamel", color:"#0c0e12", roughness:0.08, coat:0.7},
  {name:"Ink", finish:"enamel", color:"#121418", roughness:0.45},
  {name:"Lens", finish:"enamel", color:"#0a1c28", roughness:0.06, metalness:0.15, coat:0.8},
  {name:"Ring", finish:"chrome", roughness:0.1},
  {name:"Island", finish, roughness:0.34},
  {name:"Flash", finish:"enamel", color:"#f2efe6", roughness:0.2, coat:0.5}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const out = [-90, 0, 0];
add("Frame", "Frame", {kind:"extrude", outline:rrect(76, 8.8, 3.5), height:158, bevel:0.7}, [0, 0, 81]);
add("Screen", "Screen", {kind:"box", size:[70, 0.35, 150]}, [0, -4.15, 81]);
add("Back", "Glass", {kind:"box", size:[70.4, 0.4, 150.4]}, [0, 4.2, 81]);
add("Band", "Ink", {kind:"box", size:[70, 0.9, 0.6]}, [0, 4.5, 28]);
add("Band top", "Ink", {kind:"box", size:[70, 0.9, 0.6]}, [0, 4.5, 134]);
add("Island", "Island", {kind:"extrude", outline:rrect(26, 48, 12, 4), height:2.4, bevel:0.2}, [-18, 5.6, 118], {rotate:out});
add("Lens a", "Lens", {kind:"cylinder", radius:5.2, height:1.15, bevel:0.12, segments:40}, [-18, 6.5, 128], {rotate:out});
add("Ring a", "Ring", {kind:"cylinder", radius:6.4, bore:5.3, height:0.7, segments:40}, [-18, 6.8, 128], {rotate:out});
add("Lens b", "Lens", {kind:"cylinder", radius:5.2, height:1.15, bevel:0.12, segments:40}, [-18, 6.5, 108], {rotate:out});
add("Ring b", "Ring", {kind:"cylinder", radius:6.4, bore:5.3, height:0.7, segments:40}, [-18, 6.8, 108], {rotate:out});
add("Flash", "Flash", {kind:"cylinder", radius:2.1, height:0.5, segments:24}, [-10, 6.4, 118], {rotate:out});
add("Volume", "Frame", {kind:"box", size:[1.3, 2.2, 16], bevel:0.25}, [-38.6, 0, 108]);
add("Volume low", "Frame", {kind:"box", size:[1.3, 2.2, 16], bevel:0.25}, [-38.6, 0, 86]);
add("Side button", "Frame", {kind:"box", size:[1.3, 2.2, 22], bevel:0.25}, [38.6, 0, 100]);
add("Earpiece", "Ink", {kind:"box", size:[16, 0.25, 1.2]}, [0, -4.5, 150]);
const pins = [
  {on:"Frame", label:"Aluminum frame"},
  {on:"Island", label:"Camera island"},
  {on:"Lens a", label:"Lens"},
  {on:"Side button", label:"Side button"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:16},
  studio:{materials, ground:0.75, exposure:1.12, light:[-0.55, -0.85, 0.7],
    environment:{preset:"softbox", rotation:30, intensity:1.2},
    shadows:{softness:0.34, occlusion:0.8, radius:24}}});
```

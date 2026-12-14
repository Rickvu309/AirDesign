---
name: mechanism-brake
description: "Run this to draw a disc brake: vented drilled rotor, hat, floating caliper in section, piston and pads."
---

# Disc brake

`rotor` is the rotor radius and `piston` the piston radius. The piston pushes the inner pad, and the caliper slides on its pin to pull the outer pad onto the other face. Cuts in the caliper and outer face show the bore and vanes. `angle` is the azimuth.

```
const rotor = 150;
const piston = 22;
const angle = 316;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"Fluid pushes the piston and the sliding caliper squeezes both pads"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const rad = (d) => d * Math.PI / 180;
const polar = (r, a) => [round(r * Math.cos(rad(a))), round(r * Math.sin(rad(a)))];
const ring = (r, n = 96) => Array.from({length:n}, (_, i) => polar(r, i * 360 / n));
const materials = [
  {name:"Iron", finish:"steel", color:"#8a8f95", roughness:0.42, pattern:{kind:"sandblasted", strength:0.35}},
  {name:"Hat", finish:"steel", color:"#3b3f45", roughness:0.5},
  {name:"Caliper", color:"#b2261f", roughness:0.4, coat:0.6},
  {name:"Piston", finish:"chrome", roughness:0.12},
  {name:"Backing", finish:"steel", color:"#4a4f55", roughness:0.45},
  {name:"Friction", color:"#2a2522", roughness:0.9, pattern:{kind:"sandblasted", strength:0.8}},
  {name:"Seal", finish:"rubber", color:"#151517"},
  {name:"Stud", finish:"steel", roughness:0.25}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const drilled = [];
for (let row = 0; row < 3; row += 1) for (let i = 0; i < 12; i += 1) drilled.push({center:polar(rotor - 18 - row * 12, i * 30 + row * 10), radius:3.2, segments:12});
const face = {kind:"extrude", outline:ring(rotor), holes:[{center:[0, 0], radius:rotor - 62, segments:64}, ...drilled], height:9, bevel:0.6};
const open = Array.from({length:61}, (_, i) => polar(rotor, 330 + i * 5));
const back = Array.from({length:61}, (_, i) => polar(rotor - 62, 630 - i * 5));
add("Outer friction face", "Iron", {kind:"extrude", outline:[...open, ...back], holes:drilled.filter(({center:[x, y]}) => { const a = (Math.atan2(y, x) * 180 / Math.PI + 360) % 360; return a > 336 || a < 264; }), height:9, bevel:0.6}, [0, 0, 13]);
add("Inner friction face", "Iron", face, [0, 0, 0]);
add("Cooling vanes", "Iron", {kind:"box", size:[50, 4, 4.2]}, [...polar(rotor - 30, 270), 11], {rotate:[0, 0, 270], repeat:{count:8, turn:8}});
add("Hat", "Hat", {kind:"lathe", profile:[[18, rotor - 66], [18, rotor - 58], [52, rotor - 58], [56, rotor - 62], [56, 34], [50, 34], [50, rotor - 66]], segments:72});
add("Wheel studs", "Stud", {kind:"thread", size:"M12", length:34}, [60, 0, 56], {repeat:{count:5, turn:72}});
const pad = (r0, r1) => {
  const outer = Array.from({length:13}, (_, i) => polar(r1, -26 + i * 52 / 12));
  const inner = Array.from({length:13}, (_, i) => polar(r0, 26 - i * 52 / 12));
  return [...outer, ...inner];
};
add("Inner pad", "Friction", {kind:"extrude", outline:pad(rotor - 50, rotor - 4), height:9, bevel:0.6}, [0, 0, -9.5]);
add("Outer pad", "Friction", {kind:"extrude", outline:pad(rotor - 50, rotor - 4), height:9, bevel:0.6}, [0, 0, 22.5]);
add("Inner backing plate", "Backing", {kind:"extrude", outline:pad(rotor - 54, rotor), height:4, bevel:0.3}, [0, 0, -13.5]);
add("Outer backing plate", "Backing", {kind:"extrude", outline:pad(rotor - 54, rotor), height:4, bevel:0.3}, [0, 0, 31.5]);
const px = rotor - 27;
add("Piston", "Piston", {kind:"cylinder", radius:piston, bore:piston - 4, height:24, bevel:0.8, segments:48}, [px, 0, -26]);
add("Piston seal", "Seal", {kind:"torus", radius:piston + 1, tube:1.6, segments:48}, [px, 0, -30]);
add("Caliper", "Caliper", {kind:"boolean", op:"subtract", shapes:[
  {kind:"box", size:[70, 96, 92], bevel:8, at:[px + 8, 0, 11]},
  {kind:"box", size:[80, 120, 50], at:[px - 18, 0, 11]},
  {kind:"cylinder", radius:piston + 0.5, height:44, segments:48, at:[px, 0, -26]},
  {kind:"box", size:[120, 70, 140], at:[px, -50, 11]}
]});
add("Guide pin", "Stud", {kind:"cylinder", radius:5, height:110, bevel:0.6, segments:24}, [px + 6, 44, 11]);
add("Brake line", "Stud", {kind:"tube", points:[[px + 30, 20, -30], [px + 60, 30, -36], [px + 90, 60, -36]], radius:3, segments:16});
materials.push({name:"Squeeze", color:"#e0452b", roughness:0.35}, {name:"Fluid", color:"#d9a21b", roughness:0.35});
const push = (name, material, radius, points) => add(name, material, {kind:"arrow", radius, head:radius * 5, points});
push("Inner squeeze", "Squeeze", 3.5, [[px, -64, -78], [px, -64, -18]]);
push("Outer squeeze", "Squeeze", 3.5, [[px, -64, 98], [px, -64, 40]]);
push("Fluid in", "Fluid", 3, [[px + 100, 72, -52], [px + 62, 42, -52], [px + 28, 14, -46]]);
const pins = [
  {on:"Outer friction face", label:"Vented, drilled rotor"},
  {on:"Piston", label:"Fluid pushes the piston"},
  {on:"Outer pad", label:"Pads grip both faces"},
  {on:"Caliper", label:"Caliper slides on its pin"},
  {on:"Cooling vanes", label:"Vanes pump cooling air out"},
  {on:"Outer squeeze", label:"Both pads close on the rotor"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:30},
  studio:{materials, ground:0.6, exposure:1.1, environment:{preset:"softbox", rotation:20, intensity:1.2},
    shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

---
name: mechanism-escapement
description: "Run this to draw a pendulum clock's anchor escapement: escape wheel, anchor, pallets and pendulum."
---

# Anchor escapement

`swing` is the pendulum angle in degrees, and the anchor rocks with it. The wheel turns until a tooth tip rests on the pallet that reaches deeper, while the other pallet sits half a tooth away. `length` is the pendulum's real length in millimetres. The title gives its beat from 2π√(L/g), and `teeth` gives the time the wheel takes to turn once. The rod is drawn shorter than `length`.

```
const swing = 3;
const length = 994;
const teeth = 30;
const angle = 284;
const slide = insert({kind:"slide"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const rad = (d) => d * Math.PI / 180;
const deg = (r) => r * 180 / Math.PI;
const period = 2 * Math.PI * Math.sqrt(length / 1000 / 9.81);
const minutes = teeth * period / 60;
insert({kind:"text", parent:slide, textStyle:"title", text:"A " + length + " mm pendulum beats every " + (period / 2).toFixed(1) + " s, so the " + teeth + "-tooth wheel turns once in " + minutes.toFixed(1) + " min"});
const R = 50, root = 42, pitch = 360 / teeth;
const pivot = [0, round(R * Math.SQRT2)];
const turn = (p, about, d) => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)), x = p[0] - about[0], z = p[1] - about[1]; return [round(about[0] + x * c - z * s), round(about[1] + x * s + z * c)]; };
const reach = (a, r) => [r * Math.cos(rad(a)), r * Math.sin(rad(a))];
const end = (a) => turn(reach(a, R - 3.5), pivot, swing);
const entry = end(135), exit = end(45);
const engaged = Math.hypot(...entry) < Math.hypot(...exit) ? entry : exit;
const target = deg(Math.atan2(engaged[1], engaged[0])) + 1.5;
const wheelTurn = ((target % pitch) + pitch) % pitch;
const outline = [];
for (let i = 0; i < teeth; i += 1) {
  const a = wheelTurn + i * pitch;
  outline.push(reach(a - 1.5, root).map(round), reach(a, R).map(round));
};
const materials = [
  {name:"Brass", finish:"brass", color:"#d2a44a", roughness:0.24},
  {name:"Plate", color:"#d8d3c6", roughness:0.6, pattern:{kind:"frosted", strength:0.3}},
  {name:"Steel", finish:"steel", color:"#4f5a66", roughness:0.25, coat:0.3},
  {name:"Jewel", color:"#b3243a", roughness:0.1, coat:0.8},
  {name:"Pivot", finish:"chrome", roughness:0.1},
  {name:"Move", color:"#e0452b", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const across = {rotate:[90, 0, 0]};
add("Escape wheel", "Brass", {kind:"extrude", outline, holes:[0, 1, 2, 3, 4].map((k) => ({center:reach(wheelTurn + k * 72 + 36, 25).map(round), radius:9, segments:24})), height:4, bevel:0.3}, [0, 0, 0], across);
add("Wheel arbor", "Pivot", {kind:"cylinder", radius:3, height:30, segments:20}, [0, 6, 0], across);
const band = (points, width) => {
  const left = [], right = [];
  points.forEach((p, i) => {
    const a = points[Math.max(i - 1, 0)], b = points[Math.min(i + 1, points.length - 1)];
    const dx = b[0] - a[0], dz = b[1] - a[1], n = Math.hypot(dx, dz);
    left.push([round(p[0] - width * dz / n), round(p[1] + width * dx / n)]);
    right.push([round(p[0] + width * dz / n), round(p[1] - width * dx / n)]);
  });
  return [...left, ...right.reverse()];
};
const spine = [entry, turn([-14, pivot[1] - 10], pivot, swing), pivot, turn([14, pivot[1] - 10], pivot, swing), exit];
add("Anchor", "Steel", {kind:"extrude", outline:band(spine, 4.5), holes:[{center:pivot, radius:2.2, segments:16}], height:5, bevel:0.4}, [0, -6, 0], across);
add("Entry pallet", "Jewel", {kind:"box", size:[8, 5, 8], bevel:0.5}, [entry[0], -6, entry[1]], {rotate:[0, round(-swing - 45), 0]});
add("Exit pallet", "Jewel", {kind:"box", size:[8, 5, 8], bevel:0.5}, [exit[0], -6, exit[1]], {rotate:[0, round(-swing + 45), 0]});
add("Anchor arbor", "Pivot", {kind:"cylinder", radius:2.2, height:34, segments:20}, [pivot[0], 4, pivot[1]], across);
const hang = turn([0, pivot[1] - 160], pivot, swing);
add("Crutch", "Steel", {kind:"tube", points:[[0, -12, pivot[1]], [round(hang[0]), -12, round(hang[1])]], radius:1.6, smooth:false, segments:16});
add("Pendulum bob", "Brass", {kind:"lathe", profile:[[0, 0], [0, 21], [3, 25], [7, 21], [7, 0]], segments:48}, [round(hang[0]), -8.5, round(hang[1])], {rotate:[90, 0, 0]});
add("Back plate", "Plate", {kind:"extrude", outline:[[-62, -58], [62, -58], [62, 70], [36, 100], [-36, 100], [-62, 70]], height:4, bevel:0.6}, [0, 16, 0], across);
const ccw = Array.from({length:9}, (_, i) => { const t = rad(200 - i * 14); return [round(62 * Math.cos(t)), -10, round(62 * Math.sin(t))]; });
add("Wheel steps", "Move", {kind:"arrow", points:ccw, radius:1.4, head:9});
const arc = Array.from({length:9}, (_, i) => turn([0, pivot[1] - 190], pivot, -18 + i * 4.5)).map(([x, z]) => [x, -14, z]);
add("Pendulum swings", "Move", {kind:"arrow", points:arc, radius:1.4, head:9, both:true});
const pins = [
  {on:"Escape wheel", label:teeth + "-tooth wheel advances one tooth per swing pair"},
  {on:"Anchor", label:"Anchor rocks with the pendulum"},
  {on:engaged === entry ? "Entry pallet" : "Exit pallet", label:(engaged === entry ? "Entry" : "Exit") + " pallet locks a tooth"},
  {on:"Pendulum bob", label:"Pendulum sets the beat"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:10},
  studio:{materials, ground:0.5, exposure:1.1, environment:{preset:"softbox", rotation:20, intensity:1.2},
    shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

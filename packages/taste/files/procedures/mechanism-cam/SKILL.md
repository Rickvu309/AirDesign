---
name: mechanism-cam
description: "Run this to draw a camshaft with a knife-edge, a roller and a flat-faced follower, each in its guide with a return spring."
---

# Cam and followers

`turn` is the camshaft angle, and the three cams are keyed 120° apart. The profile is a cycloidal rise of `lift` over `rise` degrees, a dwell, a cycloidal return and a dwell on the `base` circle. Each follower's height comes from the profile: the knife edge sits on the radius under it, the roller centre on the offset curve and the flat face on the highest point. The labels give each follower's lift. `angle` is the azimuth.

```
const turn = 40;
const base = 24;
const lift = 24;
const rise = 150;
const angle = 224;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"One cam profile gives knife-edge, roller and flat followers the same " + lift + " mm lift"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const rad = (d) => d * Math.PI / 180;
const cyc = (t) => t - Math.sin(2 * Math.PI * t) / (2 * Math.PI);
const follow = (phi) => {
  const a = ((phi % 360) + 360) % 360;
  if (a < rise) return lift * cyc(a / rise);
  if (a < 180) return lift;
  if (a < 180 + rise) return lift * (1 - cyc((a - 180) / rise));
  return 0;
};
const roller = 10;
const materials = [
  {name:"Cam", finish:"steel", color:"#c3c8cd", roughness:0.3},
  {name:"Roller", finish:"chrome", roughness:0.1},
  {name:"Stem", finish:"steel", color:"#c9a04a", roughness:0.25, coat:0.2},
  {name:"Spring", finish:"steel", color:"#3d6fa1", roughness:0.3, coat:0.3},
  {name:"Frame", color:"#55606c", roughness:0.6, pattern:{kind:"sandblasted", strength:0.4}},
  {name:"Bronze", finish:"brass", color:"#b07a3c", roughness:0.32},
  {name:"Move", color:"#e0452b", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const across = {rotate:[90, 0, 0]};
const guide = 125;
const kinds = ["Knife-edge", "Roller", "Flat"];
const pins = [];
kinds.forEach((kind, k) => {
  const y = (k - 1) * 110;
  const at = turn + k * 120;
  const point = (phi) => { const r = base + follow(phi); return [r * Math.sin(rad(phi - at)), r * Math.cos(rad(phi - at))]; };
  const outline = Array.from({length:120}, (_, i) => point(i * 3).map(round));
  add(kind + " cam", "Cam", {kind:"extrude", outline, holes:[{center:[0, 0], radius:7, segments:24}], height:16, bevel:0.8}, [0, y, 0], across);
  let h = 0;
  for (let i = 0; i < 1440; i += 1) {
    const [x, z] = point(i / 4);
    if (k === 0) h = base + follow(at);
    if (k === 1 && Math.abs(x) < roller) h = Math.max(h, z + Math.sqrt(roller * roller - x * x));
    if (k === 2) h = Math.max(h, z);
  }
  h = round(h);
  let foot = h;
  if (k === 0) { add(kind + " follower", "Stem", {kind:"lathe", profile:[[0, 0], [14, 7], [20, 7], [20, 0]], segments:32}, [0, y, h]); foot = h + 20; }
  if (k === 1) {
    add(kind + " follower", "Roller", {kind:"cylinder", radius:roller, bore:2.5, height:10, bevel:0.6, segments:48}, [0, y, h], across);
    add("Roller fork", "Stem", {kind:"boolean", op:"subtract", shapes:[
      {kind:"box", size:[16, 20, 24], bevel:1, at:[0, 0, 7]},
      {kind:"box", size:[24, 11, 24], at:[0, 0, -2]}
    ]}, [0, y, h]);
    add("Roller pin", "Roller", {kind:"cylinder", radius:2.5, height:22, segments:20}, [0, y, h], across);
    foot = h + 19;
  }
  if (k === 2) { add(kind + " follower", "Stem", {kind:"cylinder", radius:22, height:5, bevel:0.8, segments:48}, [0, y, round(h + 2.5)]); foot = h + 5; }
  const top = guide + 30;
  add(kind + " stem", "Stem", {kind:"cylinder", radius:5, height:round(top - foot), segments:28}, [0, y, round((top + foot) / 2)]);
  add(kind + " collar", "Stem", {kind:"cylinder", radius:13, height:4, bevel:0.6, segments:40}, [0, y, round(h + 30)]);
  add(kind + " spring", "Spring", {kind:"helix", radius:10, tube:1.3, height:round(guide - 10 - h - 32), turns:6, segments:20}, [0, y, round(h + 32)]);
  add(kind + " guide", "Bronze", {kind:"cylinder", radius:12, bore:5.2, height:20, bevel:0.8, segments:40}, [0, y, guide]);
  pins.push({on:kind + " follower", label:kind + " follower at " + Math.round(100 * (h - (k === 1 ? base + roller : base)) / lift) + "% of its lift"});
});
add("Guide beam", "Frame", {kind:"boolean", op:"subtract", shapes:[
  {kind:"box", size:[34, 360, 14], bevel:1.5},
  ...[-110, 0, 110].map((y) => ({kind:"cylinder", radius:11.5, height:20, segments:32, at:[0, y, 0]}))
]}, [0, 0, guide]);
for (const y of [-180, 180]) add("Column " + y, "Frame", {kind:"box", size:[34, 14, 187], bevel:2}, [0, y < 0 ? -187 : 187, 38.5]);
add("Base plate", "Frame", {kind:"box", size:[110, 400, 10], bevel:1.5}, [0, 0, -60]);
add("Camshaft", "Roller", {kind:"cylinder", radius:7, height:390, segments:32}, [0, 0, 0], across);
const arc = Array.from({length:9}, (_, i) => { const t = rad(80 + i * 18); return [round(58 * Math.cos(t)), -126, round(64 * Math.sin(t))]; });
add("Camshaft turns", "Move", {kind:"arrow", points:arc, radius:2, head:12});
pins.push({on:"Camshaft turns", label:"Cams keyed 120 degrees apart"});
pins.push({on:"Roller spring", label:"Springs keep each follower on its cam"});
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:22},
  studio:{materials, ground:0.55, exposure:1.1, environment:{preset:"softbox", rotation:240, intensity:1.3},
    shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

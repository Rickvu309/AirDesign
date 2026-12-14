---
name: mechanism-lock
description: "Run this to draw a pin tumbler lock cut away: key, plug, key pins, driver pins and springs."
---

# Pin tumbler lock

`cuts` sets the key's five cut depths. Each key pin is cut so its top meets the shear line when that cut lifts it. Set `key` to false to pull the key: every stack drops and the driver pins cross the shear line, so the title, labels and turn arrow change. The housing and plug are cut in half, while the key, pins and springs stay whole. `angle` is the azimuth.

```
const cuts = [3, 1, 4, 2, 5];
const key = true;
const angle = 112;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:key ? "The right key lifts every pin gap to the shear line, so the plug turns" : "Without a key the driver pins cross the shear line and hold the plug"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const rad = (d) => d * Math.PI / 180;
const shear = 12;
const xs = cuts.map((_, i) => -20 + i * 10);
const top = cuts.map((c) => round(5 - 1.3 * c));
const materials = [
  {name:"Housing", finish:"aluminum", color:"#c4c8cc", roughness:0.42},
  {name:"Plug", finish:"brass", color:"#c99a45", roughness:0.3},
  {name:"Key", finish:"steel", color:"#b9bec3", roughness:0.22},
  {name:"Key pin", finish:"brass", color:"#d8653e", roughness:0.3},
  {name:"Driver", finish:"steel", color:"#5a7fa8", roughness:0.25, coat:0.3},
  {name:"Spring", finish:"steel", roughness:0.3},
  {name:"Turn", color:"#e0452b", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const outline = [[-36, 5], [-36, -5]];
for (let t = 342.9; t >= 17; t -= 9.1) outline.push([round(-17 * Math.cos(rad(t))), round(17 * Math.sin(rad(t)))]);
const chamber = (x, from, to) => ({kind:"cylinder", radius:2.7, height:to - from, segments:24, at:[x, 0, (from + to) / 2]});
add("Cylinder housing", "Housing", {kind:"boolean", op:"subtract", shapes:[
  {kind:"extrude", outline, holes:[{center:[0, 0], radius:12.2, segments:64}], height:60, bevel:0.6, rotate:[0, 90, 0]},
  ...xs.map((x) => chamber(x, 11, 34))
]});
add("Plug", "Plug", {kind:"boolean", op:"subtract", shapes:[
  {kind:"boolean", op:"union", shapes:[
    {kind:"cylinder", radius:12, height:60, segments:64, rotate:[0, 90, 0]},
    {kind:"cylinder", radius:14.5, height:3, segments:64, rotate:[0, 90, 0], at:[-31.5, 0, 0]}
  ]},
  ...xs.map((x) => chamber(x, 0, 14)),
  {kind:"box", size:[70, 3, 14], at:[0, 0, -1]}
]});
const profile = [[-50, -7], [-50, 5], [-25, 5]];
xs.forEach((x, i) => { profile.push([x - 0.8, top[i]], [x + 0.8, top[i]], [x + 4.6, 5]); });
profile.push([27, 5], [29, -2], [29, -7]);
const whole = [];
if (key) {
  add("Key", "Key", {kind:"extrude", outline:profile, height:2.4, bevel:0.3}, [0, 1.2, 0], {rotate:[90, 0, 0]});
  add("Key bow", "Key", {kind:"cylinder", radius:12, bore:3.5, height:2.4, bevel:0.6, segments:48}, [-58, 0, -1], {rotate:[90, 0, 0]});
  whole.push("Key", "Key bow");
};
xs.forEach((x, i) => {
  const drop = key ? 0 : round(top[i] + 4);
  const length = round(shear - top[i]);
  const base = round(top[i] - drop);
  add("Key pin " + (i + 1), "Key pin", {kind:"lathe", profile:[[0, 0], [0, 0.8], [1.4, 2.5], [length, 2.5], [length, 0]], segments:24}, [x, 0, base]);
  add("Driver pin " + (i + 1), "Driver", {kind:"cylinder", radius:2.5, height:9, bevel:0.4, segments:24}, [x, 0, round(shear - drop + 4.5)]);
  add("Spring " + (i + 1), "Spring", {kind:"helix", radius:2.1, tube:0.35, height:round(13 + drop), turns:8, segments:16}, [x, 0, round(21 - drop)]);
  whole.push("Key pin " + (i + 1), "Driver pin " + (i + 1), "Spring " + (i + 1));
});
if (key) {
  add("Plug turn", "Turn", {kind:"arrow", arc:[21, 150], radius:1.2}, [-40, 0, 0], {rotate:[0, 90, 0]});
  whole.push("Plug turn");
};
const pins = [
  {on:"Key pin 3", label:"Key pins cut to the key"},
  {on:"Driver pin 2", label:key ? "Driver pins sit above the shear line" : "Driver pins block the shear line"},
  {on:"Spring 4", label:"Springs press each stack down"},
  {on:"Plug", label:key ? "Plug turns with the key" : "Plug is held"},
  {on:"Cylinder housing", label:"Housing", at:[25, 0, 30]}
];
if (key) pins.push({on:"Key", label:"Key"});
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:16},
  studio:{materials, ground:0.55, exposure:1.1, section:{toward:[0, 1, 0], whole},
    environment:{preset:"softbox", rotation:20, intensity:1.2}, shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

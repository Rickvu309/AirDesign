---
name: mechanism-differential
description: "Run this to draw an open differential cut away: ring and pinion, spider and side gears, carrier and axles."
---

# Open differential

`ring` and `pinion` set the tooth counts, so the final drive is ring / pinion (41 / 11 is 3.73 to 1). `angle` is the azimuth. The ring and pinion share one cone tip at 90°, the two spider gears ride on the cross pin and mesh with both side gears, the carrier is cut open toward the pinion so the spiders show, and each half-shaft ends in its own wheel hub. Keep the angle for the first render. Two turn arcs show the wheel speeds in a turn: the outer arc is longer because that wheel turns faster.

```
const ring = 41;
const pinion = 11;
const angle = 245;
const slide = insert({kind:"slide"});
insert({kind:"text", parent:slide, textStyle:"title", text:"Spider gears let the outer wheel outrun the inner one in a turn"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const materials = [
  {name:"Forged", finish:"steel", color:"#6b737d", roughness:0.38},
  {name:"Ground", finish:"steel", roughness:0.2},
  {name:"Bronze", finish:"brass", roughness:0.3},
  {name:"Cast", color:"#8b929a", roughness:0.6, pattern:{kind:"sandblasted", strength:0.5}},
  {name:"Shaft", finish:"chrome", roughness:0.12},
  {name:"Bolt", finish:"steel", color:"#2a2d31", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
const bevel = (teeth, mate, module, width, bore) => ({kind:"gear", form:"bevel", module, teeth, width, bore, cone:round(Math.atan2(teeth, mate) * 180 / Math.PI)});
add("Ring gear", "Forged", bevel(ring, pinion, 3, 16, 34), [6, 0, 0], {rotate:[0, -90, 0]});
add("Drive pinion", "Ground", bevel(pinion, ring, 3, 16, 5), [6, 0, 0], {rotate:[-90, 0, 0]});
add("Pinion shaft", "Shaft", {kind:"cylinder", radius:6, height:60, segments:32}, [6, -96, 0], {rotate:[90, 0, 0]});
add("Yoke flange", "Forged", {kind:"cylinder", radius:14, height:5, bevel:0.6, segments:48}, [6, -124, 0], {rotate:[90, 0, 0]});
add("Left side gear", "Bronze", bevel(16, 10, 3.5, 10, 6), [0, 0, 0], {rotate:[0, 90, 0]});
add("Right side gear", "Bronze", bevel(16, 10, 3.5, 10, 6), [0, 0, 0], {rotate:[0, -90, 0]});
add("Lower spider gear", "Ground", bevel(10, 16, 3.5, 10, 4), [0, 0, 0], {rotate:[0, 0, 18]});
add("Upper spider gear", "Ground", bevel(10, 16, 3.5, 10, 4), [0, 0, 0], {rotate:[180, 0, 18]});
add("Cross pin", "Shaft", {kind:"cylinder", radius:4, height:76, segments:24});
add("Left axle", "Shaft", {kind:"cylinder", radius:5.5, height:100, segments:32}, [-74, 0, 0], {rotate:[0, 90, 0]});
add("Left wheel hub", "Forged", {kind:"cylinder", radius:26, height:7, bevel:0.8, segments:56}, [-124, 0, 0], {rotate:[0, 90, 0]});
add("Right axle", "Shaft", {kind:"cylinder", radius:5.5, height:100, segments:32}, [74, 0, 0], {rotate:[0, 90, 0]});
add("Right wheel hub", "Forged", {kind:"cylinder", radius:26, height:7, bevel:0.8, segments:56}, [124, 0, 0], {rotate:[0, 90, 0]});
add("Carrier case", "Cast", {kind:"lathe", profile:[[50, 11], [40, 14], [30, 38], [8, 42], [-4, 42], [-8, 50], [-12, 50]], wall:3, sweep:200, segments:72}, [0, 0, 0], {rotate:[0, -90, 0]});
for (let i = 0; i < 5; i += 1) {
  const a = i * 72 * Math.PI / 180;
  add("Left stud " + (i + 1), "Bolt", {kind:"thread", size:"M8", length:7}, [-127, round(17 * Math.cos(a)), round(17 * Math.sin(a))], {rotate:[0, -90, 0]});
  add("Right stud " + (i + 1), "Bolt", {kind:"thread", size:"M8", length:7}, [127, round(17 * Math.cos(a)), round(17 * Math.sin(a))], {rotate:[0, 90, 0]});
};
for (let i = 0; i < 10; i += 1) {
  const a = (i * 36 + 18) * Math.PI / 180;
  add("Ring bolt " + (i + 1), "Bolt", {kind:"fastener", form:"hex bolt", size:"M6", length:8, thread:false}, [round(18), round(46 * Math.cos(a)), round(46 * Math.sin(a))], {rotate:[0, 90, 0]});
};
materials.push({name:"Speed", color:"#e0452b", roughness:0.35});
add("Inner wheel speed", "Speed", {kind:"arrow", arc:[42, 110], radius:3}, [-140, 0, 0], {rotate:[0, 90, 0]});
add("Outer wheel speed", "Speed", {kind:"arrow", arc:[42, 320], radius:3}, [140, 0, 0], {rotate:[0, 90, 0]});
const pins = [
  {on:"Ring gear", label:ring + "-tooth ring gear", at:[0, -61, -17]},
  {on:"Drive pinion", label:pinion + "-tooth drive pinion"},
  {on:"Upper spider gear", label:"Spider gears turn only in a corner"},
  {on:"Left side gear", label:"Side gear drives each axle"},
  {on:"Left wheel hub", label:"Each wheel has its own half-shaft"},
  {on:"Inner wheel speed", label:"Inner wheel turns slower"},
  {on:"Outer wheel speed", label:"Outer wheel turns faster"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:32},
  studio:{materials, ground:0.6, exposure:1.1, environment:{preset:"softbox", rotation:30, intensity:1.2},
    shadows:{softness:0.45, occlusion:0.8, radius:16}}});
```

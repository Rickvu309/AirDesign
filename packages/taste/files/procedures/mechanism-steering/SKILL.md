---
name: mechanism-steering
description: "Run this to draw rack-and-pinion steering: column, pinion, rack, boots, tie rods and knuckles."
---

# Rack-and-pinion steering

`wheel` is the steering-wheel angle. The rack slides by the pinion's pitch radius (`module` × `teeth` / 2) times that angle. Each knuckle angle is solved so that its tie rod keeps its length, so the inner wheel turns more (Ackermann). The rack housing is cut open over the pinion. `angle` is the azimuth.

```
const wheel = 60;
const teeth = 8;
const module = 3;
const angle = 252;
const slide = insert({kind:"slide"});
const round = (n) => { const v = Math.round(n * 1000) / 1000; return Math.abs(v) < 1e-12 ? 0 : v; };
const rad = (d) => d * Math.PI / 180;
const pitchR = module * teeth / 2;
const shift = round(-pitchR * rad(wheel));
const K = 170, arm = 80, lean = 14, inner = 75, rackY = -round(arm * Math.cos(rad(lean)));
const tie = K - arm * Math.sin(rad(lean)) - inner;
const pinY = round(rackY - pitchR);
const steer = (sx) => {
  const v = [-sx * arm * Math.sin(rad(lean)), -arm * Math.cos(rad(lean))];
  const end = [sx * inner + shift, rackY];
  const ball = (d) => { const c = Math.cos(rad(d)), s = Math.sin(rad(d)); return [sx * K + v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };
  const gap = (d) => { const p = ball(d); return Math.hypot(p[0] - end[0], p[1] - end[1]) - tie; };
  let lo = -45, hi = 45;
  const sign = gap(hi) > gap(lo) ? 1 : -1;
  for (let i = 0; i < 60; i += 1) { const mid = (lo + hi) / 2; if (sign * gap(mid) > 0) hi = mid; else lo = mid; }
  const d = (lo + hi) / 2;
  return {d, end, ball:ball(d)};
};
const left = steer(-1), right = steer(1);
insert({kind:"text", parent:slide, textStyle:"title", text:"A " + wheel + "° turn of the wheel slides the rack " + Math.abs(shift).toFixed(0) + " mm and steers the wheels " + Math.abs(left.d).toFixed(0) + "° and " + Math.abs(right.d).toFixed(0) + "°"});
const materials = [
  {name:"Housing", finish:"aluminum", color:"#b9bec4", roughness:0.45, pattern:{kind:"sandblasted", strength:0.4}},
  {name:"Rack", finish:"steel", color:"#c9a04a", roughness:0.25, coat:0.2},
  {name:"Steel", finish:"steel", color:"#8d959d", roughness:0.3},
  {name:"Forged", finish:"steel", color:"#3d4651", roughness:0.45},
  {name:"Boot", finish:"rubber", color:"#1d1f22"},
  {name:"Disc", finish:"steel", color:"#a3a9af", roughness:0.35},
  {name:"Move", color:"#e0452b", roughness:0.4}
];
const parts = [];
const add = (name, material, shape, at = [0, 0, 0], options = {}) => { parts.push({name, material, shape, at, ...options}); };
add("Rack housing", "Housing", {kind:"lathe", profile:[[-64, 17], [64, 17]], wall:3, sweep:250, segments:48}, [0, rackY, 0], {rotate:[0, -90, 0]});
add("Rack", "Rack", {kind:"gear", form:"rack", module, teeth:16, width:16}, [shift, rackY, 0], {rotate:[0, 0, 180]});
add("Pinion", "Steel", {kind:"gear", module, teeth, width:16, bore:4, helix:0}, [0, pinY, 0], {rotate:[0, 0, round(90 + wheel)]});
add("Steering column", "Steel", {kind:"tube", points:[[0, pinY, 8], [0, pinY, 60], [0, round(pinY - 40), 150]], radius:6, segments:24});
add("Pinion housing", "Housing", {kind:"cylinder", radius:20, bore:15, height:16, sweep:200, segments:40}, [0, pinY, 20]);
const bellows = Array.from({length:11}, (_, i) => [i * 3.6, i % 2 ? 12 : 18]).concat([[36, 7], [0, 7]]).reverse();
for (const sx of [-1, 1]) add((sx < 0 ? "Left" : "Right") + " boot", "Boot", {kind:"lathe", profile:bellows, segments:32}, [sx * 64, rackY, 0], {rotate:[0, sx * 90, 0]});
for (const [name, side, sx] of [["Left", left, -1], ["Right", right, 1]]) {
  const [ex, ey] = side.end.map(round), [bx, by] = side.ball.map(round), spin = round(side.d);
  const out = (r) => [round(sx * K + sx * r * Math.cos(rad(spin))), round(sx * r * Math.sin(rad(spin))), 0];
  add(name + " tie rod", "Steel", {kind:"tube", points:[[ex, ey, 0], [bx, by, 0]], radius:5, smooth:false, segments:20});
  add(name + " ball joint", "Forged", {kind:"sphere", radius:8, segments:24}, [bx, by, 0]);
  add(name + " steering arm", "Forged", {kind:"tube", points:[[bx, by, 0], [sx * K, 0, 0]], radius:6, smooth:false, segments:20});
  add(name + " knuckle", "Forged", {kind:"cylinder", radius:12, height:80, segments:32}, [sx * K, 0, 0]);
  add(name + " hub", "Steel", {kind:"cylinder", radius:22, height:30, bevel:2, segments:40}, out(36), {rotate:[0, 90, spin]});
  add(name + " brake disc", "Disc", {kind:"cylinder", radius:55, bore:14, height:7, segments:64}, out(22), {rotate:[0, 90, spin]});
};
const dir = Math.sign(shift);
add("Wheel turns", "Move", {kind:"arrow", arc:[22, 200], radius:1.8, head:12}, [0, round(pinY - 30), 122], {rotate:[24, 0, 0]});
if (dir) add("Rack slides", "Move", {kind:"arrow", points:[[-40 * dir, round(rackY - 34), -26], [40 * dir, round(rackY - 34), -26]], radius:2.2, head:14});
const pins = [
  {on:"Pinion", label:teeth + "-tooth pinion on the column"},
  {on:"Rack", label:"Rack slides sideways"},
  {on:"Right tie rod", label:"Tie rod pushes the steering arm"},
  {on:Math.abs(left.d) > Math.abs(right.d) ? "Left brake disc" : "Right brake disc", label:"Inner wheel turns more"},
  {on:"Right boot", label:"Rubber boot keeps out dirt"},
  {on:"Wheel turns", label:"Driver turns the wheel"}
];
insert({kind:"block", block:"figure", parent:slide, parts, pins, camera:{azimuth:angle, elevation:30},
  studio:{materials, ground:0.55, exposure:1.1, environment:{preset:"softbox", rotation:20, intensity:1.2},
    shadows:{softness:0.5, occlusion:0.8, radius:18}}});
```

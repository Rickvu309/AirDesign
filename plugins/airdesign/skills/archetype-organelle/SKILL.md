---
name: archetype-organelle
description: "Run this for one membrane compartment with folded inner membranes and contents: a Golgi stack of cisternae, a cisterna and vesicles, rough endoplasmic reticulum with ribosomes, or a nucleus with a nucleolus, chromatin and pores."
---

# Membrane compartment

The worked example is a Golgi apparatus. Six membrane cisternae stack from the cis face to the trans face, each a flattened sac opened toward the camera so the lumen shows. The stack bows, and the sacs get smaller and darker as cargo matures. Transport vesicles arrive at the cis face. The trans face breaks into short tubules, the trans-Golgi network, and lets secretory granules go. The protein path runs from the arriving vesicles, across the open lumens, to a granule. Cisternae are fewer and larger than in a cell.

Change these, and leave the camera:

- `cisternae`, `spacing`, `bow`, `width`, `depth`, `thickness`, and `colors` from cis to trans. Set `bow` to 0 for flat cisternae.
- `studs`: ribosomes on the cytosolic rim. 0 for Golgi. About 10, with `bow` 0, for rough endoplasmic reticulum.
- `incoming` and `outgoing`: vesicle counts. Rough ER can set `incoming` to 0 and keep a few `outgoing` vesicles.
- `envelope`: 0, or `[rx, ry, rz]` for a double membrane. That path skips the stack. Set `pores` for rings in the envelope and list `contents`.
- For a nucleus, `envelope` about `[26, 18, 16]`, `pores` 8, and contents: a central nucleolus plus two or three chromatin clumps on the inner membrane, not free in the middle. Heterochromatin lines the envelope. The nucleolus does not.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Cargo matures from the cis face of the Golgi to the trans face"});
const cisternae = 6;
const spacing = 4.5;
const bow = 6;
const width = 17;
const depth = 9.5;
const thickness = 2.35;
const studs = 0;
const envelope = 0;
const pores = 0;
const colors = ["#f4d7a6", "#efc48e", "#e6ae6e", "#db944a", "#d07832", "#c25e24"];
const incoming = {count:6, radius:1.15, color:"#f0d29a"};
const outgoing = {count:3, radius:2.15, color:"#c45c28"};
const contents = [];
const q = (n) => Math.round(n * 100) / 100;
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const tone = (i) => colors[Math.round((colors.length - 1) * (cisternae <= 1 ? 0 : i / (cisternae - 1)))];
const materials = [
  ...Array.from({length:cisternae}, (_, i) => ({name:"Cisterna " + (i + 1), color:tone(i), roughness:0.58})),
  {name:"Incoming", color:incoming.color, roughness:0.5},
  {name:"Granule", color:outgoing.color, roughness:0.48},
  {name:"Network", color:"#d9843a", roughness:0.55},
  {name:"Ribosome", color:"#2c3a4a", roughness:0.6},
  {name:"Envelope", color:"#6d5a9a", roughness:0.55},
  {name:"Inner envelope", color:"#8a74b4", roughness:0.55},
  {name:"Pore", color:"#3e3458", roughness:0.5},
  {name:"Content", color:"#6a3d86", roughness:0.5},
  {name:"Path", color:"#d4542a", roughness:0.35}
];
const stack = [];
if (envelope) {
  const [rx, ry, rz] = envelope;
  const shell = (outer, inner) => ({kind:"sculpt", resolution:56, primitives:[
    {kind:"ellipsoid", at:[0, 0, 0], radii:outer},
    {kind:"ellipsoid", at:[0, 0, 0], radii:inner, subtract:true},
    {kind:"box", at:[0, outer[1] * 0.85, 0], size:[outer[0] * 2.6, outer[1] * 1.3, outer[2] * 2.6], subtract:true}
  ]});
  add("Outer membrane", "Envelope", shell([rx, ry, rz], [q(rx - 1.3), q(ry - 1.1), q(rz - 1.1)]));
  add("Inner membrane", "Inner envelope", shell([q(rx - 2.2), q(ry - 1.8), q(rz - 1.8)], [q(rx - 3.4), q(ry - 2.8), q(rz - 2.8)]));
  for (let i = 0; i < pores; i++) {
    const angle = (18 + (150 * i) / Math.max(pores, 1)) * Math.PI / 180;
    const ring = q(rx - 2.6);
    add("Pore " + (i + 1), "Pore", {kind:"torus", radius:1.15, tube:0.32, segments:20},
      [q(ring * Math.cos(angle)), q(ry * 0.15), q((rz - 3) * Math.sin(angle))],
      {rotate:[90, 0, q(angle * 180 / Math.PI)]});
  }
  contents.forEach((item) => {
    add(item.name, "Content", {kind:"sphere", radius:item.radius, segments:28}, item.at, item.scale ? {scale:item.scale} : {});
  });
} else {
  for (let i = 0; i < cisternae; i++) {
    const t = cisternae === 1 ? 0 : i / (cisternae - 1);
    const w = q(width - t * 4.5);
    const d = q(depth - t * 2.2);
    const y = q(bow * (t - 0.42) * (t - 0.42));
    const z = q((i - (cisternae - 1) / 2) * spacing);
    const colorName = "Cisterna " + (i + 1);
    add(colorName, colorName, {kind:"sculpt", resolution:48, blend:0.35, primitives:[
      {kind:"ellipsoid", at:[0, 0, 0], radii:[w, d, thickness]},
      {kind:"ellipsoid", at:[0, 0, 0], radii:[q(w - 1.7), q(d - 1.35), q(thickness * 0.34)], subtract:true},
      {kind:"box", at:[0, q(d * 0.42), q(thickness * 0.15)], size:[q(w * 2.6), q(d * 1.35), q(thickness * 3.2)], subtract:true}
    ]}, [0, y, z]);
    stack.push({i, w, d, y, z, name:colorName});
    if (studs > 0) {
      for (let s = 0; s < studs; s++) {
        const u = -w + (2 * w * s) / Math.max(studs - 1, 1);
        add("Ribosome " + (i + 1) + " " + (s + 1), "Ribosome",
          {kind:"sphere", radius:0.42, segments:10},
          [q(u), q(y - d * 0.15), q(z + thickness + 0.15)]);
      }
    }
  }
  const cis = stack[0];
  const trans = stack[stack.length - 1];
  for (let i = 0; i < incoming.count; i++) {
    const x = q(-6 + i * 2.3);
    add("Transport vesicle " + (i + 1), "Incoming",
      {kind:"sphere", radius:incoming.radius, segments:16},
      [x, q(cis.y - cis.d * 0.42), q(cis.z - thickness - incoming.radius * 0.22)]);
  }
  for (let i = 0; i < outgoing.count; i++) {
    const x = q(-2 + i * 3.6);
    const radius = q(outgoing.radius + i * 0.28);
    add("Secretory granule " + (i + 1), "Granule",
      {kind:"sphere", radius, segments:22},
      [x, q(trans.y - trans.d * 0.38), q(trans.z + thickness + radius * 0.18)]);
  }
  [0.62, 0.05, -0.58].forEach((x, i) => {
    const from = [q(trans.w * x * 0.42), q(trans.y - trans.d * 0.48), q(trans.z + thickness * 0.05)];
    const to = [q(from[0] + Math.sign(x || 1) * 0.9), q(trans.y + 0.7 + Math.abs(x) * 2.4), q(trans.z + thickness + 0.7 + (i - 1) * 0.8)];
    add("Trans network " + (i + 1), "Network", {kind:"sculpt", resolution:28, primitives:[
      {kind:"capsule", points:[from, to], radius:[0.55, 0.38]}
    ]});
  });
  add("Protein path", "Path", {kind:"arrow", radius:0.48, head:3.2, points:[
    [q(-2), q(cis.y + cis.d * 0.85), q(cis.z - spacing * 0.4)],
    [0, q(depth * 0.95), 0],
    [q(trans.w * 0.35), q(trans.y + trans.d * 0.9), q(trans.z + spacing * 0.35)]
  ]});
};
const pins = envelope ? [
      {on:"Outer membrane", label:"Outer membrane"},
      {on:"Inner membrane", label:"Inner membrane"},
      ...contents.filter((item) => item.label).map((item) => ({on:item.name, label:item.label}))
    ]
  : [
      {on:"Cisterna 1", label:"Cis face receives transport vesicles"},
      {on:"Cisterna " + cisternae, label:"Trans face, where cargo matures"},
      {on:"Trans network 2", label:"Trans-Golgi network"},
      ...(incoming.count > 0 ? [{on:"Transport vesicle 1", label:"Transport vesicles arrive"}] : []),
      ...(outgoing.count > 0 ? [{on:"Secretory granule " + outgoing.count, label:"Secretory granules leave"}] : []),
      {on:"Protein path", label:"Proteins cross the stack"}
    ];
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:38, elevation:36},
  studio:{materials, exposure:1.06, ground:0}});
```

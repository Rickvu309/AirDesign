---
name: archetype-branching
description: "Run this for a branching system of tapering tubes that end in lobes, sacs or tips: a salivary gland lobule, excretory, striated and intercalated ducts, an acinus and acini, an arteriole into capillaries, or a shoot ending in buds."
---

# Branching tubes

The worked example is one lobule of a compound acinar gland, the kind in a salivary gland. An excretory duct leaves through the connective-tissue septum. It is the widest tube, and it is cut open so the lumen shows. Inside the lobule it splits into striated ducts, then into thin intercalated ducts. Each intercalated duct ends in an acinus: secretory cells around a small lumen. Saliva flows from the acini out through the excretory duct, the opposite direction from blood in an arterial tree. Ducts are enlarged and there are fewer branches than in a real lobule, so each lumen stays readable.

## Silhouette first

Draw the main body before any detail, so the figure reads as your subject from its outline alone. Walk 6 to 10 points down one side: [z, radius] for a `lathe` (a round body), or [x, y] around a flat body for an `extrude`. Render it, fix the outline until it reads, then build the example below around that part. The step below traces the lobule: a rounded body that narrows into its duct.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A gland lobule narrows into the duct that drains it"});
const parts = [
  {name:"Lobule",material:"Acinus",shape:{kind:"lathe",profile:[[0,0],[0,3],[6,4],[14,15],[26,20],[38,17],[46,9],[48,0]],segments:48},rotate:[0,90,0]},
  {name:"Excretory duct",material:"Duct",shape:{kind:"tube",points:[[-26,0,0],[-12,0,1],[2,0,0]],radius:2.6}}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins:[{on:"Lobule",label:"Lobule"},{on:"Excretory duct",label:"Excretory duct"}],
  camera:{azimuth:98,elevation:34},studio:{materials:[{name:"Acinus",color:"#a33d5c",roughness:0.58},{name:"Duct",color:"#c56b7e",roughness:0.62}],ground:0}});
```

Change these, and leave the camera:

- `generations`: from the trunk out. `radius` is `[thick end, thin end]`. `spread` is the angle between the two children. `rise` lifts one child up and the other the opposite direction. The first generation is a single duct and ignores `spread`.
- `tipKind`: `"sac"` (cells around a lumen), `"lobe"` (a longer ending) or `"point"` (the tube just ends).
- `sheath`: `true` draws the septum. Set it `false` for a vessel tree or a shoot, which has no lobule wall.
- For an arteriole, narrow each generation, set `tipKind` to `"point"`, turn the arrow around (the path array runs toward the tips) and name the branches. For a shoot, use wood colours, `"point"` or a bud as `"sac"`, and no sheath.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Acini secrete into ducts that widen as they leave the lobule"});
const tipKind = "sac";
const sheath = true;
const generations = [
  {name:"Excretory duct", length:26, radius:[3.6, 2.7], spread:0, rise:0, color:"#c56b7e", label:"Excretory duct leaves the lobule"},
  {name:"Striated duct", length:14, radius:[2.2, 1.45], spread:52, rise:2.4, color:"#e39aab", label:"Striated duct"},
  {name:"Intercalated duct", length:10, radius:[1.2, 0.72], spread:34, rise:1.6, color:"#f3c6d0", label:"Intercalated duct"}
];
const tip = {radius:2.45, color:"#a33d5c", lumen:"#f6e0c8", label:"Acinus: secretory cells around a lumen"};
const q = (n) => Math.round(n * 100) / 100;
const rad = (deg) => deg * Math.PI / 180;
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
const materials = [
  ...generations.map((gen) => ({name:gen.name, color:gen.color, roughness:0.62})),
  {name:"Acinus", color:tip.color, roughness:0.58},
  {name:"Lumen", color:tip.lumen, roughness:0.45},
  {name:"Septum", finish:"ghost", color:"#f4d5dc", ghost:0.55},
  {name:"Saliva", color:"#d4542a", roughness:0.35}
];
const inside = [];
let nodes = [{x:0, y:0, z:0, angle:0}];
const duct = (name, material, gen, from, to, open) => {
  const primitives = [{kind:"capsule", points:[[from.x, from.y, from.z], [to.x, to.y, to.z]], radius:gen.radius}];
  if (open) {
    const bore = [q(gen.radius[0] * 0.58), q(gen.radius[1] * 0.55)];
    const mid = [q((from.x + to.x) / 2), q((from.y + to.y) / 2 + gen.radius[0] * 1.2), q((from.z + to.z) / 2 + gen.radius[0] * 0.45)];
    primitives.push({kind:"capsule", points:[[q(from.x - 1.2), from.y, from.z], [q(to.x + 0.6), to.y, to.z]], radius:bore, subtract:true});
    primitives.push({kind:"box", at:mid, size:[q(gen.length * 0.7), q(gen.radius[0] * 2.2), q(gen.radius[0] * 2.4)], subtract:true});
  }
  add(name, material, {kind:"sculpt", blend:0.6, resolution:open ? 56 : 36, primitives});
};
generations.forEach((gen, index) => {
  if (index === 0) {
    duct(gen.name, gen.name, gen, {x:q(-gen.length), y:0, z:0}, nodes[0], true);
    inside.push(nodes[0]);
  } else {
    const next = [];
    let nth = 0;
    nodes.forEach((node) => {
      [-1, 1].forEach((side) => {
        nth += 1;
        const angle = node.angle + side * gen.spread;
        const to = {
          x:q(node.x + gen.length * Math.cos(rad(angle))),
          y:q(node.y + gen.length * Math.sin(rad(angle))),
          z:q(node.z + side * gen.rise),
          angle
        };
        duct(gen.name + " " + nth, gen.name, gen, node, to, false);
        inside.push(to);
        next.push(to);
      });
    });
    nodes = next;
  }
});
if (tipKind !== "point") {
  nodes.forEach((node, index) => {
    const ux = Math.cos(rad(node.angle)), uy = Math.sin(rad(node.angle));
    const px = -uy, py = ux;
    const center = [q(node.x + ux * tip.radius * 0.85), q(node.y + uy * tip.radius * 0.85), node.z];
    const cellR = tipKind === "lobe" ? q(tip.radius * 0.85) : q(tip.radius * 0.62);
    for (let c = 0; c < 5; c++) {
      const a = rad(c * 72 - 20);
      const along = Math.cos(a), up = Math.sin(a);
      add("Acinus " + (index + 1) + (c === 0 ? "" : " cell " + c), "Acinus",
        {kind:"sphere", radius:cellR, segments:18},
        [q(center[0] + px * along * cellR * 1.15), q(center[1] + py * along * cellR * 1.15), q(center[2] + up * cellR * 0.85)]);
    }
    add("Lumen " + (index + 1), "Lumen", {kind:"sphere", radius:q(tip.radius * 0.4), segments:14},
      [q(center[0] + ux * 0.15), q(center[1] + uy * 0.15 + tip.radius * 0.72), q(center[2] + tip.radius * 0.28)]);
    inside.push({x:center[0], y:center[1], z:center[2]});
  });
};
if (sheath && inside.length > 1) {
  const xs = inside.map((p) => p.x), ys = inside.map((p) => p.y), zs = inside.map((p) => p.z);
  const cx = q((Math.min(...xs) + Math.max(...xs)) / 2);
  const cy = q((Math.min(...ys) + Math.max(...ys)) / 2);
  const cz = q((Math.min(...zs) + Math.max(...zs)) / 2);
  const hx = (Math.max(...xs) - Math.min(...xs)) / 2;
  const hy = (Math.max(...ys) - Math.min(...ys)) / 2;
  const hz = Math.max((Math.max(...zs) - Math.min(...zs)) / 2, 2.4);
  const rx = q(hx + 8);
  const ry = q(hy + 7);
  const rz = q(hz + 5.5);
  add("Septum", "Septum", {kind:"sculpt", resolution:52, primitives:[
    {kind:"ellipsoid", at:[cx, cy, cz], radii:[rx, ry, rz]},
    {kind:"ellipsoid", at:[cx, cy, cz], radii:[q(rx - 2.5), q(ry - 2.3), q(rz - 2.1)], subtract:true}
  ]});
};
const trunk = generations[0];
add("Saliva", "Saliva", {kind:"arrow", radius:0.55, head:3.6, points:[
  [6, 0, 5.5],
  [q(-trunk.length * 0.45), 0, 6.2],
  [q(-trunk.length - 1), 0, 5.2]
]});
const pins = [
  {on:"Excretory duct", label:trunk.label},
  {on:"Striated duct 1", label:generations[1].label},
  {on:"Intercalated duct 1", label:generations[2].label},
  {on:"Saliva", label:"Saliva flows out of the lobule"}
];
if (tipKind !== "point") pins.push({on:"Acinus 1", label:tip.label});
if (sheath) pins.push({on:"Septum", label:"Connective tissue septum"});
insert({kind:"block",block:"figure",parent:slide,parts,pins,
  camera:{azimuth:98, elevation:34},
  studio:{materials, exposure:1.05, ground:0}});
```

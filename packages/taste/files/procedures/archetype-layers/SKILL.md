---
name: archetype-layers
description: "Run this for a cross-section of concentric or stacked living layers: a woody stem, annual rings, earlywood, latewood, cambium and cork, an artery wall, tunica media and adventitia, an osteon, Haversian canal and lamellae, an onion bulb, a retina or a gut wall."
---

# Layered cross-section

The worked example is a three-year woody stem, cut so the rings show from above and the bark shows on the side. Layers are listed from the inside out. Each year's earlywood (wide and pale, with vessel pores) sits inside that year's latewood (narrow and dark). The cambium, a pale line between the newest wood and the phloem, adds the next ring outward. Rays run from the pith through the wood into the phloem. Water rises in the xylem. Sugar descends in the phloem. Thicknesses are enlarged so the cambium reads at slide size. Canaliculi and sieve plates are too fine for this scale.

## Silhouette first

Draw the main body before any detail, so the figure reads as your subject from its outline alone. Walk 6 to 10 points down one side: [z, radius] for a `lathe` (a round body), or [x, y] around a flat body for an `extrude`. Render it, fix the outline until it reads, then build the example below around that part. The step below traces the stem from the side: its swelling at a node, and a bud there.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"A woody stem swells at each node where a bud sits"});
const parts = [
  {name:"Stem",material:"Cork",shape:{kind:"lathe",profile:[[0,0],[0,14],[30,13],[34,15.5],[38,13],[70,12],[70,0]],segments:48}},
  {name:"Bud",material:"Bud",shape:{kind:"lathe",profile:[[0,0],[0,4],[4,4.5],[9,2.5],[12,0]],segments:24},at:[14,0,34],rotate:[0,70,0]}
];
insert({kind:"block",block:"figure",parent:slide,parts,pins:[{on:"Stem",label:"Stem"},{on:"Bud",label:"Bud at a node"}],
  camera:{azimuth:-48,elevation:20},studio:{materials:[{name:"Cork",color:"#5c3a22",roughness:0.84},{name:"Bud",color:"#7a8a3a",roughness:0.7}],ground:0}});
```

Change these, and leave the camera:

- `layers`: name, thickness, colour, label. An empty label is not pinned. Thicknesses add outward from `lumen`.
- `lumen`: 0 fills the core with the first layer (pith, yolk). Above 0 leaves a hollow centre (an artery's lumen, a Haversian canal) and the first layer is a wall.
- `form`: `"shells"` for concentric layers, `"beds"` for slabs with one corner cut (a retina, or a gut wall of mucosa, submucosa, muscularis and serosa).
- `sweep`: degrees kept, from local +x. 270 opens a quarter. 180 opens half.
- `rays` and `rayTo`: radial sheets, 0 for an artery, an osteon or an egg. They stop at the named layer.
- `pores`: openings on the cut face of a named layer. Vessel pores in earlywood, or osteocytes on a lamella. Count 0 draws none.
- `flows`: an arrow in the open cut at a layer, or at `radius` when `layer` is `""` (blood in a lumen). `way` 1 points up, -1 points down.

For a muscular artery, set `lumen` near 14, `rays` 0, `pores` to `[]`, and list intima, internal elastic lamina, tunica media, external elastic lamina, then tunica adventitia. One flow, `layer:""`, sits in the lumen. For an osteon, use a small lumen, five to eight thin lamellae, no rays, and one pore ring of osteocytes. For an onion, use thick pale scales and a thin dry tunic, with no rays, pores or flows.

```
const slide = insert({kind:"slide"});
insert({kind:"text",parent:slide,textStyle:"title",text:"Each year the cambium adds one ring of wood"});
const form = "shells";
const sweep = 270;
const slice = 26;
const lumen = 0;
const rays = 8;
const rayTo = "Phloem";
const pores = [
  {layer:"Earlywood 3", count:6, radius:0.8},
  {layer:"Earlywood 2", count:4, radius:0.5},
  {layer:"Earlywood 1", count:3, radius:0.42}
];
const flows = [
  {name:"Water up", color:"#d4542a", layer:"Earlywood 3", radius:0, way:1, label:"Water rises in the xylem"},
  {name:"Sugar down", color:"#2f6f4e", layer:"Phloem", radius:0, way:-1, label:""}
];
const layers = [
  {name:"Pith", thickness:8.5, color:"#f3e6c8", label:"Pith"},
  {name:"Earlywood 1", thickness:5, color:"#c9a06c", label:""},
  {name:"Latewood 1", thickness:1.4, color:"#5a3820", label:""},
  {name:"Earlywood 2", thickness:5.2, color:"#d7b07a", label:""},
  {name:"Latewood 2", thickness:1.5, color:"#6b4428", label:""},
  {name:"Earlywood 3", thickness:5.6, color:"#e6c48a", label:"This year's earlywood, with wide vessels"},
  {name:"Latewood 3", thickness:1.6, color:"#7a4e2c", label:""},
  {name:"Cambium", thickness:1.5, color:"#f4e7c3", label:"Cambium adds the next ring"},
  {name:"Phloem", thickness:2.6, color:"#c47858", label:"Phloem carries sugar down the stem"},
  {name:"Cortex", thickness:3.6, color:"#c6a36a", label:""},
  {name:"Cork", thickness:2.4, color:"#5c3a22", label:"Cork protects the stem"}
];
const q = (n) => Math.round(n * 100) / 100;
const parts = [];
const add = (name,material,shape,at=[0,0,0],options={}) =>
  parts.push({name,material,shape,at,...options});
let radius = lumen;
const built = [];
for (const layer of layers) {
  const inner = q(radius);
  radius = q(radius + layer.thickness);
  built.push({...layer, inner, outer:radius});
};
const materials = [
  ...layers.map((layer) => ({name:layer.name, color:layer.color, roughness:0.84})),
  {name:"Pore", color:"#3a2414", roughness:0.55},
  {name:"Ray", color:"#8d7344", roughness:0.8},
  ...flows.map((flow) => ({name:flow.name, color:flow.color, roughness:0.35}))
];
if (form === "beds") {
  const width = 70, depth = 46;
  const total = built.reduce((sum,layer) => sum + layer.thickness, 0);
  let z = -total / 2;
  built.forEach((layer) => {
    const height = Math.max(layer.thickness, 0.6);
    const mid = q(z + height / 2);
    add(layer.name, layer.name, {kind:"boolean", op:"subtract", shapes:[
      {kind:"box", size:[width, depth, q(height)], at:[0, 0, mid]},
      {kind:"box", size:[width * 0.62, depth * 0.62, height + 1.2], at:[width * 0.28, -depth * 0.28, mid]}
    ]});
    z += height;
  });
} else {
  built.forEach((layer) => {
    const shape = layer.inner <= 0
      ? {kind:"cylinder", radius:layer.outer, height:slice, segments:40*2, sweep, bevel:0}
      : {kind:"cylinder", radius:layer.outer, bore:layer.inner, height:slice, segments:40*2, sweep, bevel:0};
    add(layer.name, layer.name, shape);
  });
  const stop = built.find((layer) => layer.name === rayTo) ?? built[built.length - 1];
  const rayInner = built[0].outer;
  if (rays > 0 && stop.outer > rayInner + 1) {
    const length = q(stop.outer - rayInner);
    const mid = q((stop.outer + rayInner) / 2);
    for (let i = 0; i < rays; i++) {
      const angle = q(14 + (sweep - 28) * (rays === 1 ? 0.5 : i / (rays - 1)));
      const a = angle * Math.PI / 180;
      add(i === 0 ? "Ray" : "Ray " + (i + 1), "Ray",
        {kind:"box", size:[length, i === 0 ? 1.3 : 0.4, 0.65], bevel:0},
        [q(mid * Math.cos(a)), q(mid * Math.sin(a)), q(slice / 2 + 0.08)],
        {rotate:[0, 0, angle]});
    }
  }
  pores.forEach((ring) => {
    const host = built.find((layer) => layer.name === ring.layer);
    if (host && ring.count >= 1) {
      const at = q((host.inner + host.outer) / 2);
      for (let i = 0; i < ring.count; i++) {
        const angle = q(20 + (sweep - 40) * (ring.count === 1 ? 0.5 : i / (ring.count - 1)));
        const a = angle * Math.PI / 180;
        add("Pore " + ring.layer + " " + (i + 1), "Pore",
          {kind:"cylinder", radius:ring.radius, height:0.28, segments:16, bevel:0},
          [q(at * Math.cos(a)), q(at * Math.sin(a)), q(slice / 2 + 0.02)]);
      }
    }
  });
};
const open = (sweep + 360) / 2;
flows.forEach((flow, index) => {
  const host = built.find((layer) => layer.name === flow.layer);
  const at = flow.radius > 0 ? flow.radius : host ? (host.inner + host.outer) / 2 : lumen * 0.45;
  const angle = (open + (index - (flows.length - 1) / 2) * 16) * Math.PI / 180;
  const x = q(at * Math.cos(angle)), y = q(at * Math.sin(angle));
  const z0 = q(-slice * 0.28), z1 = q(slice * 0.62);
  add(flow.name, flow.name, {kind:"arrow", radius:0.7, head:4.2,
    points: flow.way < 0 ? [[x, y, z1], [x, y, z0]] : [[x, y, z0], [x, y, z1]]});
});
const pins = [
  ...built.filter((layer) => layer.label).map((layer) => ({on:layer.name, label:layer.label})),
  ...flows.filter((flow) => flow.label).map((flow) => ({on:flow.name, label:flow.label}))
];
if (form === "shells" && rays > 0) pins.push({on:"Ray", label:"Vascular ray"});
const camera = form === "beds" ? {azimuth:48, elevation:26} : {azimuth:-48, elevation:38};
insert({kind:"block",block:"figure",parent:slide,parts,pins,camera,
  studio:{materials, exposure:1.06, ground:0}});
```

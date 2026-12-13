---
name: figure
description: "Run this to draw realistic 3D products, detailed components, machines, cutaways and exploded views."
---

# Figure

## Draw a detailed component

Choose `studio` for realistic 3D. Work from a drawing when dimensions matter and say which details are illustrative. Build the silhouette first, then bores, seams, small bevels and fasteners. Give touching parts different finishes. Keep one unit. Round trig results with `Math.abs(x) < 1e-12 ? 0 : x`. Only technical figures need a lit part.

This radial bearing omits the cage and seals to show the balls.

```
const slide = insert({ kind: "slide" });
const materials = ["steel", "chrome"].map(finish => ({name: finish, finish}));
const race = (name, radius, bore) => ({
  name,
  material: "steel",
  shape: { kind: "cylinder", radius, bore, height: 8, bevel: 0.4, segments: 80 },
});
const bearing = {
  camera: { azimuth: 35, elevation: 42 },
  studio: { materials },
  parts: [
    race("Outer race", 18, 14),
    race("Inner race", 8, 5),
    {
      name: "Balls",
      material: "chrome",
      shape: { kind: "sphere", radius: 3, segments: 32 },
      at: [11, 0, 0],
      repeat: { count: 8, turn: 45 },
    },
  ],
  pins: [
    { on: "Outer race", label: "Outer race" },
    { on: "Balls", label: "Rolling elements" },
  ],
};
const target = insert({ kind: "block", block: "figure", parent: slide, ...bearing });
target
```

- Give each part a unique `name`, a `material` name and a `shape`. Materials need a `name` and a six-digit hex `color` or a `finish` (steel, chrome, aluminum, copper, brass, rubber, plastic, enamel or glass). Tune `color`, `metalness`, `roughness`, `coat` and `transmission` (0 to 1), or `emission` (0 to 8). Only the nearest glass surface shows. Put solid details behind it. Emission brightens the surface without lighting other parts.
- `studio.light` points toward the source [right,down,toward viewer]. Try `exposure` 0.1 to 4 and `ground` 0 to 1 for a soft shadow under the lowest point.
- `grain:{kind:"turned",pitch:0.24,strength:0.45}` adds tool marks. Use `kind:"brushed"` for lines along local x.
- Work in local coordinates, z up. Center a `box` with `size:[w,d,h]` or a `cylinder` with `radius,height` and optional `bore`. Both take `bevel`. A `sphere` takes `radius`, a `torus` takes `radius,tube`. A `lathe` spins a closed `profile` of [z,radius]. A `tube` follows `points` with a `radius`. Use `smooth:false` for straight spans. Round shapes take 8 to 128 `segments`.
- A `loft` joins 2 to 64 oval `sections` at z values rising by at least 0.01. Give [z,rx,ry], [z,rx,ry,cx,cy] or [z,rx,ry,cx,cy,twistDegrees]. Change twist by at most 90° per step. Raise `power` from 2 to 8 for rounded boxes.
- An `extrude` lifts an `outline` of [x,y] by `height`. Keep `holes:[{center:[0,0],radius:3,segments:24},{outline:[[6,0],[8,0],[8,2],[6,2]]}]` apart and inside. Allow 768 points over 64 holes.
- On a cylinder, sphere, torus or lathe, `sweep` keeps 1 to 360 degrees counterclockwise from local +x. For a spring use `{kind:"helix",radius:4,tube:0.35,height:12,turns:10,segments:24}`. Space turns a wire diameter apart.
- Supply other shapes as `{kind:"mesh",vertices:[[x,y,z],...],faces:[[0,1,2],...]}` with optional unit `normals` per vertex.
- Apply `scale`, `rotate` (degrees about x, y, z) and `at` in order. `repeat:{count,turn,center,step}` turns copies about world z through `center` and adds `step`. Count includes the first.
- `highlight` mutes all but one part or group. Stay under 65,536 bytes, with up to 200 parts, 64 materials and 120,000 triangles.

Edit inside one call with the figure id as `target`.

```
const {parts} = get({target}).origin.props;
update({target, props:{parts:parts.map(p => p.name === "Outer race" ? {...p, rotate:[0,0,80], shape:{...p.shape, sweep:270}} : p)}});
```

## Render a product

Start with this glass bottle. Add detail where light catches an edge.

```
const slide = insert({kind:"slide"});
const materials = [{name:"Ice",finish:"glass",color:"#abdfee"},{name:"Gold",finish:"brass"}];
const body = {kind:"loft",power:4,sections:[[0,13,8],[1,14,9],[29,14,9],[33,13,8],[38,5,5],[41,5,5]]};
insert({kind:"block",block:"figure",parent:slide,studio:{materials,ground:0.5},
  camera:{azimuth:65,elevation:18},parts:[
    {name:"Bottle",material:"Ice",shape:body},
    {name:"Cap",material:"Gold",at:[0,0,47],shape:{kind:"cylinder",radius:6,height:12,bevel:0.6}}
  ]});
```

## Draw a technical figure

Draw one real mechanism of 30 to 80 parts, with every part the title names and what supports and drives each moving part.

Use tone `base` for a floor, `structure` for frames, `subject` for the mechanism and `lit` for exactly one working part. Reveal it through a `ghost` wall or lift the lid with a group. Details inherit their solid's tone, except on a lit part where they take `structure`.

Work in millimetres, z up. End shafts flush at housing faces. Space gear centres by the sum of their radii.

- `box` starts at its lowest corner `at` with `size` [x,y,z], `round` plan corners and `bevel` top edge; its top is `at[2] + size[2]`.
- `cylinder` rises from its base centre `at`. A `rod` starts at its end centre and runs along `axis` x or y. A `ball` uses its centre.
- `turned` spins a `profile` of [position,radius] pairs around x, y or z from `at`. Repeat a position to make a step.
- `pipe` follows `points` [x,y,z] with `bend` at least 1.5 times the radius and `collars` on straight legs, ending on a flat face. Only pipe legs tilt.
- Put details `on` a named box, cylinder or rod at its top height. Use `ring` for a circle, `dots` for a grid of `columns` by `rows` with `gap` 1 to 3 and `knurl` for `count` lines around a cylinder or rod.
- `ticks` run along x or y for `length`, spaced by `every`, `mark` long, doubled every `major`. Round ticks point inward from `radius`. A `needle` of given `length` takes a fraction `turn` from minus y toward plus x.
- Show motion with an `arrow` `on` each moving part. Set `move` along or `turn` about an axis (+z, -x, unsigned for both ways), `through` a body or `move` along a pipe (forward or back). Light the arrow that carries the claim.

## Frame and check either drawing

List each `group` in `groups` with the offset `apart` it travels at `pose.apart` 1, in its real direction of removal. Change `pose`, `camera` or `highlight` across slides.

Camera `azimuth` 40 looks from +x+y, 125 from -x+y. `elevation` runs 10 to 80, usually 30, 45 for a dial.

1. Check `findings({ kind: 'block', block: 'figure', ...figure })`.
2. After the cover, insert a slide with the claim in a text with `textStyle: 'title'`. Give the figure no `title` or `box`. It takes as much of the body as is free.
3. Add `pins: [{ on: partName, label }]` for three to seven visible parts.
4. Check `findings({ target: slide })` and `screenshot({ target: slide })`. Verify joints, label targets and the focus of the drawing.

## When it refuses

Each note holds one of these:

- **pass through each other:** two solids share volume. Move one to touch, or split one into the pieces that show around the other. **wrap around each other:** split one where it crosses the other.
- **exactly one part the tone lit:** keep `lit` on the part the slide is about.
- **sits on**, **is a knurl**, **moves with:** `on` names a solid exactly; a knurl needs a cylinder or rod; a detail takes its solid's group, so drop its `group`.
- **which groups does not name:** list the group in `groups`, or drop `group`.
- **are named**, **a name of 1 to 40 letters:** names are unique (Screw 1, Screw 2) and use only the letters the note lists.
- **a list**, **is an object**, **has kind**, **drop**, **is a number from**, **a whole number**, **is three numbers**, **tone is**, **axis is**, **camera**, **pose**: use the shape and values the note names.
- **at most**, **holds**, **takes too long to draw:** fewer parts or details, shorter names, or two figures.

## A worked example

A bench gear train, 30 parts and two arrows: a crank turns a 12-tooth pinion driving a 36-tooth wheel. Three quarters of a crank turn moves the wheel's needle a quarter.

```
const slide = insert({ kind: 'slide' });
const part = (name, kind, tone, more) => ({ name, kind, tone, ...more });
const cyl = (name, tone, at, radius, height, more) => part(name, 'cylinder', tone, { at, radius, height, ...more });
const box = (name, tone, at, size, more) => part(name, 'box', tone, { at, size, ...more });
const gears = { group: 'gears' };
const top = { group: 'bridge' };
insert({ parent: slide, kind: 'text', textStyle: 'title', text: 'Three turns of the crank make one turn of the wheel' });
const figure = {
  camera: { azimuth: 125, elevation: 32 },
  groups: [
    { name: 'gears', apart: [0, 0, 40] },
    { name: 'bridge', apart: [0, 0, 90] },
  ],
  parts: [
    cyl('Input pad', 'structure', [-36, 0, 0], 8, 4),
    cyl('Output pad', 'structure', [12, 0, 0], 10, 4),
    cyl('Input shaft low', 'structure', [-36, 0, 4], 3, 10, gears),
    cyl('Output shaft low', 'structure', [12, 0, 4], 3, 10, gears),
    cyl('Pinion', 'subject', [-36, 0, 14], 12, 8, gears),
    part('Pinion teeth', 'knurl', 'structure', { on: 'Pinion', count: 12 }),
    cyl('Wheel', 'lit', [12, 0, 14], 36, 6, gears),
    part('Wheel teeth', 'knurl', 'structure', { on: 'Wheel', count: 36 }),
    cyl('Pinion collar', 'structure', [-36, 0, 22], 6, 3, gears),
    cyl('Wheel collar', 'structure', [12, 0, 20], 8, 3, gears),
    cyl('Input shaft high', 'structure', [-36, 0, 25], 3, 15, gears),
    cyl('Output shaft high', 'structure', [12, 0, 23], 3, 17, gears),
    ...[-62, 62].flatMap((x, i) => [
      cyl(`Post collar ${i + 1}`, 'structure', [x, 0, 0], 6, 3),
      cyl(`Post ${i + 1}`, 'structure', [x, 0, 3], 4, 37),
      cyl(`Bridge screw ${i + 1}`, 'structure', [x, 0, 46], 2.5, 1.5, top),
    ]),
    box('Bridge', 'structure', [-70, -10, 40], [140, 20, 6], { round: 3, bevel: 1, ...top }),
    cyl('Input dial', 'structure', [-36, 0, 46], 10, 2, top),
    part('Input scale', 'ticks', 'structure', { on: 'Input dial', at: [-36, 0, 48], axis: 'round', radius: 9.5, count: 12, major: 3, mark: 1.2 }),
    cyl('Input stub', 'structure', [-36, 0, 48], 3, 4, top),
    box('Crank arm', 'subject', [-40, -4, 52], [8, 34, 4], { round: 2, bevel: 0.6, ...top }),
    cyl('Crank cap', 'subject', [-36, 0, 56], 5, 2, top),
    cyl('Crank handle', 'subject', [-36, 26, 56], 3.5, 14, top),
    part('Handle grip', 'knurl', 'structure', { on: 'Crank handle', count: 24 }),
    cyl('Output stub', 'structure', [12, 0, 46], 3, 4, top),
    cyl('Output dial', 'subject', [12, 0, 50], 18, 3, top),
    part('Output scale', 'ticks', 'structure', { on: 'Output dial', at: [12, 0, 53], axis: 'round', radius: 17, count: 36, major: 9, mark: 1.5 }),
    part('Output needle', 'needle', 'structure', { on: 'Output dial', at: [12, 0, 53], length: 14, turn: 0.25 }),
    part('Crank turn', 'arrow', 'subject', { on: 'Crank cap', turn: '-z' }),
    part('Wheel turn', 'arrow', 'lit', { on: 'Output dial', turn: '+z' }),
  ],
  pins: [
    { on: 'Wheel', label: 'Wheel, 36 teeth' },
    { on: 'Pinion', label: 'Pinion, 12 teeth' },
    { on: 'Crank arm', label: 'Crank' },
  ],
};
findings({ kind: 'block', block: 'figure', ...figure });
insert({ kind: 'block', block: 'figure', parent: slide, ...figure })
```

The craft follows the open-source anatomy agent skill (MIT, github.com/wheresryan22/anatomy), retold in our own words.

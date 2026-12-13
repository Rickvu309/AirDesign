---
name: figure
description: "Run this to draw realistic 3D products, detailed components, machines, cutaways and exploded views."
---

# Figure

## Draw a detailed component

Choose `studio` for realistic 3D. Work from a drawing when dimensions matter. Say which details are illustrative. Model the silhouette first, then bores, seams, small bevels and fasteners. Use contrasting finishes for adjacent parts. Keep dimensions in one unit. Round trig results near zero with `Math.abs(x) < 1e-12 ? 0 : x`. You can rotate, edit and separate parts later. Only technical figures require a lit part.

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

- Give each part a distinct `name`, a `material` name and a `shape`. Give each material a `name` and a `finish` (steel, chrome, aluminum, copper, brass, rubber, plastic or enamel) or a six-digit hex `color`. Override any finish with `color`, `metalness`, `roughness`, `coat` (clearcoat) from 0 to 1, or `emission` from 0 to 8. Try {name:"Shell",finish:"enamel",color:"#154469",coat:0.7}. Light points toward the source in screen coordinates [right, down, toward viewer]. Exposure ranges from 0.1 to 4.
- Add `grain:{kind:"turned",pitch:0.24,strength:0.45}` to a material for concentric tool marks, or `kind:"brushed"` for lines along local x. Pitch is in model units. Use a strength from 0 to 1.
- Shapes use local coordinates with z up. A `box` takes `size:[width,depth,height]` and optional `bevel`. A `cylinder` takes `radius,height` and optional inner radius `bore` and `bevel`. Both start centered. A `sphere` takes `radius`. A `torus` takes centerline `radius` and cross-section radius `tube`.
- Revolve a closed `lathe` profile of `[z,radius]` pairs around z for a stepped hollow flange. Use `extrude` with a simple `outline` of [x,y] pairs and `height` for a tooth or bracket. Route a `tube` through `points` of [x,y,z] with a `radius`. Set `smooth:false` for an exact polyline. On round shapes use `segments` from 8 to 128. Save high counts for visible curves.
- Cut real holes in an extrude with `holes:[{center:[0,0],radius:3,segments:24},{outline:[[6,0],[8,0],[8,2],[6,2]]}]`. Keep them separate, fully inside and clear of the rim. Allow 768 points across up to 64 holes (16 circles at the default 48 segments).
- For a closed cutaway, set `sweep:270` on a cylinder, sphere, torus or lathe. Keep 1 to 360 degrees counterclockwise from local +x. Rotate the part so the opening faces the camera. Wind a spring with `{kind:"helix",radius:4,tube:0.35,height:12,turns:10,segments:24}`. Height is the centerline rise along z. Space turns at least one wire diameter apart. Up to 64 turns and 8 to 128 segments per turn cost 32 triangles per segment plus 32 per helix.
- Supply any other shape as `{kind:"mesh",vertices:[[x,y,z],...],faces:[[0,1,2],...]}` with zero-based triangle indices. Supply one unit vector per vertex in `normals` for smooth shading.
- Each part can take `scale`, then `rotate` in degrees around x, y, z in order, then `at` for translation. All are triples. Use `repeat:{count,turn,center,step}` to rotate each successive copy by `turn` degrees around world z through `center`, then add `step` per copy. Count includes the first. Center and step default to [0,0,0].
- Use `highlight` to mute all but one part or group. Keep within 200 part entries, 64 materials, 65,535 bytes of block props and 120,000 triangles including copies.

Edit inside one call with the figure id as `target`.

```
const {parts} = get({target}).origin.props;
update({target, props:{parts:parts.map(p => p.name === "Outer race" ? {...p, rotate:[0,0,80], shape:{...p.shape, sweep:270}} : p)}});
```

## Draw a technical figure

Draw one real mechanism with 30 to 80 parts. Include every part the title mentions. Show what supports and drives each moving part.

Use tone `base` for a floor, `structure` for frames, `subject` for the mechanism and `lit` for exactly one working part. Reveal it through a `ghost` wall or lift the lid with a group. Details inherit their solid's tone, except on a lit part where they take `structure`.

Work in millimetres with z up. End shaft segments flush at housing faces. Space gear centres by the sum of their radii.

- `box` starts at its lowest corner `at` with `size` [x,y,z]. Use `round` for plan corners and `bevel` for the top edge. Its top is at `at[2] + size[2]`.
- `cylinder` rises from its base centre `at`. A `rod` starts at its end centre and runs along `axis` x or y. A `ball` uses its centre.
- `turned` spins a `profile` of [position,radius] pairs around x, y or z from `at`. Repeat a position to make a step.
- `pipe` follows `points` [x,y,z]. Use `bend` at least 1.5 times the radius and `collars` on straight legs. End on a flat face. Only pipe legs can tilt.
- Put details `on` a named box, cylinder or rod at its top height. Use `ring` for a circle, `dots` for a grid of `columns` by `rows` with `gap` 1 to 3 and `knurl` for `count` lines around a cylinder or rod.
- Use `ticks` along x or y for `length`. Set spacing with `every`, mark length with `mark` and the interval between double marks with `major`. Round ticks point inward from `radius`. A `needle` of given `length` takes a fraction `turn` from minus y toward plus x.
- Show motion with an `arrow` `on` each moving part. Set `move` along or `turn` about an axis (+z, -x, unsigned for both ways), `through` a body or `move` along a pipe (forward or back). Light the arrow that carries the claim.

## Frame and check either drawing

List each `group` in `groups` with the offset `apart` it travels at `pose.apart` 1. Use the actual direction of removal. Change `pose`, `camera` or `highlight` for successive slides.

Camera `azimuth` 40 looks from plus x and plus y, 125 from minus x and plus y. Use `elevation` 10 to 80 degrees, usually 30. Use 45 to see a dial from above.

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

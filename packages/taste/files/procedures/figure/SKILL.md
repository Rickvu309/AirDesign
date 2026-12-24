---
name: figure
description: "Run this to draw realistic 3D products, detailed components, machines, cutaways and exploded views."
---

# Figure

For realistic 3D (products, components, materials and light), read `airdesign_read_skill({ name: "studio" })`. This page draws technical figures and frames, checks and fixes both.

To bring a model file in, `importModel({ data, up?, bytes? })` turns a base64 .glb, .gltf, .stl or .obj file into `{ studio, parts, notes }` to spread into a figure. `notes` say what was scaled, merged or simplified. `up:"z"` reads a Z-up file and `bytes` (4,000 to 60,000) caps its size. The script holds about 75 KB of the file. A placed model is stored once with the deck and its parts name it as `stored`, so copy a figure's `parts` to put the same model on other slides.

## Draw a technical figure

Draw one real mechanism of 30 to 80 parts, with every part the title names and what supports and drives each moving part.

Use tone `base` for a floor, `structure` for frames, `subject` for the mechanism and `lit` for exactly one working part. Reveal it through a `ghost` wall or lift the lid with a group. Details inherit their solid's tone, except on a lit part where they take `structure`.

Work in millimetres in the studio's right-handed world with z up. End shafts flush at housing faces. Space gear centres by the sum of their radii.

- `box` starts at its lowest corner `at` with `size` [x,y,z], `round` plan corners and `bevel` top edge; its top is `at[2] + size[2]`.
- `cylinder` rises from its base centre `at`. A `rod` starts at its end centre and runs along `axis` x or y. A `ball` uses its centre.
- `turned` spins a `profile` of [position,radius] pairs around x, y or z from `at`. Repeat a position to make a step.
- `pipe` follows `points` [x,y,z] with `bend` at least 1.5 times the radius and `collars` on straight legs, ending on a flat face. Only pipe legs tilt.
- Put details `on` a named box, cylinder or rod at its top height. Use `ring` for a circle, `dots` for a grid of `columns` by `rows` with `gap` 1 to 3 and `knurl` for `count` lines around a cylinder or rod.
- `ticks` run along x or y for `length`, spaced by `every`, `mark` long, doubled every `major`. Round ticks point inward from `radius`. A `needle` of given `length` takes a fraction `turn` clockwise from minus y, seen from above.
- Show motion with an `arrow` `on` each moving part. Set `move` along or `turn` about an axis (+z, -x, unsigned for both ways), `through` a body or `move` along a pipe (forward or back). Light the arrow that carries the claim.

## Frame and check either drawing

List each `group` in `groups` with the offset `apart` it travels at `pose.apart` 1, in its real direction of removal. Change `pose`, `camera` or `highlight` across slides.

Camera `azimuth` 40 looks from +x+y, 125 from -x+y. `elevation` runs 0 to 90, usually 30, 45 for a dial: 0 is a true elevation, 90 a true plan. A studio camera also takes `lens` 12 to 400 mm, `target` part, `zoom` 0.1 to 10, `aperture` 1 to 32, `focus` part or distance, and `eye` to stand inside a room.

1. Check `findings({ kind: 'block', block: 'figure', ...figure })`.
{{deck}}
2. After the cover, insert a slide with the claim in a text with `textStyle: 'title'`. Give the figure no `title` or `box`. It takes as much of the body as is free.
{{page}}
2. Place it on the page you have, `get().slides[0]`: where a recipe inserts a slide or a title, leave both out. Give it a `box` no wider than the page. Its picture fits every part inside that box, so a long cord makes the product small. `target` fills the box with one part and `zoom` crops to a hard edge: to bleed off the page, offset the whole box inside a page-size frame with `clip: true` and a fill.
   A hero is one solid body: run its core through ribs, grooves and seams in the same material, so the page never shows between them and the halves never look cut apart.
   A page shows the product larger than a slide does, so its outline must stay smooth. Give a curved `loft` `smooth: true` and 128 `segments`: its body then curves through its `sections`, so give one where each curve starts, peaks and ends, and two close together where an edge stays crisp. Round both of its ends with five sections that shrink to a point along a quarter circle: an end left wide is a flat, bare cap. A curved `lathe` takes 30 or more points along each curve of its `profile`, computed in a loop from a smooth curve: a dome spun from a few points shows flat facets. Paint comes out lighter than its colour, most of all when glossy: for a dark product start much darker and compare the render with the words asked for. End every arm or tube inside the ball or knuckle that joins it, so no cut end shows. Seat a lamp, a button or a port inside the body, not beside it, and give a standing product a `ground` shadow.
   A large picture on a poster can raise `low-resolution`: a smaller box clears it.
{{end}}
{{deck}}
3. Add `pins: [{ on: partName, label }]` for three to seven visible parts.
{{page}}
3. Add `pins` only when naming the parts is the message. On a poster, write those labels as your own text, since a pin's words stay small.
{{end}}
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

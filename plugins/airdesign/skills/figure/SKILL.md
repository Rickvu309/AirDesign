---
name: figure
description: "Run when a slide explains how something works: draw a real machine in 3D with the `figure` block, so the reader learns the idea by recognising the object."
---

# Figure

## Draw a detailed component

Use `studio` for a product view with true colors, polished edges, recesses, intersecting surfaces and shadows. Keep dimensions in one unit. The block keeps the scene so you can edit parts, rotate it and pull groups apart. The slide holds a transparent image with separate text and leaders. The technical drawing rules below, including one lit part, apply when you omit `studio`.

Here is an open radial bearing. Both races have through holes. Eight balls run between the races. The cage and seals are omitted to show the path.

```js
const slide = insert({ kind: "slide" })
const steel = { name: "Steel", color: "#B4C1CD", metalness: 0.93, roughness: 0.28 }
const chrome = { name: "Chrome", color: "#E6E9EF", metalness: 1, roughness: 0.12 }
const race = (name, radius, bore) => ({
  name,
  material: "Steel",
  shape: { kind: "cylinder", radius, bore, height: 8, bevel: 0.4, segments: 80 },
})
const bearing = {
  camera: { azimuth: 35, elevation: 42 },
  studio: { materials: [steel, chrome], light: [-0.5, -0.8, 0.65], exposure: 1 },
  parts: [
    race("Outer race", 18, 14),
    race("Inner race", 8, 5),
    {
      name: "Balls",
      material: "Chrome",
      shape: { kind: "sphere", radius: 3, segments: 32 },
      at: [11, 0, 0],
      repeat: { count: 8, turn: 45 },
    },
  ],
  pins: [
    { on: "Outer race", label: "Outer race" },
    { on: "Balls", label: "Rolling elements" },
  ],
}
insert({ kind: "block", block: "figure", parent: slide, ...bearing })
```

- Give each part a distinct `name`, a `material` name and a `shape`. The material takes a six-digit hex `color`, optional `metalness` and `roughness` from 0 to 1 and `emission` from 0 to 8. Low roughness gives sharp reflections. Light points toward the source in screen coordinates [right, down, toward viewer]. Exposure ranges from 0.1 to 4.
- Shapes use local coordinates with z up. A `box` takes `size:[width,depth,height]` and optional `bevel`. A `cylinder` takes `radius,height` and optional inner radius `bore` and `bevel`. Both start centered. A `sphere` takes `radius`. A `torus` takes centerline `radius` and cross-section radius `tube`.
- Revolve a closed `lathe` profile of `[z,radius]` pairs around z for a stepped hollow flange. Use `extrude` with a simple `outline` of [x,y] pairs and `height` for a tooth or bracket. Route a `tube` through `points` of [x,y,z] with a `radius`. Set `smooth:false` for an exact polyline. On round shapes use `segments` from 8 to 128. Save high counts for visible curves.
- Supply any other shape as `{kind:"mesh",vertices:[[x,y,z],...],faces:[[0,1,2],...]}` with zero-based triangle indices. Supply one unit vector per vertex in `normals` for smooth shading.
- Each part can take `scale`, then `rotate` in degrees around x, y, z in order, then `at` for translation. All are triples. Use `repeat:{count,turn,center,step}` to rotate each successive copy by `turn` degrees around world z through `center`, then add `step` per copy. Count includes the first. Center and step default to [0,0,0].
- Use the same camera, pins, groups, pose and highlight as a technical drawing. A highlight keeps the chosen material and mutes other parts. Check the resulting view for hidden labels and correct fit. Keep within 200 part entries, 64 materials, 65,535 bytes of block props and 120,000 triangles including copies.

## The one idea

**The object is the explanation.** Invent a real machine whose working is the idea, built from many small parts, and light the one part to watch.

- A queue that hands each job to the next free worker: a ticket roll on a dispenser in front of three service counters.
- A circuit breaker that stops calls after failures: a breaker box whose lever trips and stays down until reset.

## Size it

A figure is one mechanism in 30 to 80 parts, details included; up to about 120 when the machine has them. Under 30, add the missing real parts. For a vehicle, building or plant, draw the one assembly that carries the idea.

## Truth first

Before any geometry, write the real numbers: sizes, counts, ratios, limits, readings. Every number shown is true: tooth counts as knurl counts, a scale as tick counts, a reading as a needle's `turn`, parts in proportion.

Next, check how it works, and change the object until each holds:

- Each part the title names is drawn and named for it: "the wheel" needs a part named Wheel.
- Each moving part touches what drives it, what it drives and what holds it: a car hangs from a rope over its sheave, a rod ends on its crank pin, pads face the rotor they squeeze, a dial moves the part it sets.
- The lit part is the one the title is about.
- The working part shows. Inside a body, give the wall in front the tone `ghost`, drawn as its outline; under a lid, put the lid in a group and set `pose.apart`; behind another part, turn the camera.
- Each motion shows: an `arrow` on every moving part and every pipe that carries something. The motion the title claims gets a `lit` arrow on the working part itself, not only on the pipes in and out.

## Parts list before geometry

Grouped, each part resting on another: the structure (posts, rails, frames, bridges), the mechanism (what moves and what carries it), the controls (knobs, cranks, a dial with ticks and a needle), and the one `lit` part the slide is about.

No base plate, feet or ruler: a textbook draws the machine alone, standing on the ground.

## The world

About one unit per millimetre of the real thing. x and y lie on the floor, z points up, and the ground is z 0.

- `box`: `at` is its lowest corner; `size` is [x, y, z]; `round` rounds its plan corners, `bevel` its top edge. Boxes never turn: build a slope or a spoke from small steps or ticks.
- `cylinder`: always upright; `at` is the centre of its base.
- `rod`: lies along `axis` x or y; `at` is the centre of its starting end. A short rod with a large radius is a wheel or pulley.
- `turned`: a solid spun round `axis` x, y or z from `at`; `profile` is [position, radius] pairs from end to end, and two pairs at one position make a step: a pulley, flange, knob, bell or barrel. `ball`: `at` is its centre. `pipe`: `points` [x, y, z] along its centre line, `radius`, `bend` at least 1.5 times the radius, `collars` only on straight legs. End a pipe on a flat face.
- Details lie flat on the top of the box, cylinder or rod named by `on`, at height `at[2]`; nothing is drawn on a side. `ticks` along x or y: from `at` for `length`, a mark `every` units, `mark` long toward plus y (or plus x), negative for the other side, every `major`th mark doubled. `ticks` round: `count` marks pointing in from `radius` around `at`. `knurl`: `count` lines round a cylinder or rod. `ring`: a circle. `dots`: `columns` by `rows` from `at`, `gap` between, dot size grows with `gap`, so keep it 1 to 3. `needle`: from `at`, `length` long, `turn` of a full turn from minus y toward plus x.
- `arrow` sits `on` a part and moves with it: `move` along, or `turn` round its centre, an axis (`+z`, `-x`; no sign for both ways); `move` along a pipe (`forward` from its first point, `back`); `through` a body (`+x`). Tone `lit` draws it blue; a pin may name it.

Parts that come off together share a `group`. List each group once in `groups` with `apart`, the offset it travels when `pose.apart` is 1, the real way it comes off. Details follow their solid.

## The camera

`azimuth` puts the reader at (cos azimuth, sin azimuth) on the floor: 40 from plus x and plus y, 125 from minus x and plus y. `elevation` is 10 to 80; 30 suits most machines, 40 to 50 looks into something open or onto a dial.

## Craft rules

- **Solids, never wireframes.** Give parts real thickness; only strips and plates on a face are under 1 unit.
- **The tone ladder.** `base` for a floor or wall the machine is fixed to, `structure` for posts, rails and frames, `subject` for the mechanism, `lit` for exactly one part, big enough to find at a glance. A detail is never `lit`: it takes `structure` on the lit part, else its solid's tone.
- **Small, precise detail that belongs to a part.** Screws at corners, collars under posts, knurls where a hand turns, a dial where a value is read. A bare face is unfinished.
- **Every line ends on something.** Ticks live on a dial or a scale the machine has. Words go in `pins`.
- **Parts meet flush, never sunk in.** Compute each position from the part it rests on, never by eye: a box's top is `at[2] + size[2]`, a cylinder's `at[2] + height`. Two walls of a tray run full length and the other two fit between them; a pipe starts at the face it meets. Meshing gears are cylinders whose centres sit the sum of their radii from each other. A shaft through a housing is the pieces that show; a plate with a hole is four plates around what passes. Nothing wraps a round part: a collar or washer stacks above or below it, and a ring, spring or sleeve takes the rod's place over its length.

## Limits of technical drawings

Nothing tilts but a pipe's legs. No hollow parts: a tray or tank is a floor and four walls. No coil springs: a spring is thin stacked cylinders. Show steps as slides of one figure with a new `pose`, `camera` or `highlight`.

## Place it and check it

1. `findings({ kind: 'block', block: 'figure', ...figure })` tries it apart and names any refusal.
2. A new deck's first slide is its cover: put the figure on a new slide whose title, a text with `textStyle: 'title'`, holds the claim. Give the figure no `title` or `box`: it takes as much of the body as is free.
3. Name three to seven parts the reader must find with `pins: [{ on: a part's name, label }]`; a hidden part gets no label.
4. Read `findings({ target: slide })` and look at `screenshot({ target: slide })`: is it a real, solid object with one lit part?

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

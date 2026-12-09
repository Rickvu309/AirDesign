---
name: figure
description: "Run when a slide explains how something works: draw a real machine in 3D with the `figure` block, so the reader learns the idea by recognising the object."
---

# Figure

## The one idea

**The object is the explanation.** Invent a real machine whose working is the idea, built from many small parts, and light the one part to watch.

- A queue that hands each job to the next free worker: a ticket roll on a dispenser in front of three service counters.
- A database index: a card catalogue drawer with lettered divider tabs.
- A circuit breaker that stops calls after failures: a breaker box whose lever trips and stays down until reset.
- Backpressure: a water tower whose float valve shuts the inlet when the tank is full.
- A hash that sends each key to one bucket: a mail sorting rack with numbered pigeonholes.

## Size it

A figure is one mechanism in 40 to 80 parts, details included; up to about 120 when the machine really has them. Under 40, add the missing real parts. For a vehicle, building or plant, draw the one assembly that carries the idea.

## Truth first

Before any geometry, write the real numbers: sizes, counts, ratios, limits, readings. Every number shown is true: tooth counts as knurl counts, a scale as tick counts, a reading as a needle's `turn`, parts in proportion.

## Parts list before geometry

Grouped, each part resting on another:

- **Base:** plate, four feet, corner screws, a ruler strip with ticks, a label plate with two screws.
- **Structure:** posts, rails, frames, bridges, end stops, a collar under each post.
- **Mechanism:** what moves and what carries it: shafts, gears, carriages, levers.
- **Controls:** knobs, cranks and handles with knurls, a dial with ticks and a needle.
- **The subject:** the one part the slide is about. It alone is `lit`.

Size the base to the machine: an empty plate shrinks it.

Say in a sentence what moves and what it means, or pick another object.

## The world

About one unit per millimetre of the real thing. x and y lie on the floor, z points up, and the base's top is z 0, with feet below it.

- `box`: `at` is its lowest corner; `size` is [x, y, z]; `round` rounds its plan corners, `bevel` its top edge. Boxes never turn: build a slope or a spoke from small steps or ticks.
- `cylinder`: always upright; `at` is the centre of its base.
- `rod`: lies along `axis` x or y; `at` is the centre of its starting end. A short rod with a large radius is a wheel or pulley.
- `turned`: a solid spun round `axis` x, y or z from `at`; `profile` is [position, radius] pairs from end to end, and two pairs at one position make a step: a pulley, flange, knob, bell or barrel. `ball`: `at` is its centre. `pipe`: `points` [x, y, z] along its centre line, `radius`, `bend` at least 1.5 times the radius, `collars` only on straight legs. End a pipe on a flat face, never inside a round body.
- Details lie flat on the top of the box, cylinder or rod named by `on`, at height `at[2]`; nothing is drawn on a side. `ticks` along x or y: from `at` for `length`, a mark `every` units, `mark` long toward plus y (or plus x), negative for the other side, every `major`th mark doubled. `ticks` round: `count` marks pointing in from `radius` around `at`. `knurl`: `count` lines round a cylinder or rod. `ring`: a circle. `dots`: `columns` by `rows` from `at`, `gap` between, dot size grows with `gap`, so keep it 1 to 3. `needle`: from `at`, `length` long, `turn` of a full turn from minus y toward plus x.

Parts that come off together share a `group`. List each group once in `groups` with `apart`, the offset it travels when `pose.apart` is 1, the real way it comes off. Details follow their solid.

## The camera

`azimuth` puts the reader at (cos azimuth, sin azimuth) on the floor: 40 from plus x and plus y, 125 from minus x and plus y. `elevation` is 10 to 80; 30 suits most machines, 40 to 50 looks into something open or onto a dial. Face the mechanism toward the reader; if walls hide the lit part, raise the elevation or try another azimuth.

## Craft rules

- **Solids, never wireframes.** Give parts real thickness; only strips and plates on a face are under 1 unit.
- **The tone ladder.** `base` for the plate, feet and floor, `structure` for posts, rails and frames, `subject` for the mechanism, `lit` for exactly one part, big enough to find at a glance. A detail is never `lit`: it takes `structure` on the lit part, else its solid's tone.
- **Small, precise detail that belongs to a part.** Screws at corners, collars under posts, knurls where a hand turns, a dial where a value is read. A bare face is unfinished.
- **Every line ends on something.** Ticks live on a ruler strip or a dial, never on a bare plate. No arrows, leader lines or labels in the drawing: words go in the title, subtitle or text beside the block.
- **Parts meet flush, never sunk in.** Compute each position from the part it rests on, never by eye: a box's top is `at[2] + size[2]`, a cylinder's `at[2] + height`. Two walls of a tray run full length and the other two fit between them; a pipe starts at the face it meets. Meshing gears are cylinders whose centres sit the sum of their radii from each other. A shaft through a housing is the pieces that show; a plate with a hole is four plates around what passes. Nothing wraps a round part: a collar or washer stacks above or below it, and a ring, spring or sleeve takes the rod's place over its length.

## What the block cannot do yet

Nothing tilts but a pipe's legs: turned parts run along x, y or z, cylinders stand upright, rods lie along x or y. No hollow parts: a tray or tank is a floor and four walls. No coil springs: a spring is thin stacked cylinders. No motion: show steps as slides with a new `pose`, `turn` or lit part. No cutaways: leave out the wall in front of the mechanism.

## Place it and check it

1. Count the parts: under 40 is a sketch, so add the base set and a collar under every post. `findings({ kind: 'block', block: 'figure', ...figure })` tries it apart and names any refusal.
2. A new deck's first slide is its title slide: insert a new slide for the figure, with one-line `title` and `subtitle` (left out, it shows its sample's words).
3. Read `findings({ target: slide })` and look at `screenshot({ target: slide })`: is it at once a real object, solid, with one lit part?
4. Look closer: draw only the lit part's assembly on a scratch slide, screenshot it, remove the slide, and add real parts wherever a region is bare.

## When it refuses

Each note holds one of these:

- **pass through each other:** two solids share volume. Move one to touch, or split one into the pieces that show around the other. **wrap around each other:** split one where it crosses the other.
- **exactly one part the tone lit:** keep `lit` on the part the slide is about.
- **sits on**, **is a knurl**, **moves with:** `on` names a solid exactly; a knurl needs a cylinder or rod; a detail takes its solid's group, so drop its `group`.
- **which groups does not name:** list the group in `groups`, or drop `group`.
- **are named**, **a name of 1 to 40 letters:** names are unique (Screw 1, Screw 2) and use letters, digits, spaces and `. , ' ( ) / # & + : -`.
- **a list**, **is an object**, **has kind**, **drop**, **is a number from**, **a whole number**, **is three numbers**, **tone is**, **axis is**, **camera**, **pose**: use the shape and values the note names.
- **at most**, **holds**, **takes too long to draw:** fewer parts or details, shorter names, or two figures.
- **of height:** it needs too much height for its room: give the block a narrower `box` beside the text, or its own slide with one-line title and subtitle.

## A worked example

A bench gear train, 44 parts: a crank turns a 12-tooth pinion driving a 36-tooth wheel. Three quarters of a crank turn moves the wheel's needle a quarter.

```
const slide = insert({ kind: 'slide' });
const part = (name, kind, tone, more) => ({ name, kind, tone, ...more });
const cyl = (name, tone, at, radius, height, more) => part(name, 'cylinder', tone, { at, radius, height, ...more });
const box = (name, tone, at, size, more) => part(name, 'box', tone, { at, size, ...more });
const gears = { group: 'gears' };
const top = { group: 'bridge' };
const corners = (dx, dy) => [
  [-dx, -dy],
  [dx, -dy],
  [-dx, dy],
  [dx, dy],
];
const figure = {
  title: 'Three turns of the crank make one turn of the wheel',
  subtitle: 'A 12-tooth pinion drives a 36-tooth wheel: a third of the speed, three times the force',
  camera: { azimuth: 125, elevation: 32 },
  groups: [
    { name: 'gears', apart: [0, 0, 40] },
    { name: 'bridge', apart: [0, 0, 90] },
  ],
  parts: [
    box('Base plate', 'base', [-90, -50, -8], [180, 100, 8], { round: 6, bevel: 1.5 }),
    ...corners(78, 38).map(([x, y], i) => cyl(`Foot ${i + 1}`, 'base', [x, y, -12], 6, 4)),
    ...corners(82, 42).map(([x, y], i) => cyl(`Corner screw ${i + 1}`, 'base', [x, y, 0], 2.5, 1)),
    box('Ruler strip', 'base', [-74, 38, 0], [100, 6, 0.8], { round: 1 }),
    part('Ruler ticks', 'ticks', 'base', {
      on: 'Ruler strip',
      at: [-72, 44, 0.8],
      axis: 'x',
      length: 96,
      every: 4,
      major: 5,
      mark: -1.5,
    }),
    box('Label plate', 'base', [36, 36, 0], [36, 10, 0.8], { round: 1 }),
    ...[39, 69].map((x, i) => cyl(`Label screw ${i + 1}`, 'base', [x, 41, 0.8], 1.2, 0.5)),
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
    part('Input scale', 'ticks', 'structure', {
      on: 'Input dial',
      at: [-36, 0, 48],
      axis: 'round',
      radius: 9.5,
      count: 12,
      major: 3,
      mark: 1.2,
    }),
    cyl('Input stub', 'structure', [-36, 0, 48], 3, 4, top),
    box('Crank arm', 'subject', [-40, -4, 52], [8, 34, 4], { round: 2, bevel: 0.6, ...top }),
    cyl('Crank cap', 'subject', [-36, 0, 56], 5, 2, top),
    cyl('Crank handle', 'subject', [-36, 26, 56], 3.5, 14, top),
    part('Handle grip', 'knurl', 'structure', { on: 'Crank handle', count: 24 }),
    cyl('Output stub', 'structure', [12, 0, 46], 3, 4, top),
    cyl('Output dial', 'subject', [12, 0, 50], 18, 3, top),
    part('Output scale', 'ticks', 'structure', {
      on: 'Output dial',
      at: [12, 0, 53],
      axis: 'round',
      radius: 17,
      count: 36,
      major: 9,
      mark: 1.5,
    }),
    part('Output needle', 'needle', 'structure', { on: 'Output dial', at: [12, 0, 53], length: 14, turn: 0.25 }),
  ],
};
findings({ kind: 'block', block: 'figure', ...figure });
insert({ kind: 'block', block: 'figure', parent: slide, ...figure })
```

The craft follows the open-source anatomy agent skill (MIT, github.com/wheresryan22/anatomy), retold in our own words.

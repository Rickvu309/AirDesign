---
name: illustrate
description: "Run before you draw a picture with `draw`: an illustration of a person, hand, animal, object, character, mascot or scene, a custom illustrated icon set, an illustrated map or a science plate. How to plan, build, light and check it, and eight looks to choose from."
---

# Illustrate

A drawing is finished in passes, not in one script. Spend one call on each pass and look after each. Do not hand in the first idea most reach for: the subject centred and facing us, flat teal and orange, a plain circle behind.

Never draw a hand, face, figure or animal head from memory. Copy the worked SVG in `illustrate-hands`, `illustrate-people` or `illustrate-animals`, then re-pose and recolour it.

## 1. Decide, before any path

Write these six lines first:

- **Moment**: what is happening, and the detail that tells it. A fox listening, one ear turned, beats a fox sitting.
- **View**: from where we look and what the edge crops. Three-quarter, low, close or from above gives form.
- **Look**: one from the list below, chosen for this subject and this deck.
- **Light**: one source, its direction and colour, and the colour of its shadows, never black or grey.
- **Palette**: five to seven colours in a ramp from dark to light, one of them saved for the focus. Shadows and lights are colours of the ramp, not black or white laid over at an opacity.
- **Build**: the parts from back to front, what each is attached to, and its key measures as numbers.

## 2. Block in

Draw only the big shapes, each part a `<g id>`, in three depths: near, subject, far. Take `screenshot({ target, width: 480 })`. Someone must be able to name the subject and its action from the outline alone. Fix proportion, pose and crop now.

## 3. Give it form

For each solid, in this order, the first four in a `<g clip-path>` cut to its own outline:

1. The shadow side as one designed shape that follows the form, not a copy of the outline moved sideways.
2. The turn between light and shadow: soft on round forms, with a blur `filter` on the shadow shape, a hard edge on corners and cast shadows.
3. Light bounced back into the shadow near the edge, a little lighter and warmer or cooler than the shadow.
4. The highlight, small, on wet, metal, glass and glazed things only.
5. Where it touches something: a thin, dark, tight contact shadow, then a wider, blurred cast shadow lying along the surface, away from the light.

Far things lose contrast and move towards the colour of the air.

## 4. Detail where the eye goes

Put nine tenths of the detail in the focus. Repeat leaves, windows and waves in three sizes with uneven gaps, thinning out towards the edges. Fur, grass and hair are a few large clumps with broken edges. Let lines swell in shadow and thin in light, as filled shapes or `points` with widths.

## 5. Look closely and repair

Take `screenshot({ target: art.parts.<part>, zoom: true })` of the face, each hand, and each place where two parts meet or something is held. Name the three worst faults and redraw those parts whole, rather than laying more shapes over them. Keep the better picture, and stop when a look finds nothing wrong.

Print the `id`, `parts` and `space` each `draw` returns and keep them. Fix one part with `draw({ ...art.space, target: art.parts.Hand, svg })`; never send the whole scene again.

## Looks

- **Gouache**: matte shapes with slightly uneven edges, no outline, three values a form, a few dry strokes along the light edge.
- **Cut paper**: four to eight layers, each with its own small `feDropShadow` on the one below, no gradients.
- **Two-ink print**: two or three inks only, their overlap drawn as a third colour, solids and coarse `tone` dots or hatching from `draw` with `paths`, bare paper left showing.
- **Engraving**: one dark ink on tinted paper, form made only by curved lines that swell in shadow.
- **Ink and wash**: lively tapering line, not closed everywhere, with two or three loose washes.
- **Bold shapes**: very few large shapes, strong crop, light and shadow only.
- **Soft volume**: rounded forms, smooth ramps, soft shadows, warm rim light, no line.
- **Plate**: fine even line, pale tints, exact proportions, hatched shadow on one side only.

Carry the look through everything, the background too, and set the deck's type and colours to match.

## Build it right

- **Person**: about seven and a half heads tall. Crotch at half height, elbows at the waist, wrists at the crotch, a hand as long as the face. Shoulders and hips tilt opposite ways. Eyes sit halfway down the head and look at what the person does. Clothes hang from shoulders, elbows, hips and knees.
- **Hand**: the middle finger as long as the palm, the thumb from low on its side. Draw what is behind the held thing, then the thing, then the fingers and thumb over it.
- **Four-legged animal**: chest deeper than the belly, the hind leg's visible backward bend is the heel, not the knee, neck set into the shoulders, legs under the weight.
- **Vehicle, instrument, tool**: start from the one measured part, such as a wheel or a body, and give everything else as a ratio of it. Circles seen at an angle are ellipses that share one axis. Every tube, string and strap starts at one part and ends at another.
- **Bicycle**: two equal wheels, hubs 1.5 wheel widths apart. The crank sits a little below the hub line, two fifths of the way from the back hub. The frame is two triangles that share the seat tube: crank, seat, back hub; and crank, seat, head tube. Seat and head tubes both lean back 73°, the fork runs on from the head tube and curves forward to the front hub, and saddle and bars stand about 1.4 wheels high.
- **Map, terrain**: real places come from a map block, never memory. Choose the peaks first. Contours circle them, never cross, and crowd where it is steep. Rivers start high, join, widen and reach the sea, and contours bend upstream where they cross one. Shade every slope from the same side.
- **Plant**: stems grow from a node, leaves turn, some edge on, some folded, none a mirror of the next.
- **Icons**: draw the set in one svg on a 48-unit grid with one line weight, one corner radius, one accent and the same view. Fit each to a keyline: circle 40, square 36, tall 32 by 40, wide 40 by 32, so all look equally large. Compare them at 24 pixels and redraw any that is heavier or smaller.

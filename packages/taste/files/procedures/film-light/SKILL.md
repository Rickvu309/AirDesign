---
name: film-light
description: "Run when choosing a film's ground colours, sun and shadows."
---

# Light and colour

Every shot stands in a painted room with one sun, and the product throws a true shadow on the floor. You choose the paint and where the sun stands.

**The paint**, `ground`

- Two grounds in the whole film, one before the great moment and one after. A third needs a reason you can say in five words.
- Strong and clean, one step away from the product: its opposite, or its own colour much deeper. The product must stand off the ground when you squint. A yellow cup on yellow is lost; a white shoe on cream is lost.
- Middling colours light best: `#2450b0`, `#ff7d55`, `#1f7a4d`, `#f0b429`. Near black swallows shadows, near white has none to show.
- Never purple because nothing else came to mind.

**The sun**, `light: { az, el, hard, window, sky, sweep }`

- `az` -48, `el` 40, `hard` 1 is a clear morning from the left. Keep the same side for the whole film.
- `el` 15 to 25 is long shadows: early, late, tense. Good for the breath. `el` 50 is noon, flat and loud.
- `hard` 0.3 for cosmetics and cloth. 1 for all else.
- A lone product stands in the light of a window, and its bars fall across the wall. `window: 0` takes them away, and so does `hard` under 0.5. `sky` is the soft light from everywhere: 0.4 for drama, 1.3 for cosmetics.
- `sweep: 40` moves the sun 40 degrees during the shot, so the shadow crosses the floor while the product stands still.
- A day passing: the same view, shot after shot, `az` from -75 to 60 and `el` 15, 45, 15, and the ground warmer at both ends.

**A crowd in the ground's colour**: `paint` with the ground's own hex. The copies become part of the room, and the one real product is the only colour in the picture. This is the strongest single picture you have, so use it once.

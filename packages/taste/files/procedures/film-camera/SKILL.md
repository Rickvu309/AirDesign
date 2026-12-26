---
name: film-camera
description: "Run when placing or moving the camera in a film: lens, distance, height, moves, and joining two shots."
---

# The camera

`camera: { from, to, ease }`. A view is `{ az, el, far, mm, x, y, roll }`: degrees round, degrees up, distance, lens, the point it looks at, and lean. `to` keeps whatever you leave out.

**Choose the shot by what it is for:**

| It is for                   | View                                                              |
| --------------------------- | ----------------------------------------------------------------- |
| Meeting the product         | `el` 4 to 8, 50 mm, 70% of the height, `y` at its middle          |
| Making it a giant           | `el` -4 to 2, 28 to 35 mm, close, `y` low                         |
| A detail, a rim or a stitch | 85 mm, `far` 2 to 2.6, moving along the edge                      |
| A word and a product        | `el` 3 to 5, 50 mm, and hardly any `az`, so the word stays square |
| A crowd you stand in        | `el` 12 to 16, `far` 3.2 or more                                  |
| A crowd without end         | `el` 28 to 38, `far` 6 to 10                                      |
| A pattern                   | `wall`, `el` near 0, `roll` from -8 to 6                          |

**Moves**

- Push in to say "look at this". Pull out to say "look how many". A great moment is usually a pull.
- Eases: `even` for a creep, `glide` for a slow start and stop, `push` for a fast start that settles, `snap` for a move that arrives on the beat, `whip` only between two shots that share a direction.
- Move one or two values, not five. Clockwise and left to right by default. Go against it once, on purpose.
- Travel along a thing rather than round it, because you have one side of it.
- Between two shots, keep the eye in place: what matters sits where the last thing sat. Or make a hard change of size, at least double.
- **The match**: end one shot on a view and start the next on exactly the same numbers, with one thing changed. Nothing costs less or lands harder.

**It goes wrong when** a product at the near edge covers the hero, the camera ends inside a copy, a lone solid is seen from the side or from above, or the move is so small that three frames look like one.

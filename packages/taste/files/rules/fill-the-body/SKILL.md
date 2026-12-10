---
name: fill-the-body
description: "Apply when placing a slide's main exhibit."
---

# Fill the body

The main exhibit fills the body, from `layout.region.body.y` for `layout.region.body.h`. An empty band over a quarter of the slide means the slide is unfinished.

An exhibit fills the box it is given. Its repeated parts share the spare height, each up to a stop, starting from the top; a drawing that has nothing to repeat keeps its size and centres. Words keep their size. Place an exhibit with no box, or with only x, y and w, and it takes the free body below it; give it a smaller box to leave room for a second exhibit. On a slide you made, the problem names the box or move that closes the band.

`get()` checks it: problem `empty-band`.

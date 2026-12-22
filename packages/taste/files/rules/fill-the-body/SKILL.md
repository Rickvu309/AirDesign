---
name: fill-the-body
description: "Apply when placing a slide's main exhibit."
---

# Fill the body

By default the main exhibit fills the body, from `layout.region.body.y` for `layout.region.body.h`, so the slide reads finished. An empty band over a quarter of the slide usually means the slide is unfinished; keep it only when the space is on purpose.

An exhibit fills the box it is given. Its repeated parts share the spare height, each up to a stop, starting from the top; a drawing that has nothing to repeat keeps its size and centres. Words keep their size. Under a title, an exhibit placed with no box, or with only x, y and w, starts at that top: one that grows takes the free body below it, one that cannot keeps its height there and leaves the band under it for a second exhibit. With no title above, it centres. On a slide you made, the advisory names the box or move that closes the band.

`findings()` advises on it: advisory `empty-band`.

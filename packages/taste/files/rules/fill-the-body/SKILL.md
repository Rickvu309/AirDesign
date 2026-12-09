---
name: fill-the-body
description: "Apply when placing a slide's main exhibit."
---

# Fill the body

The main exhibit fills the body area, from `layout.region.body.y` for `layout.region.body.h`. An empty band over a quarter of the slide means the slide is unfinished.

A block fills the box it is given. It grows first, words stepping up the deck's own sizes and spacing with them, up to a stop. Then rows, list items and cards take what is left, each up to a stop, and a diagram or a sparse block, such as a question or the ask, centres. Insert a block with no box and it takes the free body; give it a smaller box to leave room for a takeaway or a second exhibit. `findings` names an empty band with the box that closes it.

`get()` does not check it yet, so check it yourself.

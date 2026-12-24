---
name: page-edge
description: "Apply when placing words near the edge of a page."
---

# Page edge

Colour and pictures may run off the edge; words and logos never come nearer to it than `layout.margin.side`, because a printer trims and a phone crops. A story also keeps words out of its top 270 and bottom 380 pixels, where the app draws its own controls: only a background, or art that runs right off the edge and can lose that part, goes there. The check covers those two bands only, so judge the margins on the screenshot.

`get()` checks it: problem `safe-area`.

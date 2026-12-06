---
name: look
description: "Every look field of a layer or slide in `airdesign_execute` beyond colours and text styles: fills, strokes, effects, text, frames, geometry, connectors, pictures and slides."
---

# Look fields

The `execute` guide names the colours, text styles and bindings. Sizes are pixels on a 1920 by 1080 slide.

- `fill`: a colour, `"none"`, `{ image }`, or `{ gradient: [colours], angle?, radial? }`. Text takes `color` instead.
- `stroke` (a colour or `"none"`), `strokeWidth`, `dash` (`solid`, `dash`, `dot`), `radius`, `opacity` (0 to 1), `effect` (`soft`, `lifted`, `glow`, `none`), `effectOpacity`, `innerShadow`, `blur`, `mask`, `hidden`, `locked`, `name`.
- `text`: markdown: `**bold**`, `*italic*`, `++underline++`, `~~strike~~`, `[label](url)`, `- ` bullets, `1. ` lists, a blank line between paragraphs. `insert: { at, text, link }` adds linked words without replacing the rest.
- Only when the person asks: `size`, `font`, `weight` (`Thin` to `Black`), `lineHeight`, `letterSpacing`, `case`, `underline`, `strike`.
- Text placement: `align` (`left`, `center`, `right`, `justify`), `alignV` (`top`, `center`, `bottom`), `padding` (a number or `{ t, r, b, l }`), `spaceBefore`, `spaceAfter`.
- Frames: `layout` (`row`, `column`, `none`), `gap`, `padding`, `align`, `clip`.
- Geometry: `box: { x, y, w, h }`, `rotation`, `flip` (`none`, `h`, `v`, `hv`), and `shape`: `rect`, `roundRect`, `ellipse`, `triangle`, `diamond`, `chevron`, `homePlate`, `rightArrow`, `star5` and more.
- Connectors: `from` and `to` take `{ layer, side?, along? }` or `{ x, y }`. `along` is where on its side, 0 at the left or top to 1; left out, the middle. `gap` stops each end that far short of its layer. `route` is `straight`, `elbow` or `curve`. `lane` is where an elbow's middle leg runs: a y when it leaves a top or bottom side, else an x. `arrow` and `startArrow` take `none`, `arrow`, `triangle`, `circle`, `zero-or-one`, `exactly-one`, `zero-or-many` or `one-or-many`. `arrow` also accepts `true` for `arrow` and `false` for `none`. `text` on a line is its label, placed by `labelAt`, 0 at the start to 1 at the end.
- Pictures: `fit` (`fit`, the default, `fill`, `crop`, `tile`), `crop: { left?, top?, right?, bottom? }` in percent, and `recolor`: a colour every visible pixel takes, such as `text2` for a logo that follows the template, or `"none"`. A picture with no see-through parts placed on a slide that is not white arrives inside a light card frame; insert returns the card.
- Slides: `fill`, `notes`, `skipped`, `hidden`, `transition: { kind, ms }`. A link goes on a text, shape or path layer that holds text, not on the slide.

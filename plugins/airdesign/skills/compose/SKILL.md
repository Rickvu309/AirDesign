---
name: compose
description: "Run before placing anything on a slide: you are the designer, what you have to design with, and how to judge the result."
---

# Design the slide

You are the designer. AirDesign gives you a canvas and materials, not layouts: no slide has a shape it must take. Read `look` for everything a layer can take, then design each slide for what it has to say.

## The page

```js
const v = variables({});
const L = v["layout.margin.side"], W = v["layout.region.body.w"];
const TY = v["layout.region.title.y"], BY = v["layout.region.body.y"], BH = v["layout.region.body.h"];
```

The slide is 1920 by 1080 for 16:9 and 1440 by 1080 for 4:3. The margins and regions are a safe default for a titled slide. They are not walls: a cover, a statement or a picture can use the whole page, edge to edge.

## What you have

- Type: any size from 1 to 2,000 pixels, 1,950 font families, nine weights, tracking, line height and case. Scale is the strongest tool on a slide: a figure 300 pixels tall beside a 28 pixel note reads before anything else.
- Colour: the deck's palette, which you set with `variables({ colors, fonts })`, tints of it, any hex, and gradients on any layer or slide.
- Form: 53 shapes, free paths and drawings, lines and connectors, frames that lay out rows and columns, pictures in any shape, masks, blur, shadows, rotation, overlap and bleed off the edge.
- Pictures: photos, museum art, maps, colour icons, 3D objects, illustrations, shapes, patterns and textures with `photos`, a company mark with `brand:<domain>`, icons with `icons`.
- Data: draw a chart from shapes and arithmetic, or use a block from `kit` when its geometry comes from numbers. Restyle either freely.

## Decide the deck's look once

Before the first slide, choose a direction that fits this sender and this reader, and write it down in a comment: the two font families, the palette (background, ink, one or two accents), the scale of the type, the character of the shapes (square or round, ruled or filled, flat or lifted), and one recurring motif. `looks({ query })` gives whole directions to start from, and `fonts({ query })` and `palettes({ query })` find more by feel. Set it with `variables({ colors, fonts })` so every slide shares it. A deck whose look could belong to any sender has not been designed yet.

## Judge it as a designer

Take `screenshot({ target: slide })` of every slide and look at it. Keep changing the slide until all of these hold:

- One thing is seen first, and it is the slide's point. The cover's title is the largest type in the deck.
- The page is used: nothing small floats in empty space, and empty space is there on purpose. `findings({ target: slide })` lists an `empty-band` advisory when a band of the body is empty; fill it, or keep it when the space is the design.
- Every word reads from the back of a room: words people must read are 28 pixels or larger, and a caption, an eyebrow, an axis label or a source line goes down to 16.
- Read the words in the order the eye meets them, largest and brightest first: they make sense in that order.
- Edges line up, gaps repeat, and nothing collides, almost touches or is cut off. Two texts that say different things, such as a date and a sender, stand farther apart than the lines of one.
- The slide does not look like its neighbours: vary the composition from slide to slide while the look stays one.
- It looks like work an expert designer would sign, not like a default.

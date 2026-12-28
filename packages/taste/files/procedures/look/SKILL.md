---
name: look
{{deck}}
description: "Run before designing: everything a layer and a slide can take in `airdesign_execute`, with every value and limit. Fills, gradients, type, fonts, shapes, effects, frames, connectors, pictures."
{{page}}
description: "Run before designing: everything a layer and a page can take in `airdesign_execute`, with every value and limit. Fills, gradients, type, fonts, shapes, effects, frames, connectors, pictures."
{{end}}
---

# Everything you can use

{{deck}}
This is the whole surface. Every field below is yours to set on any layer, with raw values, whenever the design wants it. Sizes are pixels on the deck's slide: 1920 by 1080 for 16:9, 1440 by 1080 for 4:3. A field a kind does not take is refused with the list of fields it does take.
{{page}}
Every field below is yours to set on any layer, with raw values, whenever the design wants it. Sizes are pixels on the page, whose size is `get().size`. The operations call a page a slide, and it takes every field a slide does. A field a kind does not take is refused with the list of fields it does take.
{{end}}

## Layer kinds and their fields

- Every layer: `box`, `name`, `hidden`, `locked`, `opacity`, `effect`, `effectOpacity`, `dropShadow`, `innerShadow`, `blur`, `backgroundBlur`, `sizing`, `cell`, `rotation`, `flip`, `mask`.
- `shape` and `text`: the paint fields, the text fields and `shape`. A text layer is a shape whose box follows its words, so it takes a fill, a stroke, a radius and an effect too.
- `path`: the paint fields, the text fields, `d`, `fillStroke`.
- `frame`: the paint fields, `layout`, `columns`, `rows`, `wrap`, `gap`, `padding`, `align`, `clip`.
- `picture`: the paint fields, `shape`, `fit`, `crop`, `recolor`.
- `line`: `stroke`, `strokeWidth`, `radius`, `dash`, `arrow`, `startArrow`, `from`, `to`, `route`, `lane`, `gap`, `labelAt`, and for its label `text`, `ranges`, `textStyle`, `align`, `color`, `size`, `font`, `weight`, `lineHeight`, `letterSpacing`, `case`, `italic`, `underline`, `strike`.
- `icon`: `icon`, `stroke` for its colour, `strokeWidth`.
- `slide`: `fill`, `name`, `hidden`, `notes`, `skipped`, `transition`.

## Colour

- Theme names: `text`, `background`, `text2`, `background2`, `accent1`, `accent2`, `accent3`, `accent4`, `accent5`, `accent6`, `link`, and the signed colours `positive`, `negative`, `total`. A theme name follows the deck when its theme changes.
- A tint of a theme name: `+1` to `+100` lightens, `-1` to `-100` darkens, such as `accent1+70` or `text-20`.
- Any colour as `#rrggbb`.
- `variables({ colors: { accent1, background, text, ... } })` sets the deck's own palette, so the whole deck takes your colours. `looks({ query })` gives whole directions. `palettes({ query: "calm spa" })` finds ready ones by mood, subject or colour, each with `colors` to pass straight in.

## Paint

- `fill`: a colour, `"none"`, `{ color, opacity? }`, `{ image, fit?, opacity? }`, or `{ gradient: [colours], stops?, angle?, radial?, opacities?, center?, radius?, opacity? }`. A gradient takes 2 to 16 colours, spread evenly unless `stops` gives each a place from 0 to 1, in order; `angle` is in degrees; `radial: true` runs from the centre out and ignores `angle`. `opacities` fades each colour, 0 to 1, so a glow or scrim ends at 0. `center: [x, y]` and `radius: [x, y]` place a radial one in fractions of the box: a centre from -10 to 10, a radius from 0.001 to 100, `[0.5, 0.5]` each when left out. `opacity` is 0 to 1.
- Stack fills as a list of 1 to 8 of those, the last on top: `fill: [{ image, fit: "fill" }, { gradient: ["text", "text"], angle: 90, opacity: 0.6 }]` lays a scrim over a photo in one layer.
- `stroke`: a colour or `"none"`. `strokeWidth`: 0 to 200. `dash`: `solid`, `dash`, `dot`.
- `strokeSides: { t?, r?, b?, l? }`, each 0 to 200, draws only the sides named, at those widths: `{ b: 2 }` is a rule under a header. `"none"` goes back to the full outline.
- `radius`: 0 to 10,000, or four corners `[topLeft, topRight, bottomRight, bottomLeft]`. A new shape takes the theme's card radius unless you give one; `radius: 0` is square, and half the short side is a pill.
- `opacity`: 0 to 1.
- `effect`: `soft`, `lifted`, `glow`, `none`, the theme's three shadows. `effectOpacity`: 0 to 1, how strong that shadow is.
- `dropShadow` and `innerShadow`: `{ color, x, y, blur, spread, opacity? }` or `"none"`. `x`, `y` and `spread` run -1,000 to 1,000, `blur` 0 to 1,000. A `dropShadow` replaces the drop shadows of `effect`.
- `blur`: 0 to 1,000, blurs the layer itself, a frame together with its layers. A blurred ellipse with a gradient fill makes a soft glow or a colour wash behind other layers. Screenshots and exported files show it as on screen; there the layer is a picture, so its words cannot be selected or edited.
- `backgroundBlur`: 0 to 1,000, blurs what lies behind the layer, for frosted glass over a photo. The PDF leaves it out, so give the layer a fill that reads alone.
- `mask: true` makes a layer the mask of the layers after it in its frame. `clip: true` on a frame cuts its children at its edge.

## Type

- `textStyle`: `display`, `bigNumber`, `title`, `heading`, `body`, `body2`, `caption`, `label`. Each sets size, font, weight, line height and spacing together; read them in `variables({})` as `text.<style>`.
{{page}}
- These styles are sized for a slide. On a page, take `title` or `body` for its font, so a restyle still reaches the layer, and set `size`, `weight` and `lineHeight` over it.
- To fit one line to a width, insert it with `resize: "widthAndHeight"`, read its `box` with `get({ target })`, and scale `size` by the ratio.
- `heading` takes the body font; only `display`, `bigNumber` and `title` take the heading font.
- `**bold**` shows only when the layer sets no `weight`; with one, use `ranges`. Some serif families draw old-style figures that dip below the line: look at a price or a date before you keep the font.
- Overlap is measured on the line's box, not its ink, so big lines set close need a smaller `lineHeight`.
{{end}}
- Or set type directly, on top of a text style or without one:
  - `size`: 1 to 2,000.
  - `font`: any Google Fonts family by its name. `fonts({ query: "elegant serif vietnamese" })` finds them by feel, kind and language. `variables({ fonts: { heading, body } })` sets the deck's two families.
  - `weight`: `Thin`, `ExtraLight`, `Light`, `Regular`, `Medium`, `SemiBold`, `Bold`, `ExtraBold`, `Black`.
  - `lineHeight`: 0.5 to 5, a multiple of the size. `letterSpacing`: -100 to 100 pixels.
  - `case`: `none`, `upper`, `lower`, `title`. `italic`, `underline`, `strike`: true or false.
  - `color`: the colour of the words.
- `text` is markdown, up to 8,000 bytes: `**bold**`, `*italic*`, `++underline++`, `~~strike~~`, `[label](url)`, `- ` bullets and `1. ` lists, indented for nested levels, a blank line between paragraphs. `insert: { at, text, link }` on `update` adds linked words without replacing the rest.
- `ranges` styles part of a text, over the layer's own look: `ranges: [{ find: "42%", size: 160, color: "accent1" }]` sets a large number beside small words. Each of up to 400 takes `color`, `size`, `font`, `weight`, `letterSpacing`, `case`, `italic`, `underline`, `strike`, and `align` for the whole paragraph. `find` is the words as shown, without markdown marks. If the text holds them more than once, add `nth`, counted from 1. `get` prints `ranges` in the same form.
- Placement: `align` (`left`, `center`, `right`, `justify`, or a place such as `top-left` that sets `alignV` too), `alignV` (`top`, `center`, `bottom`), `padding` (0 to 1,000, or `{ t, r, b, l }` with all four), `spaceBefore`, `spaceAfter` (0 to 1,000).
- A text layer's height follows its words from the box top. With `alignV: "center"` or `"bottom"` it keeps the box height while the words fit. `resize` chooses: `height` follows the words down, `widthAndHeight` also ends the box at the last word with no wrapping, `fixed` keeps the box. In a frame's layout, `sizing` comes first.
- `link`: a URL, a slide id to jump to, or `"none"`, on a text, shape or path layer.
- `language`: a tag such as `vi` or `pt-BR`, up to 63 characters, for a layer in another language than the deck's.

## Shapes

`shape` takes any of these names (a photo in an `ellipse` is a round portrait):

- Basic: `rect`, `ellipse`, `triangle`, `rtTriangle`, `diamond`, `parallelogram`, `trapezoid`, `pentagon`, `hexagon`, `octagon`, `plus`, `frame`, `corner`, `star4`, `star5`, `donut`, `arc`, `pieWedge`, `cloud`, `can`, `cube`.
- Rounded and cut corners: `roundRect`, `round1Rect`, `round2SameRect`, `snip1Rect`, `snip2DiagRect`.
- Arrows: `rightArrow`, `leftArrow`, `upArrow`, `downArrow`, `leftRightArrow`, `upDownArrow`, `notchedRightArrow`, `leftRightArrowCallout`, `chevron`, `homePlate`.
- Callouts and brackets: `wedgeRectCallout`, `wedgeRoundRectCallout`, `bracketPair`, `bracePair`, `leftBrace`, `rightBrace`.
- Flowchart: `flowChartProcess`, `flowChartDecision`, `flowChartTerminator`, `flowChartInputOutput`, `flowChartManualOperation`, `flowChartManualInput`, `flowChartMerge`, `flowChartExtract`, `flowChartPreparation`, `flowChartOffpageConnector`, `flowChartPunchedCard`.

`adjust: { adj: 30000 }` sets handles by name, -1,000,000 to 1,000,000; 1,000 is 1%.

Any other outline is a `path`: `d` holds SVG path commands, up to 4,000 characters, with 0 to 1 across the box. `fillStroke: true` fills along the stroke. For a drawing of several paths, use `draw` in `execute`.

## Geometry

`box: { x, y, w, h }`, any part of it on `update`. `rotation` in degrees. `flip`: `none`, `h`, `v`, `hv`. Layers paint in order, the last on top, and may overlap, bleed off the slide edge or sit under a mask.

## Frames

`layout`: `row`, `column`, `grid` or `none`. `gap`: 0 to 1,000. `padding` as for text. `clip`. A frame with a layout places its children in order; with `none`, children keep their own boxes. A frame takes a fill, a stroke, a radius and an effect, so it is also a card.

- `row` and `column`: `align` is `left`, `center`, `right` or one of the nine places `top-left`, `top-center`, `top-right`, `center-left`, `center-center`, `center-right`, `bottom-left`, `bottom-center`, `bottom-right`. `wrap: true` starts a new line when a row is full.
- `grid`: `columns` (1 to 24) and `rows` (1 to 64), each a count of equal tracks or a list of tracks: `{ fr }` (0.01 to 1,000) shares the room left, `{ px }` (0 to 100,000) is fixed, `"hug"` fits its content. `columns: [{ fr: 2 }, { fr: 1 }]` is a two-thirds, one-third split.
- A child of a grid takes `cell: { row, col, rowSpan?, colSpan? }`, counted from 0 (`row` 0 to 63, `col` 0 to 23, `rowSpan` 1 to 64, `colSpan` 1 to 24), or `"none"` to place it in order again.
- A child of any layout takes `sizing: { w?, h?, minW?, maxW?, minH?, maxH? }`. `w` and `h` are `fixed`, `hug` or `fill`; `fill` takes the room its row, column or cell gives. Limits are 0 to 100,000. Sides you leave out keep their value.

## Connectors

`from` and `to` take `{ layer, side?, along? }` or `{ x, y }`. `side` is `top`, `right`, `bottom`, `left` or `center`; `along` is where on that side, 0 at the left or top to 1, the middle when left out. `gap` (0 to 1,000) stops each end that far short of its layer. `route`: `straight`, `elbow`, `curve`. `lane` (-10,000 to 10,000) is where an elbow's middle leg runs: a y when it leaves a top or bottom side, else an x. `radius` rounds an elbow's corners. `arrow` and `startArrow`: `none`, `arrow`, `triangle`, `circle`, `zero-or-one`, `exactly-one`, `zero-or-many`, `one-or-many`; `arrow` also takes `true` and `false`. `text` on a line is its label, placed by `labelAt`, 0 at the start to 1 at the end. `get` reads a free end as `from=x,y`.

## Pictures and icons

- `fill: { image }` takes an https URL (PNG, JPEG, GIF, WebP, SVG), `brand:<name or domain>` for a logo, or a hash from `get().pictures`. `photos({ query, from? })` finds photos, art, icons, 3D objects, illustrations, shapes, patterns and textures; read `pictures` first.
- `fit`: `fit` (the default, shows all of it), `fill` (covers the box), `crop`, `tile`. `crop: { left?, top?, right?, bottom? }` in percent, 0 to 99. `recolor`: a colour every visible pixel takes, or `"none"`.
- A picture takes `shape`, `radius`, `stroke`, `opacity`, `effect` and `mask`. A shape, frame or slide can take a picture as its `fill`, to put words over a photo: `{ image, fit: "fill" }` covers it, and `fit` there is `fill`, `fit` or `tile`.
- With the default `fit` and no `crop`, a picture with no see-through parts on a slide that is not white arrives inside a light card frame; insert returns the card.
- `icon`: a Lucide name such as `trending-up`, or a pack name such as `aws/lambda`. `icons({ query, pack? })` finds them. A Lucide icon takes its colour from `stroke`. Leave `stroke` out on a pack icon: it keeps the vendor's own colours.

## Slides

`fill` (a colour, a gradient or a picture), `notes`, `skipped`, `hidden`, `name`, `transition: { kind, ms }` with `kind` one of `none`, `fade`, `push`, `smartMove` and `ms` a whole number from 0 to 60,000.

## Variables

`variables({})` returns the deck's named values: the slide size, margins and regions (`layout.margin.side`, `layout.region.title.y`, `layout.region.body.y/w/h`, `layout.region.source.y`), spacing (`space.*`, `gap.*`), corners (`radius.*`), strokes and every text style. Bind a field to one by name, as `gap: "{gap.group}"` or `radius: "{radius.card}"`, on `radius`, `gap`, `padding`, `strokeWidth`, `opacity` or a `box` side, and it follows the deck's style. `variables({ values: { "radius.card": 0 } })` sets a named value for the whole deck.

## Blocks and your own components

- A block is a ready component that draws a chart, table or diagram from data: `insert({ kind: "block", block, parent, box, ...props })`. It is a tool for exhibits whose geometry comes from numbers. `kit` lists them. A block is never required: any exhibit can be built from the layers above.
- `define({ name, target, slots })` saves a frame you designed as your own component for the deck, to place again with new words. `kit` explains it.

## Seeing your work

`screenshot({ target: slide })` returns the slide's picture, up to four slides a call. `get({ target })` returns every layer's measured box. `findings({ target: slide })` names measured faults: text that overflows, overlaps, runs off the slide, is too small or too low in contrast.

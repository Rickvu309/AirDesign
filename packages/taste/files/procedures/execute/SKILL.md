---
name: execute
description: "Run before your first `airdesign_execute` call: how to read and change a deck with it, the script, every operation, layer kinds, colours, text and layout."
---

# Reading and changing decks with `airdesign_execute`

`airdesign_execute` runs one JavaScript script against one deck. Send `{ deck, script, runId? }`. When the script ends, its deck edits land as one edit and one undo step. If it throws, no deck edit lands; share and template calls apply as they run.

## Create a deck

`airdesign_get_app_state` lists your decks, with `cursor: next` for more, and the open deck and its selection when there is one.

To start a new deck, omit `deck` and `runId` and send the script `createDeck({ name: "Quarterly review", style: "neutral" })`, once per script. Fields are optional; `format` is `"standard"` for 4:3 or `"wide"` for 16:9, and defaults to the person's slide size. The answer gives the new deck id and its first slide id for later calls. Read the `air-mode` guide before designing.

## Templates and sharing

To find or start from a template, read `templates`. To share a deck, publish a template or make a present link, read `share`.

## The script

- Each operation below is a global function that takes one object of fields and answers at once. `insert` returns the new id, so one script can add a slide, fill it, measure it and fix it.
- Build exhibits from blocks: they place and size their own parts. When you place layers yourself, take margins, regions, gaps, corners and strokes from `variables({})` by name and compute positions with arithmetic instead of guessing.
- `print(...)` or `console.log(...)` adds a line to the answer's `logs`, up to 50. The value of the last expression comes back as `result`, cut at 20,000 characters.
- A refused operation throws an Error naming the operation's number and what to fix. Uncaught, no edit lands and the answer gives the line. An edit script may catch it and continue. A failed operation in a creation script creates no deck.
- The sandbox has no network, files, modules, timers or `await`. A script runs at most 20 seconds and 64 MB, is at most 100,000 characters, and makes at most 100 changes. Split bigger work over several calls.

```js
const v = variables({})
const body = {
  x: v["layout.margin.side"],
  y: v["layout.region.body.y"],
  w: v["layout.region.body.w"],
  h: v["layout.region.body.h"],
}
const s = insert({ kind: "slide" })
insert({ parent: s, kind: "text", textStyle: "title", text: "Enterprise drove most of the growth" })
insert({
  parent: s,
  kind: "block",
  block: "bar",
  box: body,
  rows: [
    ["Enterprise", 18.6],
    ["Mid-market", 14.9],
    ["SMB", 7.9],
  ],
  focus: "Enterprise",
  suffix: "M",
  source: "FY26 segment report",
})
screenshot({ target: s })
get({ target: s }).problems
```

## Operations

- `insert({ parent, kind, ...look })` adds a layer to a slide or a frame and returns its id. Leave `box` out and the layer takes the largest free area of the slide, or its place in a frame with a layout. `kind`:
  - `text`: words in markdown. A slide's first layer with `textStyle: "title"` becomes its title. Its height follows its words from the top of its `box`; with `alignV: "center"` or `"bottom"` it keeps the box's height while the words fit, so a badge or cell centres on its row.
  - `shape`: a preset `shape`, such as `rect` or `ellipse`, that can hold text.
  - `line`: a line or connector with `from`, `to`, `route`, `arrow`. `path`: SVG commands in `d`, from 0 to 1 across the box.
  - `frame`: holds layers (`layout`, `gap`, `padding`, `clip`). A table is the `table` block.
  - `picture`: `fill: { image }` with an https address of a PNG, JPEG, GIF, WebP or SVG, `brand:<name or domain>` for a company logo, such as `brand:stripe.com`, or an `image` hash from `get().pictures`. `uploadLink()` takes a file from your machine. It shows the whole picture, cut to its visible ink; give a photo that should cover its box `fit: "fill"`. `icon`: a Lucide or pack name in `icon`, such as `trending-up` or `aws/lambda`; `icons({ query, pack? })` finds them.
- `insert({ kind: "slide", after?, group?, ...look })` adds a slide, last unless `after` names a slide, and returns its id. `group` is a slide group id, or `"new"` with `after` a group or `null`.
- `update({ target, ...look })` changes a layer or a slide. A `box` with only some of `x`, `y`, `w` and `h` keeps the rest. `target` is an id, `<slide>.title`, `<slide>.subtitle`, `<slide>.body`, or `*.title` for every slide's title.
- `replace({ target, kind, ...look })` puts a new layer in the place of `target`, in the same parent and order and with its box unless you give one. Returns the new id.
- `copy({ targets })` copies layers or slides, each right after its source, and returns the new ids.
- `insert({ kind: "block", block, parent, box?, ...props })` places a linked block, in the free body area at its default size when `box` is left out. `copy({ from: "kit/<piece>", parent, box? })` copies a kit piece as plain layers you own and returns its id in a list. Read the `kit` skill for both.
- `move({ target or targets, parent?, after?, box? })` moves layers. `parent` is a frame or a slide, `after` a sibling id or `null` for first, and `box` places them: `x` and `y` move the group; `w` and `h` do not resize. A slide moves with `after` and `group`; a slide group moves `before` or `after` another.
- `remove({ target or targets })` deletes layers or slides. A deck keeps one slide.
- `group({ targets, layout?, clip?, ...look })` wraps layers in a new frame and returns its id. `ungroup({ target })` dissolves one.
- `variables({ style?, variant?, colors?, fonts?, name?, nameFollows?, language?, size? })` applies edits and returns the deck's variables. Read values by name, such as `v["text.body"].fontSize`. The result also holds `colors`, `fonts` and `sizes`. Read a style and its variants with `airdesign_get_style {name: <style>}`. Set theme colours with `colors` (theme name to `#rrggbb`; `accent1` to `accent6` and `link` also take `brand:<name>` for its logo's colour, made readable) and typefaces with `fonts: { heading?, body? }`. Set `size: { w, h }` in pixels: 1440 by 1080 for 4:3, 1920 by 1080 for 16:9.
- `get(...)` reads the deck as the script has left it so far:
  - `get({ target })` returns `{ id, kind, box, parent, children, nodes, layers, problems }` for a slide or a layer. `box` is measured with the deck's own fonts: the size the words really take. `nodes` holds the layer and every layer inside it, or a slide's layers, in tree order as `{ id, kind, role, parent, box, text, textStyle, fill, color, children }`: compute positions from it, not from `layers`.
  - `get()` returns the deck as `{ name, slides, style, theme, pictures, layers, problems }`, with `next` when more slides are left. Continue with `get({ cursor: next })`. `style` is the name matching the theme values, or `null` for a custom theme, with `variant` when one is applied. `theme` holds `{ colors, fonts, sizes }`.
  - `get({ find: "words" })` returns every layer whose line holds the words.
  - `layers` has one line per layer: its id, kind, `@x,y` and size, then its look.
- `screenshot({ target })` adds a screenshot of the slide holding `target`, taken by the person's open AirDesign tab once the edit lands, up to 4 slides a call. With no tab open the answer says so: do not ask again.

## Look fields

Sizes are pixels on a 1920 by 1080 slide. Name the deck's own colours and text styles first, so a new theme restyles the deck. The `look` skill lists every other field.

- Colours: `text`, `background`, `text2`, `background2`, `accent1` to `accent6`, `link`. Add `+1` to `+100` to lighten or `-1` to `-100` to darken (`accent1+40`), or give `#rrggbb` when the person asks for it.
- `textStyle`: `display`, `bigNumber`, `title`, `heading`, `body`, `body2`, `caption`, `label`. It sets size, font, weight and spacing together. Text style fields go on the text inside a frame, never on the frame.
- Bind `radius`, `gap`, `padding`, `strokeWidth`, `opacity` or `box` sides by name, as `gap: "{gap.group}"`, to follow style changes.

## The answer

- `names` gives the id of each layer named with `name`; other new ids are what their operations returned.
- `problems`: faults on the touched slides, each with its fix. Fix each unless the person asked for it.
- `advice`: design advice in the same form; it never blocks.
- `look`: each touched slide's reading order, focal layer and body share.
- `result`, `logs` and `screenshots` hold what the script returned, printed and asked to see.
- No need to read a slide back after an edit: `problems` and `look` cover each slide the call touched.
- Send `runId` with every later call in your turn, and to `airdesign_stop_run` when you are done.

## Refusals

- `person-protected`: a person changed that layer during your run. Leave it.
- `field`, `dead`, `kind`, `limit`: the note names the operation, its number and line, and what to change. Fix that operation and send the script again.
- `script`: the script threw, or ran past its time or memory. Nothing landed.
- `busy`: another of your scripts is waiting. Try again when it finishes.

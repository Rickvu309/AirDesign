---
name: execute
description: "Run before your first `airdesign_execute` call: how to read and change a deck with it, the script, every operation, layer kinds, colours, text and layout."
---

# Reading and changing decks with `airdesign_execute`

`airdesign_execute` runs one JavaScript script against one deck. Send `{ deck, script, runId? }`. When the script ends, its deck edits land as one edit and one undo step. If it throws, no deck edit lands; share and template calls apply as they run.

## Create a deck

`airdesign_get_app_state` lists your decks, with `cursor: next` for more, and the open deck and its selection when there is one.

To start a new deck, omit `deck` and `runId` and send the script `createDeck({ name: "Quarterly review" })`, once per script. Fields are optional; `format` is `"standard"` for 4:3 or `"wide"` for 16:9, and defaults to the person's slide size. The answer gives the new deck id and its first slide id for later calls. Read the `air-mode` guide before designing.

## Start from a template

A template is a deck someone published for reuse. These calls work with or without `deck`:

- `templates({ query?, scope?, limit? })` lists templates as `{ id, name, description, tags, author, visibility, slides, uses, mine, published }`. `scope` is `mine`, `shared` (invited by their owner), `community` or `all` (the default, all three). `query` finds words in the name, description or tags. `limit` is 1 to 20, 10 by default.
- `template({ id })` reads one, adding its slide titles as `outline` and its `fonts`, `colors` and `size`. A template shared with Everyone opens by the id in its `/t/<id>` link.
- `createDeck({ template, name? })` copies a template and its images into a new deck of your own. The template brings its own style and slide size, so `style` and `format` are refused beside it. A template you cannot open, one not yet published, or one whose images are missing is refused, and no deck is made.

One script can find and use a template: `const [found] = templates({ query: "pitch", scope: "community" }); createDeck({ template: found.id, name: "Acme seed pitch" })`. Then change the copy's words to the person's content.

## Share

Owner only; `deck` defaults to the open deck: `people({ deck? })`, `share({ deck?, email, role })` with `role` `can-view` or `can-edit`, `shareLink({ deck?, access, role })` with `access` `restricted` or `everyone`, `unshare({ deck?, email })`, `presentLink({ deck?, on })`: `true` answers `{ url }`, where anyone watches the slideshow without signing in; `false` turns it off. For a template: `people({ template })`, `share({ template, email })`, `unshare({ template, email })`, `templateAccess({ template, visibility })`, `publishTemplate({ template, name?, description?, tags?, visibility? })`; `makeTemplate({ deck?, keepImages? })` copies the deck as a private template with placeholder words. Edits stay private until the next publish.

## The script

- Each operation below is a global function that takes one object of fields and answers at once. `insert` returns the new id, so one script can add a slide and fill it.
- Compute sizes and positions with arithmetic, such as a bar's width from its value, instead of guessing. Take margins, regions, gaps, corners and strokes from `variables({})` by name instead of typing pixels.
- `print(...)` or `console.log(...)` adds a line to the answer's `logs`, up to 50. The value of the last expression comes back as `result`, cut at 20,000 characters.
- A refused operation throws an Error naming the operation's number and what to fix. Uncaught, no edit lands and the answer gives the line. An edit script may catch it and continue. A failed operation in a creation script creates no deck.
- The sandbox has no network, files, modules, timers or `await`. A script runs at most 20 seconds and 64 MB, is at most 100,000 characters, and makes at most 100 changes. Split bigger work over several calls.

```
const v = variables({});
const left = v["layout.margin.side"];
const width = v["layout.region.body.w"];
const lineH = (style) => Math.ceil(v[`text.${style}`].fontSize * v[`text.${style}`].lineHeight);
const s = insert({ kind: "slide" });
const text = (textStyle, text, box, alignV = "top") => insert({ parent: s, kind: "text", textStyle, text, alignV, box });
const across = (y, h) => ({ x: left, y, w: width, h });
text("title", "Enterprise drove most of the growth", across(v["layout.region.title.y"], lineH("title") * 2));
const labels = ["Enterprise", "Mid-market", "SMB"];
const values = [18.6, 14.9, 7.9];
const most = Math.max(...values);
const gap = v["gap.group"];
const inset = v["space.600"];
const labelW = Math.round(width / 5);
const rowH = Math.round(v["layout.region.body.h"] / 4);
const track = width - 2 * (labelW + gap);
values.forEach((value, i) => {
  const y = v["layout.region.body.y"] + i * rowH
  const w = Math.round((track * value) / most)
  text("body", labels[i], { x: left, y, w: labelW, h: rowH }, "center")
  const bar = { x: left + labelW + gap, y: y + inset, w, h: rowH - 2 * inset }
  insert({ parent: s, kind: "shape", shape: "rect", fill: i === 0 ? "accent1" : "background2", box: bar })
  text("body", `$${value}M`, { x: left + labelW + 2 * gap + w, y, w: labelW, h: rowH }, "center")
});
text("caption", "Source: FY26 segment report", across(v["layout.region.source.y"], lineH("caption")));
screenshot({ target: s });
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
- `update({ target, ...look })` changes a layer or a slide. A `box` with only some of `x`, `y`, `w` and `h` keeps the rest. `target` is an id, `<slide>.title`, `<slide>.subtitle`, `<slide>.body`, or `*.title` for every slide's title. A layer listed with `block=` draws its layers from its `props`: change a chart's figures with `update({ target, props })`, never by moving its bars or retyping its labels. A layer marked `kept=` keeps words or colours set by hand through data changes; `update({ target, release: ["text"] })` hands them back to the block.
- `replace({ target, kind, ...look })` puts a new layer in the place of `target`, in the same parent and order and with its box unless you give one. Returns the new id.
- `copy({ targets })` copies layers or slides, each right after its source, and returns the new ids.
- `insert({ kind: "block", block, parent, box?, ...props })` places a linked block, in the free body area at its default size when `box` is left out. `copy({ from: "kit/<piece>", parent, box? })` copies a kit piece as plain layers you own and returns its id in a list. Read the `kit` skill for both.
- `move({ target or targets, parent?, after?, box? })` moves layers. `parent` is a frame or a slide, `after` a sibling id or `null` for first, and `box` places them: `x` and `y` move the group; `w` and `h` do not resize. A slide moves with `after` and `group`; a slide group moves `before` or `after` another.
- `remove({ target or targets })` deletes layers or slides. A deck keeps one slide.
- `group({ targets, layout?, clip?, ...look })` wraps layers in a new frame and returns its id. `ungroup({ target })` dissolves one.
- `variables({ style?, variant?, colors?, fonts?, values?, name?, nameFollows?, language?, size? })` applies edits and returns the deck's variables. Read values by name, such as `v["text.body"].fontSize`. `values: { "radius.card": 12 }` keeps a listed name's value across styles, `null` clears it, and `.values` reads the deck's own. The result also holds `colors`, `fonts` and `sizes`. Read a style and its variants with `airdesign_get_style {name: <style>}`. Set theme colours with `colors` (theme name to `#rrggbb`; `accent1` to `accent6` and `link` also take `brand:<name>` for its logo's colour, made readable) and typefaces with `fonts: { heading?, body? }`. Set `size: { w, h }` in pixels: 1440 by 1080 for 4:3, 1920 by 1080 for 16:9.
- `get(...)` reads the deck as the script has left it so far:
  - `get({ target })` returns `{ id, kind, box, parent, children, nodes, layers, problems }` for a slide or a layer. `box` is measured with the deck's own fonts: the size the words really take. `nodes` holds the layer and every layer inside it, or a slide's layers, in tree order as `{ id, kind, role, parent, box, text, textStyle, fill, color, children }`: compute positions from it, not from `layers`.
  - `get()` returns the deck as `{ name, slides, style, theme, pictures, layers, problems }`, with `next` when more slides are left. Continue with `get({ cursor: next })`. `style` is the name matching the theme values, or `null` for a custom theme, with `variant` when one is applied. `theme` holds `{ colors, fonts, sizes }`.
  - `get({ find: "words" })` returns every layer whose line holds the words.
  - `layers` has one line per layer: its id, kind, `@x,y` and size, then its look.
- `screenshot({ target })` adds a screenshot of the slide holding `target`, taken once the edit lands, up to 4 slides a call.

## Look fields

Sizes are pixels on a 1920 by 1080 slide. Name the deck's own colours and text styles first, so a new theme restyles the deck. The `look` skill lists every other field.

- Colours: `text`, `background`, `text2`, `background2`, `accent1` to `accent6`, `link`. Add `+1` to `+100` to lighten or `-1` to `-100` to darken (`accent1+40`), or give `#rrggbb` when the person asks for it.
- `textStyle`: `display`, `bigNumber`, `title`, `heading`, `body`, `body2`, `caption`, `label`. It sets size, font, weight and spacing together. Text style fields go on the text inside a frame, never on the frame.
- Bind `radius`, `gap`, `padding`, `strokeWidth`, `opacity` or `box` sides by name, as `gap: "{gap.group}"`, to follow style changes.

## The answer

- `names` gives the id of each layer named with `name`; other new ids are what their operations returned.
- `problems` lists what is off on the slides the call touched, such as overflow, overlap, small text or a colour off the deck's own choices, and how to fix each. Fix each one unless the person asked for it.
- `result`, `logs` and `screenshots` hold what the script returned, printed and asked to see.
- Send `runId` with every later call in your turn, and to `airdesign_stop_run` when you are done.

## Refusals

- `person-protected`: a person changed that layer during your run. Leave it.
- `field`, `dead`, `kind`, `limit`: the note names the operation, its number and line, and what to change. Fix that operation and send the script again.
- `script`: the script threw, or ran past its time or memory. Nothing landed.
- `busy`: another of your scripts is waiting. Try again when it finishes.

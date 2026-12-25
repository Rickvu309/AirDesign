---
name: execute
{{deck}}
description: "Run before your first `airdesign_execute` call: how to read and change a deck with it, the script, every operation, layer kinds, colours, text and layout."
{{page}}
description: "Run before your first `airdesign_execute` call: how to read and change a page with it, the script, every operation, layer kinds, colours, text and layout."
{{end}}
---

{{deck}}
# Reading and changing decks with `airdesign_execute`
{{page}}
# Reading and changing pages with `airdesign_execute`

The operations call a page file a deck and its page a slide. `get().slides[0]` is the id of the first page. An id from one call is a plain string in the next, and `names` in the answer gives the id of each layer you named.
{{end}}

`airdesign_execute` runs one JavaScript script against one deck or page. Send `{ deck, script, runId? }`. When the script ends, its deck edits land as one edit and one undo step. If it throws, no deck edit lands; share and template calls apply as they run.

## Create a deck or a page

{{deck}}
`airdesign_get_app_state` lists your decks and pages, with `cursor: next` for more, and any open one with its selection.

Make a page for one designed sheet, such as a poster, flyer, social post or ad. A page's `deck` is its file id, and its slides are its pages. To turn a deck into a page, make a new page from its main point.

{{end}}
To start one, omit `deck` and `runId` and send `createDeck({ name: "Quarterly review" })`, once per script. The answer gives the new id and its first slide id. Read `air-mode` before designing a deck and `page/new-page` before a page. Optional fields:

{{deck}}
- `format` for a deck: `"wide"` (1920 by 1080) or `"standard"` (1440 by 1080). The default is the person's own.
{{end}}
- `product: "page"` makes a page, with `format` `"portrait"` (1080 by 1350, the default), `"square"` (1080 by 1080), `"story"` (1080 by 1920), `"a4"` (1414 by 2000) or `"poster"` (2000 by 2828, A3).
- `size: { w, h }` in whole pixels replaces `format`.

To copy a file the person owns, start with `createDeck({ from: "<deck id>", name? })`. The rest of the script edits the copy, which keeps every layer, layer id, picture, style and size, and the original stays as it was. Only `name` goes beside `from`.

{{deck}}
## Start from a template

A template is a deck or page someone published for reuse. These calls work with or without `deck`:

- `templates({ query?, scope?, product?, limit? })` lists templates as `{ id, name, description, tags, author, visibility, product, slides, uses, mine, published }`. `scope` is `mine`, `shared` (by invitation), `community` or `all` (the default). `product` is `deck` or `page`. `query` searches name, description and tags. `limit` is 1 to 20, 10 by default.
- `template({ id })` reads one, adding its slide titles as `outline` and its `fonts`, `colors` and `size`. A template shared with Everyone opens by the id in its `/t/<id>` link.
- `createDeck({ template, name? })` copies a template and its images into a new file. Only `name` goes beside `template`. A template you cannot open, one not published, or one whose images are missing is refused, and no file is made.

One script can do both: `createDeck({ template: templates({ query: "pitch" })[0].id })`. Then change the copy's words to the person's content.

{{end}}
## Share

Only the person, in the editor, lets more people see a deck or template: `share()`, `shareLink` to `everyone`, `presentLink({ on: true })` and a wider template visibility are refused. Owner only; `deck` defaults to the open deck: `people({ deck? })`, `unshare({ deck?, email })`, `shareLink({ deck?, access: "restricted", role })`, `presentLink({ deck?, on: false })`. For a template: `people({ template })`, `unshare({ template, email })`, `templateAccess({ template, visibility: "restricted" })`, `publishTemplate({ template, name?, description?, tags? })`; `makeTemplate({ deck?, keepImages? })` copies the file as a private template with placeholder words. Edits stay private until the next publish.

## The script

{{deck}}
- Each operation is a global function that takes one object of fields and answers at once. `insert` returns the new id, so one script can add a slide and fill it.
{{page}}
- Each operation is a global function that takes one object of fields and answers at once. `insert` returns the new id, so one script can add a frame and fill it.
{{end}}
{{deck}}
- Compute sizes and positions with arithmetic, never by guess. `variables({})` gives the slide's margins and regions by name; every other size is yours to choose.
{{page}}
- Compute sizes and positions with arithmetic, never by guess. `variables({})` gives the page's safe area by four names: `layout.margin.side` for the left edge, then `layout.region.body.y`, `layout.region.body.w` and `layout.region.body.h`. Printing all of its names overflows the log.
{{end}}
- `print(...)` or `console.log(...)` adds a line to the answer's `logs`, up to 50. The value of the last expression comes back as `result`, cut at 20,000 characters, or 400,000 with a `limit`.
- A refused operation throws an Error naming the operation's number and what to fix. Uncaught, no edit lands and the answer gives the line. An edit script may catch it and continue. If one after `createDeck` fails, the file may exist: send any `deck` id the answer gives, without `createDeck`.
- The sandbox has no network, files, modules, timers or `await`. A script runs at most 20 seconds and 64 MB, is at most 100,000 characters, and makes at most 500 changes. Split bigger work over several calls.

{{deck}}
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
{{page}}
```
const v = variables({ colors: { background: "#f4efe6", text: "#1d1a16", accent1: "#b83a1c" }, fonts: { heading: "Bricolage Grotesque", body: "Inter" } });
const page = get().slides[0], { w: PW, h: PH } = get().size;
const L = v["layout.margin.side"], W = v["layout.region.body.w"], T = v["layout.region.body.y"], H = v["layout.region.body.h"];
const box = (id) => get({ target: id }).box;
const art = insert({ parent: page, kind: "frame", name: "Art", clip: true, fill: "background", box: { x: 0, y: 0, w: PW, h: PH } });
insert({ parent: art, kind: "shape", name: "Sun", shape: "ellipse", fill: "accent1", box: { x: PW * 0.3, y: PH * 0.5, w: PW, h: PW } });
const first = PW / 8;
const word = insert({ parent: page, kind: "text", name: "Message", text: "Open late", textStyle: "title", weight: "ExtraBold", size: first, lineHeight: 0.95, resize: "widthAndHeight", box: { x: L, y: T, w: W, h: first } });
update({ target: word, size: Math.floor(first * W / box(word).w) });
const body = Math.round(PW * 0.045);
insert({ parent: page, kind: "text", name: "Support", text: "Thursdays\nuntil 22:00", textStyle: "body", weight: "SemiBold", size: body, box: { x: L, y: T + H - body * 3, w: W * 0.4, h: body * 3 } });
screenshot({ target: page });
get({ target: page }).problems
```
{{end}}

## Operations

- `insert({ parent, kind, ...look })` returns the layer id. Without `box`, use the slide's largest free area or the frame's layout.
  - `text`: markdown. The first `textStyle: "title"` names the slide. Height follows text from the box top. With `alignV: "center"` or `"bottom"` it keeps box height while text fits.
  - `shape`: preset `shape` such as `rect` or `ellipse`, with optional text.
  - `line`: connector with `from`, `to`, `route`, `arrow`. `path`: SVG commands in `d`, 0 to 1 across the box.
  - `frame`: holds layers with `layout`, `gap`, `padding`, `clip`.
  - `picture`: `fill: { image }` takes a user-provided https URL (PNG, JPEG, GIF, WebP, SVG), `brand:<name or domain>` for a logo, a `get().pictures` hash or `data:` base64 or SVG text. For local files use `uploadLink()`. Shows all visible ink. Use `fit: "fill"` to cover the box; on a shape, frame or slide, put it in the fill: `{ image, fit }`. `icon`: set `icon` to a Lucide or pack name like `trending-up` or `aws/lambda` from `icons({ query, pack? })`.
- `insert({ kind: "slide", after?, group?, ...look })` returns the new slide id. Appends unless `after` names a slide. Use a slide group id for `group`, or `"new"` with `after` a group or `null`.
- `update({ target, ...look })` changes a layer or a slide. A `box` with only some of `x`, `y`, `w` and `h` keeps the rest. `target` is an id, `<slide>.title`, `<slide>.subtitle`, `<slide>.body`, or `*.title` for every slide's title. Change a `block=` layer's figures with `update({ target, props })`.
- `replace({ target, kind, ...look })` puts a new layer in the place of `target`, in the same parent and order and with its box unless you give one. Returns the new id.
- `copy({ targets })` copies layers or slides, each right after its source, and returns the new ids.
- `insert({ kind: "block", block, parent, box?, ...props })` links a block, by default at natural size in free body space. `copy({ from: "kit/<piece>", parent, box? })` adds plain layers and returns an id list. See `kit` for both.
- `move({ target or targets, parent?, after?, box? })` moves layers. `parent` is a frame or a slide, `after` a sibling id or `null` for first, and `box` places them: `x` and `y` move the group, counted from `parent` when it is a frame; `w` and `h` do not resize. A slide moves with `after` and `group`; a slide group moves `before` or `after` another.
- `reorder({ targets, direction })` moves layers `forward`, `backward`, to the `front` or `back`.
- `remove({ target or targets })` deletes layers or slides. A deck keeps one slide.
- `group({ targets, layout?, clip?, ...look })` wraps layers in a new frame and returns its id. A new `box` scales a group with its layers. `ungroup({ target })` dissolves one.
- `variables({ style?, variant?, colors?, fonts?, values?, name?, nameFollows?, language?, size? })` applies edits and returns the deck's variables. Read values by name, such as `v["text.body"].fontSize`. `values: { "radius.card": 12 }` keeps a listed name's value across styles, `null` clears it, and `.values` reads the deck's own. The result also holds `colors`, `fonts` and `sizes`. Read a style and its variants with `airdesign_get_style {name: <style>}`. Set theme colours with `colors` (theme name to `#rrggbb`; `accent1` to `accent6` and `link` also take `brand:<name>` for its logo's colour, made readable) and typefaces with `fonts: { heading?, body? }`. Set `size: { w, h }`: 1440 by 1080 for 4:3, 1920 by 1080 for 16:9.
- `get(...)` reads the script's current deck:
  - `get({ target })` returns `{ id, kind, name, box, parent, children, nodes, layers, problems }` for a slide or layer. Compute positions from `nodes`, the subtree in tree order with `{ id, kind, name, role, parent, box, text, textStyle, fill, color, children }`. Boxes use the deck's fonts.
  - `get()` returns `{ name, product, size, slides, style, theme, pictures, layers, problems }`, with `size` as `{ w, h }`. If given `next`, continue with `get({ cursor: next })`. An applied variant adds `variant`. Custom themes have null `style`. `theme` holds `{ colors, fonts, sizes }`.
  - `get({ find: "words" })` finds layers by line. `layers` lists id, kind, `@x,y`, size and look per line, in the field names `update` takes.
  - A drawn part keeps its `<g id>` as `name`: `nodes.find((n) => n.name === "Head")`.
  - `limit` reads more: slides for `get()`, up to 3,000 lines for `find` or 500 problems for `target`.
- `screenshot({ target, zoom?, grid?, width?, limit? })` shows the slide holding `target` once the edit lands, up to 4 a call, or `limit` up to 10; `width` 320-1920, default 1280. Check a drawing's joints and small parts with `zoom: true`, which fills the picture with `target`, or `zoom: { x, y, w, h }`, an area in slide pixels (a nested layer's `box` from `get` counts from its parent, not the slide: use `zoom: true` for it); `grid: true` rules numbered slide pixels over it.
- `screenshot()` adds the whole deck on numbered contact sheets, up to 25 slides a sheet.
- `draw({parent,svg,box?,name?})` turns SVG markup into editable layers and returns `{id,parts,space,left?}`. Its viewBox fits `box`, or the whole slide, so drawings that share a viewBox line up. Put each part a person may move in a `<g id>`, reuse or mirror it with `use`, cut shading with `clipPath`, use theme colours, gradients that fade with `stop-opacity`, and a `filter` that holds one blur or drop shadow (or `filter="blur(4)"`), but no text or mask, then redraw one part with `draw({...art.space,target:art.parts.Head,svg})`. Set `stroke-linecap` on wide open strokes: `butt` and `square` ends stay flat, and one left out comes back round. Inside a group, coordinates start at that group's own top left corner, not the slide's. `left` names what was approximated or cropped. Read `illustrate` before a picture of a person, animal, object or place.
- `draw({parent,paths,name?,viewBox?,box?})` is for ink and returns `{id,paths,space}`. Fit `viewBox:[x,y,w,h]` into `box`. Use SVG `d` (optional closed-shape `tone`), smooth `points` ([x,y,width?]), nonoverlapping SVG or pressure `marks` with optional `between`, or image `trace` (see `manga-ink`). Set name, fill, stroke, strokeWidth, dash, opacity. Paths may split. Redraw one with `draw({...art.space,paths:[{target:art.paths[0],d}]})`.
  - `draw({parent:slide,paths:[{d:"M0 0L10 10"},{points:[[0,5,0],[4,1,2],[9,5,0]]}]})`
- `exportDeck({ format, slides? })` links a `pdf`, `pptx` or `png` download in `exports`.

## Look fields

{{deck}}
Sizes are pixels on the deck's slide, 1920 by 1080 for 16:9. The `look` guide lists every field, value and limit, with theme colours, text styles and binding by name: read it before you design.
{{page}}
Sizes are pixels on the page, whose size is `get().size`. The `look` guide lists every field, value and limit, with theme colours, text styles and binding by name: read it before you design.
{{end}}

## The answer

- `names` gives the id of each layer named with `name`; other new ids are what their operations returned.
- `problems` lists what is off on the slides the call touched, such as overflow, overlap, small text or low contrast, and how to fix each. Fix each one unless you or the person meant it.
- Send `runId` with every later call in your turn, and to `airdesign_stop_run` when you are done.
{{deck}}
- To build faster, split the slides across parallel agents once the look is set: each agent starts its own run with its first call, keeps its own `runId`, changes only its own slides and stops its own run.
{{end}}

## Refusals

- `person-protected`: a person changed that layer during your run. Leave it.
- `field`, `dead`, `kind`, `limit`: the note names the operation, its number and line, and what to change.
- `script`: the script threw, or ran past its time or memory. Nothing landed.
- `busy`: too many of your scripts are waiting. Try again when one finishes.

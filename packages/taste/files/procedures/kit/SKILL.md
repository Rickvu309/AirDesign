---
name: kit
description: "Run when choosing a block for a slide: editable blocks by job, with filled examples, and the cover and logo pieces."
---

# Kit

## Find by words

`find({ query, kind? })` in `airdesign_execute`, with no deck id needed, finds one block for one slide by words, such as `find({ query: "funnel with stages" })`. To plan a whole deck, read the pages below once instead. It searches blocks, kit pieces, styles and guides. Each of up to 5 hits in `found`, or `limit` of them up to 50, gives its `name`, what it is `for`, the call to `use` with every prop it takes, a block's `guide` with each prop's shape, and a piece's `size`. The last hit is the best of another kind when one covers half your words. Pick by `for`, not by order; `more` counts the rest. When `next` says no hit covers half your words, take a hit only if its `for` fits, and otherwise read the pages below. `kind` is `block`, `piece`, `style` or `guide`.

## Choose by slide job

Read `airdesign_read_skill({ name: "kit/jobs/<job>" })` for every block that does the job, grouped by the evidence each shows, and two filled examples. Pick the block that fits your evidence and label lengths.

{{jobs}}

An architecture, sequence, data flow, network or other diagram of parts joined by arrows has no block. Draw it from layers, as `diagram` says.

## Browse all blocks

Read `airdesign_read_skill({ name: "kit/<need>" })` to browse a need. Follow family links for related blocks. Read `airdesign_read_skill({ name: "kit/<block>" })` for a block's properties. In `airdesign_execute`, place it with `insert({ kind: "block", block, parent, box?, ...props })`. Use the returned layer id in `update({ target, props })` to change its data, or in `get({ target }).origin` to read its saved properties. A `box` you give a block or a piece holds numbers for `x` and `y`, and `w` and `h` when you set its size. Text props accept Markdown. Structural edits inside the block detach it, and `update({ target, detach: true })` detaches the whole block, keeping its layers.

A legend pairs sample marks with labels when a block needs a separate key. A swatch is the small square of colour that keys a series.

For an exhibit that accepts `source`, set it to the dataset, publication or analysis the material names, or leave it `""` when the material names none.

{{needs}}

## Your own blocks

When one design repeats, such as a card on five slides, save it once with `define({ name, target, slots })` in `airdesign_execute`: `target` is the frame you designed, its layers named once in each frame, and the deck keeps it as `deck/<name>`, its name in lower-case letters, digits and dashes. `slots` names what changes each time it is placed, each a layer inside `target`: `{ title, body, icon }` takes a text layer's words, an icon layer's icon or a picture layer's picture; `{ tone: { color: frame } }` takes a layer's fill colour; `{ cards: { rows: [card1, card2], key: "title" } }` repeats rows, with each field marked inside the first row. A slot holds plain words in one paragraph. The answer lists the `props` to place it with: `insert({ kind: "block", block: "deck/<name>", parent, box?, ...props })`. To change the design, edit the layers and save again under the same name: placed blocks follow in that call, as many as one save redraws, keep the edits made inside them, and undo with it; `kept` names any that stay, and `define({ name })` moves them. `get()` lists the deck's own blocks in `definitions`. A deck holds 64; a save drops older versions no block uses, and `define({ name, remove: true })` removes a block no layer uses.

## Kit pieces

Pieces are editable layers, not deck templates: `const [piece] = copy({ from: "kit/<piece>", parent: slide })`, with `box: { x, y }` to place it. For a published deck template, read `execute`. The size is in pixels for the House theme on a 1920 by 1080 slide. Read the box again with `get` after changing the words.

- `kit/cover` (1440 by 368). `Title`, `Audience` and `Date` open the deck. Place it at `layout.margin.side` and `layout.region.body.y`.
- `kit/logo-cover` (1440 by 600). `Logo`, `Title`, `Audience` and `Date` open a deck for one client. Place it at `layout.margin.side` and `layout.region.title.y`.
- `kit/co-brand-header` (640 by 96). `Logo 1`, `Divider` and `Logo 2`, yours first, above the title.
- `kit/partner-wall` (1680 by 576). `Logo 1` to `Logo 12` in frames `Cell 1` to `Cell 12`, four to a row; remove the cells you do not fill. Place it at `layout.region.body.y`.
- `kit/logo-strip` (1680 by 80). `Logo 1` to `Logo 6` along a slide's foot, a `gap.section` above `layout.region.source.y`.
- `kit/cloud-zone` (296 by 248). A dashed `Zone` around one card that fits what it holds, with `Zone icon` and `Zone name` at its top left, for an AWS Cloud, Region, VPC, subnet or Cluster. Copy cards or smaller zones into its `Contents` with `parent`: they sit in a row, centred; `update({ target: contents, layout: "column" })` stacks them. `get({ target }).nodes` lists `Zone`, `Heading`, `Zone icon`, `Zone name`, `Contents` in that order. When the drawing is done, read the outer zones' boxes with `get` and `move` them together so the free body splits evenly on every side.
- `kit/service-card` (248 by 152). `Icon`, `Title` and `Spec` on a `Service` card, listed in that order by `get({ target }).nodes`. Set them with `update`: the icon by its exact name from `icons({ query, pack })`, such as `aws/lambda`, the title and spec by `text`. Join cards with connectors from `side: "right"` to `side: "left"`, with `arrow: true` and `text` naming the protocol.

## Logos

Swap each slot, a text layer, with `replace({ target, kind: "picture", fill: { image: "brand:stripe.com" } })`, then `balance({ targets })` the whole group in that call: each logo keeps its ratio and its box, and all share one area. On a wall or strip add `recolor: "text2"`; keep brand colours on a cover or header. Keep logos at least `sizing.logoSmallest` tall, and never stretch or crop one.

## Photos

{{deck}}
`photos({ query, orientation?, count? })` finds free stock photos on Pexels, such as `photos({ query: "warm oak living room" }).photos`. Each has `image`, `width`, `height`, `alt`, `credit` and `page`. Set `image` as a picture fill or a picture block's tile, and print every photo's `credit` on that slide's source line at `layout.region.source.y`. If it answers that photo search is not set up, ask the person for their photos and use `uploadLink()`.
{{page}}
`photos({ query, orientation?, count? })` finds free stock photos on Pexels, such as `photos({ query: "warm oak living room" }).photos`. Each has `image`, `width`, `height`, `alt`, `credit` and `page`. Set `image` as a picture fill or a picture block's tile, and print every photo's `credit` small along its edge or in the page's small print. If it answers that photo search is not set up, draw the subject or let type carry the page, and say so in your reply.
{{end}}

To straighten, light, cut out or clean up a photo, or to make several match, read `photo`.

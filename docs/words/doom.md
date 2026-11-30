# Doom words

The words for AirDesign's core, Doom. One word per idea, for code, test and tool.

## Shape of a deck

**Doom**:
AirDesign's core: a deck as a tree of nodes, each a flat map of properties, changed by property writes the server orders.
_Avoid_: scene, document model, element tree

**Doom v0.1**:
The first version of Doom that a person in the editor and an agent over MCP both used end to end.
_Avoid_: the new editor, the rewrite

**node**:
One thing in Doom: a deck, slide row, slide, frame or shape, named by its `type`.
_Avoid_: element, object, layer (a layer is what a person sees on the slide)

**frame**:
The one container. A frame that hugs its children and does not clip is what a person calls a group.
_Avoid_: group (in code), container, artboard

**shape**:
Anything drawn. Its `geometry` is a rect, ellipse, preset, path, icon or line.
_Avoid_: element, primitive, picture node, icon node

**property**:
One named value a node holds, such as `fills`, `text` or `layout`. Which properties each node type takes is `accepts`, and how each is read is its entry in `props`.
_Avoid_: trait, field, attribute

## Paint and words

**paint**:
One entry of `fills` or `strokes`: solid, gradient or image.
_Avoid_: fill kind, image node

**theme**:
The deck's color variables, heading and body fonts, text styles and effect styles. A property bound to a color variable follows the theme.
_Avoid_: template style, palette

## Changing a deck

**write**:
The unit of change: one property of one node set to a value, or unset. The last write in server order wins for that property.
_Avoid_: row, patch, mutation

**edit**:
Writes that land together or not at all, with a `once` key and an author.
_Avoid_: batch, transaction, change

**base**:
The revision of a property its writer read. A write to a property such as `text` whose base is behind is refused `stale`.
_Avoid_: readAt, version

**read base**:
The deck revision an edit read, its `readBase`. The edit is refused `stale` if another edit lands first.

**layout**:
How a frame places its children: none, row, column, grid, plot or graph. Doom computes the laid-out boxes and never writes them.
_Avoid_: flow, auto layout (in code)

**plot**:
A layout that places each child by values on two scales, `x` and `y`, each a `band` of slots or a `linear` range. A child's `plot` gives a value, a span `[a, b]`, or `start` or `end` outside the data area, which shrinks to keep every child inside the frame. A span with `between: "marks"` runs from the edge of the mark in one slot to the edge of the mark in the other, not centre to centre. Doom knows plots, never charts.
_Avoid_: chart layout, axes

**graph**:
A layout that places its children in ranks, running `right` or `down`, and reads its own lines as the edges between them. A child's `graph` gives its `rank`, a `span` of ranks, or `heading` to sit in the padding level with its rank. A `tree` centres each parent on its first and last children; `ranks` centres each rank. Doom gives the frame's lines their ends and lanes, and keeps room between ranks for them. Doom knows graphs, never issue trees.
_Avoid_: diagram layout, flowchart

**sizing**:
How a layer's width and height are set on each axis: `fixed`, `hug` its content or `fill` its frame, kept between an optional `minW` and `maxW`, `minH` and `maxH`. Doom holds the limits in every layout: hugging words wrap at the max, and filling children that reach a limit leave the rest to the others. A resize on the canvas stops at the min, and an agent given a box below it is refused, with the min named.
_Avoid_: size constraints, resizing (for this)

**placement**:
The position, size, rotation and corners of every layer on a slide, which Doom derives from the nodes and their layout.
_Avoid_: slide geometry, world box, transform tree

**measure**:
The function that gives a text its width and height from the font files. `measureWith({})` only estimates.
_Avoid_: font metrics, text measurement, fallback width

**fold**:
The deck after every landed edit is applied in server order.
_Avoid_: snapshot, state

**pending**:
The edits a tab has made that the server has not landed yet. A tab paints the fold with its pending edits on top.
_Avoid_: unsent, optimistic

**catch-up**:
Asking the server for the edits landed after a revision and applying each to the tab's fold.
_Avoid_: poll, pull

## The agent's words

**script**:
The JavaScript an agent sends to `airdesign_execute`. Everything it changes lands as one edit, or nothing does.
_Avoid_: program, macro, batch

**operation**:
One function `airdesign_execute` gives a script, such as `insert`, `update`, `get` or `screenshot`. Its guide lists them all.
_Avoid_: verb, action, helper, tool call

**screenshot**:
A JPEG of one slide that a device painter takes after the edit lands, returned as `screenshots`.
_Avoid_: picture, slide picture, capture

**painter lease**:
A device painter's hold on a deck, from an open editor tab or deck view, while it waits for screenshot jobs (`DeckScreenshots.lease`).
_Avoid_: watcher, open tab

**intent**:
One atomic change to a deck: `insert`, `update`, `replace`, `copy`, `paste`, `rebuild`, `move`, `reorder`, `remove`, `group`, `ungroup` or `variables`. Doom compiles each into writes or refuses it whole.
_Avoid_: agent change, command, patch, verb

**origin**:
The link from a placed block's root frame to what built it: the block's name, the properties it was built with and, when the block drew another form for its box, that form. Copy and paste keep it. Doom never reads what the block is.
_Avoid_: source, template link

**rebuild**:
The intent that redraws a block from new properties. It merges by layer name: text, fill and border colours and hidden that a person changed are kept, the rest follows the new properties.
_Avoid_: refresh, regenerate

**detach**:
What a structural edit inside a block does: it clears the root's origin in the same edit. Only text, fill and border colours and hidden on a layer, and moving, resizing or renaming the block itself, keep the link.
_Avoid_: unlink

**binding**:
A property field that holds a variable's value and names that variable in the layer's `bound`, such as `radius` from `radius.card`. A colour field binds only to a part setting, such as a table row's rule from `part.row.color`; other colours follow the theme. When the deck's theme or slide size changes, the same edit rewrites every bound field. A plain write to the field drops its binding.
_Avoid_: token link, variable reference

**look**:
The visual and layout choices an intent names for a slide or layer, such as its fill, text style, radius or box. Which choices each kind takes is its entry in `kindFields`.
_Avoid_: style, traits, fields

**problem**:
A code that `layoutProblems` measures on a slide (`overflow`, `overlap`, `line-crosses-text`, `rule-crosses-text`, `off-slide`, `small-text`, `lone-word`, `broken-word`, `low-contrast`) or `themeProblems` finds in an edit (`off-scale`, `off-palette`, `off-font`), with the layer and its numbers. Taste's `iconProblems` adds `icon-off-style`, an icon in a style whose icon policy is `none`. Taste sets the limits as `ProblemRules`, and `packages/agent/src/problem-words.ts` words each one.
_Avoid_: finding, note, warning

**slide start**:
A designed first state for a new slide: title, title and text, grid or blank. Taste supplies each start as `StartRules`.
_Avoid_: layout, template slide

**free area**:
The largest clear rectangle of a slide or frame. An insert with no `box` takes it, with gaps taste sets as `PlacementRules`.
_Avoid_: empty space, gap

**reading**:
What a script saw when its call opened the deck. Its text writes carry that revision as their `base`.
_Avoid_: snapshot, readAt

**draft view**:
The deck inside an open script after its earlier operations, before the script lands. A script's `get` reads it.
_Avoid_: reading, pending view, working fold

**run**:
One agent's turn on a deck, from its first edit (`phase: "start"`) until `stop_run` or that agent's next start. Another agent's write into it is refused `run-fenced`.
_Avoid_: session, turn

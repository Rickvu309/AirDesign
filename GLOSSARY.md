# AirDesign

Use one word per idea: the bold term, never its Avoid terms.

The words for the deck model and its edits are in [doom.md](docs/words/doom.md).

The words for how a change is checked, measured, proven and named are in [check-words.md](docs/words/check-words.md).

The words for the canvas are in [canvas.md](docs/words/canvas.md), [layers.md](docs/words/layers.md), [snapping.md](docs/words/snapping.md), [transform.md](docs/words/transform.md) and [zoom.md](docs/words/zoom.md). The words for letters and lists are in [text.md](docs/words/text.md).

## Product words

The words a person reads in AirDesign. Code may keep its own names; the screen uses these. Every button, title and menu item is in sentence case, except the names Trash, Aira and AirDesign. Copy speaks to the person as "you", never "we".

**deck**:
A presentation a person or agent makes in AirDesign.
_Avoid_: presentation, project, file (the PDF you get when you export a deck)

**slide**:
One page of a deck.
_Avoid_: page, frame

**layer**:
One thing a person sees on a slide: a shape, text, an image, a line or a group. In code it is a Doom [node](docs/words/doom.md#shape-of-a-deck), a `frame` or a `shape`.
_Avoid_: element, object, item

**text**:
A layer that holds only text, as a person adds it with Add text.
_Avoid_: text box (as a layer's name)

**image**:
A paint that shows a picture file, an image paint in a layer's `fills`. A photo on a slide is a shape whose fill is an image, and the design panel titles it Image.
_Avoid_: picture, image layer

**fill mode**:
How an image sits in its shape: Fill, Fit, Crop or Tile. The image paint stores it as `fit`. A new image fits, so a whole logo shows; a photo that should cover its shape takes Fill.

**recolor**:
One color an image paints instead of its own: every pixel a person can see takes it, and the see-through parts stay see-through. The image paint stores it as `recolor`, so a template color makes a logo follow the template. A picture with no see-through parts has nothing to recolor, so the design panel offers Recolor only for pictures that have them.
_Avoid_: tint (a lighter template color), monochrome, mask

**logo card**:
The light rounded frame AirDesign puts round a picture with no see-through parts when it lands on a slide that is not white, so a white-box logo sits in a card instead of a stark rectangle. It is an ordinary frame a person or agent can move, change or ungroup.
_Avoid_: badge, backing, plate

**ink**:
The pixels of a picture file a person can see. When a file comes in, AirDesign cuts it to its ink, so a logo lines up by its mark and not by the see-through margin around it. An SVG keeps its vector and moves its `viewBox` to the ink.
_Avoid_: trim, padding

**clean**:
What AirDesign does to an SVG before a deck keeps it: it reads the markup strictly and writes it again from shapes, paint and references inside the file alone. A file it cannot read that way is refused.
_Avoid_: sanitize, strip

**crop**:
The part of an image a layer shows, stored on the image paint as `crop` with `x`, `y`, `w` and `h` as fractions of the whole image. An agent sends it as the percent cut from each side.
_Avoid_: trim, clip, mask

**icon**:
A Lucide drawing added by its name, such as rocket. Doom stores it as a shape whose `geometry` is an icon, and its lines take the shape's first stroke paint and `stroke` weight.
_Avoid_: symbol, glyph, clip art, sticker

**solid**:
A fill of one color, the paint kind beside None, Gradient and Image.
_Avoid_: color (as a fill kind)

**ellipse**, **star**:
The shape names Figma's shape tool uses. The code says `ellipse` and `star5`.
_Avoid_: oval, five-point star

**slide group**:
Slides kept together, held by one `slideRow` node.
_Avoid_: row, section

**export**:
To save a deck as a PDF file.
_Avoid_: download, save as

**share**:
To let a person open a deck as Can view or Can edit. A share is kept by email, so it works once that email signs in, and in code it is a deck share.
_Avoid_: collaborator, permission

**general access**:
Who opens a deck or template from its link besides the people it is shared with: Restricted or Everyone, and for a template also Community. Everyone means any signed-in AirDesign account. Code keeps it as a deck's `link_access` and a template's `visibility`.
_Avoid_: public, anyone on the internet

**template**:
A deck published for reuse. Make template redacts a deck into a new source deck, Restricted until shared. That source stays an ordinary deck, Publish keeps a snapshot of it, and Use template copies that snapshot and its images into a new deck of your own. An agent finds one with `templates()` and uses it with `createDeck({ template })`. Not the theme's template colors.
_Avoid_: starter, preset, theme

**community**:
The templates listed for everyone on AirDesign and their agents.
_Avoid_: gallery, marketplace

**handle**:
The name in a creator's profile link, made from the account name and never from the email. Not a connector's site.
_Avoid_: username, slug

**present**:
To show a deck full screen, one slide at a time, to an audience.
_Avoid_: slideshow, play, run

**transition**:
How a slide arrives when presenting: none, fade, push or Smart animate, and how long it takes. It is the slide's `transition`.
_Avoid_: animation, effect

**Smart animate**:
The transition `smartMove`. It moves, resizes and turns each layer the two slides share, and fades in the rest.
_Avoid_: morph, magic move

**presenter view**:
What the person presenting sees: the current slide, the next one and the presenter notes.
_Avoid_: speaker view, notes view

**presenter notes**:
The words a person keeps under a slide for themselves, never shown to the audience. The code says `notes`.
_Avoid_: notes page, comments

**Trash**:
Where a deck goes when a person moves it out of their decks, until they restore it or delete it for good.
_Avoid_: bin, archive, remove

**star**:
To keep a deck in the Starred list in Home's sidebar.
_Avoid_: favorite, pin, bookmark

**agent**:
Software that works on a person's decks over MCP, such as Claude or Codex.
_Avoid_: bot, integration, app

**Aira**:
The agent built into AirDesign.
_Avoid_: the assistant, the AI

**design panel**:
The panel beside a slide that sets the selection's look and geometry, or the slide's background and theme when nothing is selected.
_Avoid_: inspector, properties, format pane

**Mixed**:
What a design panel control shows when the selected layers hold different values.
_Avoid_: multiple, varies

**scrub**:
Dragging a number control's label left or right to step its value.
_Avoid_: slider, drag to change

**theme**:
A deck's colors, fonts, text styles and effect styles, which the design panel shows as Theme. Doom's [theme](docs/words/doom.md#theme) holds them.
_Avoid_: template style, palette, color scheme

**template colors**:
The theme's colors as the color picker lists them, each named with a color word such as Black. The code keeps the color variable, a `ColorVar` such as `accent1`.
_Avoid_: theme colors, palette

**color picker**:
The menu where a person picks any color a field takes: a template color, a tint of one, a color already in the deck or a new one. A tint is stored as the template color with a `tint`, and an agent writes it as `accent1+40`.
_Avoid_: palette, swatches, color menu

**strikethrough**:
A line through text. The code calls its run flag `strike`.

**letter spacing**:
Space added between letters. An agent sends `letterSpacing` in pixels, and a run stores it as `tracking`.

**line height**:
The distance from one line of text to the next, as a multiple of the type size. A paragraph stores it as `lineHeight`.
_Avoid_: line spacing

**list**:
A paragraph's choice of No list, Bulleted list or Numbered list. A paragraph stores it as `list`, `bullet` or `number`, and leaves it out for no list.
_Avoid_: bullets (as the name of the choice)

**opacity**:
How solid a layer is, one value from 0 to 1 that fades everything the layer paints. It is the node's `opacity`; a paint has its own.
_Avoid_: transparency, alpha (in product copy)

**effects**:
A layer's shadows and blurs, the node's `effects`: a list of `dropShadow`, `innerShadow`, `layerBlur` and `backgroundBlur`, or one effect style.
_Avoid_: filters, shadow styles

**effect style**:
A named set of effects the theme holds: `soft`, `lifted` or `glow` (`effectStyleNames`). An agent picks one with `effect`.
_Avoid_: shadow preset, shadow strength

**group**:
Layers of one slide that move as one. In Doom it is a frame that hugs its layers and does not clip, which the `group` intent makes.
_Avoid_: bundle, combine, merge, set

**frame**:
A group with its own fill, border, corners and effects.
_Avoid_: container

**auto layout**:
A frame's rule that lays its children out in order, in a row or a column, with a gap and padding. Doom stores it as the frame's `layout`.
_Avoid_: stack

**selection**:
The layers a person has selected on a slide. A [marquee](docs/words/canvas.md) selects layers by dragging.
_Avoid_: chosen, picked, active element

**link**:
A click destination, a URL or a slide, that a layer or a run of text holds as `link`.

**connector**:
A line whose ends attach to sites on other layers, so it follows them as they move. An agent sets its ends with `from` and `to`.
_Avoid_: link, edge, arrow (an arrow is a line's end)

**line label**:
The words a connector carries on its route, which the line stops under. Doom keeps them as the line's `text`, and where along the route as `labelAt`, from 0 at its start to 1 at its end.
_Avoid_: caption, edge label

**line gap**:
The space a connector keeps between each end and the layer that end joins, so an arrow stops short of a box. Doom keeps it as the line's `gap`, 0 when left out; an end at a point keeps none.
_Avoid_: inset, offset, padding

**site**:
The side or centre of a layer where a connector's end attaches. Doom stores it as the end's `site`, one of `t`, `r`, `b`, `l` or `c`; an agent sends `side`.
_Avoid_: anchor, port, handle, connection point

**diagram**:
Shapes joined by connectors that show a process or a structure. An agent builds one from ordinary layers by following a diagrams guide.
_Avoid_: flowchart, SmartArt

**request**:
What a person asks Aira to do, and everything Aira does to answer it.
_Avoid_: run, job, prompt (a run is the code's word for it)

**step**:
One thing Aira did while it answered a request, written in the past tense.
_Avoid_: tool call, action

**usage**:
How much of the week's Aira allowance a person has spent.
_Avoid_: quota, tokens, limit (the limit is where usage runs out)

**credits**:
Money a person adds to reset usage before the week ends.
_Avoid_: balance, funds

**Unable to**:
How a failure's title starts: what did not happen, then the next step in the body.
_Avoid_: "Failed to", "Error", "Oops", "Something went wrong"

**redact**:
Replacing what a deck says with placeholders as it becomes a template: its words, names, numbers, notes, outside links and uploaded pictures. Links between its slides stay, and the placeholders keep each text's length so the layout does not grow.
_Avoid_: scrub (that is dragging a number label), sanitize, anonymize

## Model words

**intent**:
One atomic change a person or an agent makes to a deck, such as inserting a layer or moving a slide. Doom turns an [intent](docs/words/doom.md#intent) into writes.
_Avoid_: agent change, command, patch, verb

## Taste words

**taste**:
The design knowledge AirDesign gives an agent as data: its guides, styles and pieces.

**guide**:
A how-to an agent reads before it designs, such as slides or kit.
_Avoid_: skill, except in the MCP Skills extension and the `airdesign_read_skill` tool that serve a guide

**style**:
A named design for a whole deck: a theme, and text that tells an agent how to design in it.
_Avoid_: theme preset, preset

**icon policy**:
What a style lets icons do, the `icons` field of its file: `none` draws no icons, `functional` lets an icon name what a thing is beside its label, and `free` also allows decoration.
_Avoid_: icon rule, icon mode

**ramp**:
Five color variables in value order that a chart fills cells or segments from, `color.ramp.sequential.1` to `.5` or `color.ramp.diverging.1` to `.5`. A sequential ramp runs from the step nearest the slide's surface to the strongest; a diverging ramp runs out from a neutral middle step to two hues. Text on a strong step takes the surface color.
_Avoid_: gradient, color scale (the key that shows a ramp), palette

**kit**:
The set of pieces.

**piece**:
A ready layer tree from the kit that an agent copies into a slide.
_Avoid_: kit piece, snippet

## Editor words

**border**:
The stroke around a shape or image or along a line. Doom keeps its paint in `strokes` and its weight and dash in `stroke`.
_Avoid_: line (as a panel section), stroke, outline

**line**:
A layer drawn as a line, a shape whose `geometry` is a line.

**control**:
One setting in the design panel. Its `Desc` gives its kind, unit, range and choices.
_Avoid_: row, input, widget

**strip**:
Controls that share one horizontal line of a panel section, such as X and Y.
_Avoid_: line (a line is a layer), row, group

**panel section**:
A part of the design panel that holds related controls. A section may have no title.

**alignment**:
The untitled panel section that holds align and distribute.

**gesture**:
A key press or pointer move in the editor, one entry of `gestures`.
_Avoid_: shortcut (in code), hotkey, command

## Problems

What can be measured about a slide's layout and its use of the deck's theme. Doom's [problem](docs/words/doom.md#the-agents-words) names each code.

**problem**:
A measured layout fault or a departure from the deck's theme. Doom gives it as a code and its numbers, and the agent pack puts it into words with the fix.
_Avoid_: finding, issue, warning, lint, diagnostic

**overflow**:
Text that does not fit its box, code `overflow`.
_Avoid_: clipping, cutoff

**off-slide**:
A layer that lies outside the slide, code `off-slide`.
_Avoid_: out of bounds, cropped

**overlap**:
Text that crosses other text or runs under something painted over it, code `overlap`.
_Avoid_: collision, intersection

**small text**:
Type below the size taste sets as readable, code `small-text`.
_Avoid_: tiny type, fine print

**low contrast**:
Text too close in color to what lies behind it, code `low-contrast`.
_Avoid_: poor contrast, illegible

**icon off style**:
An icon in a style whose icon policy is `none`, code `icon-off-style`.
_Avoid_: banned icon

**rule through text**:
A thin painted rectangle, such as a table's row rule, that runs through a line of words, code `rule-crosses-text`.
_Avoid_: hairline collision

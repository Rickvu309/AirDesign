# Clinical

For health and care decks: service updates, clinical audits, board papers, patient pathway reviews.

## Identity

Calm and exact, like a well-run ward's handover sheet turned into slides. No mood and no ornament: clarity comes from space and alignment. The reader is a clinician or a board member who wants the finding and the next step. Source Sans 3 throughout, one strong blue as the accent.

## Layout

- Title at the top left, the same place on every content slide. Align left.
- Choose the body by content: one chart, two columns, three stacked points, or one statement in `heading` centred in the body area.
- Group two to four parallel items (options, steps, owners) in cards of equal width, in one row or a 2 by 2 grid, each as tall as its content. Fill the rest of the body with the evidence, never with empty card.
- Leave `gap.section` to `space.800` between groups and `gap.group` inside them.

## Token map

- `background`: every slide.
- `text`: titles and body.
- `text2`: secondary words: notes, labels, the source line.
- `accent1`: the one point: the bar, the figure or the word that matters. One per slide.
- `text+75`: every other bar or series.
- `text+85`: hairlines and table rules.
- `background2`: card and panel fill.
- `accent2`: a second series only.
- `positive`, `negative`: status and change.
- Type: `title`, `heading` for card heads, `body`, `body2` for tables, `caption` for the source, `label` for small headers, `bigNumber` for a headline figure.

## Decoration

- Allowed: `background2` cards with `radius.card` and no border, hairline rules.
- Not allowed: shadows or any `effect`, gradients, borders around cards, tinted slide backgrounds, decorative icons, a second accent colour on one slide.

## Hierarchy

1. The title.
2. The accent element or the headline figure.
3. Supporting points.
4. Source and notes.

## Typography

- Titles in `title`: Source Sans 3 at 56, sentence case, two lines at most.
- Body in `body`; use `body2` only for tables. Nothing under `caption`.
- Card heads in `heading` or `body` bold, not both on one slide.
- Figures in a card or strip use `bigNumber` with a `caption` label under them.

## Parameters

- `accent`: the colour for the point that matters. Default `accent1`, blue.
- `variant`: a change to the whole deck's theme, set with `variables({ style: "clinical", variant })`. Without one, slides hold up to four points in `body`.
  - `dense`: `body` at 28, `body2` at 24 and `heading` at 36, for a deck read on its own: tables up to ten rows.
  - `contrast`: near-black text, darker secondary text and a deeper blue, with stronger hairlines (`color.rule` text+60) and muted series (text+55), for a ward screen, a washed-out projector or readers with low vision.

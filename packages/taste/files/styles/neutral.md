# Neutral

For everyday work decks that stay clean and out of the way: team updates, plans, product reviews, internal proposals.

## Identity

Plain and modern, like a well-made internal document on slides. No mood or ornament: use space and alignment for clarity. Write for colleagues who need the point and next step. Use Inter throughout and one blue accent.

## Layout

- Put the title top left on every content slide. Align left.
- Choose the body by content: one chart, two columns, three stacked points, or one `heading` statement centred in the body.
- Group two to four parallel items (options, steps, owners) in equal-width cards, in one row or a 2 by 2 grid. Match each card's height to its content. Fill the remaining body with evidence, never empty cards.
- Use `gap.section` to `space.800` between groups and `gap.group` within them.

## Token map

- `background`: every slide.
- `text`: titles and body.
- `text2`: notes, labels and source.
- `accent1`: the one point: a bar, figure or key word. One per slide.
- `text+75`: other bars or series.
- `text+85`: hairlines and table rules.
- `background2`: cards and panels.
- `accent2`: second series only. Keep `accent3` off text: it is too pale on white.
- `positive`, `negative`: status and change.
- Type: `title`, `heading` for card heads, `body`, `body2` for tables, `caption` for source, `label` for small headers, `bigNumber` for a headline figure.

## Decoration

- Allowed: `background2` cards with `radius.card` and no border, hairline rules.
- Not allowed: shadows or any `effect`, gradients, card borders, tinted backgrounds, decorative icons, a second accent colour on a slide.

## Hierarchy

1. Title.
2. Accent element or headline figure.
3. Supporting points.
4. Source and notes.

## Typography

- Titles in `title`: Inter SemiBold at 56, sentence case, two lines at most.
- Body in `body`; use `body2` only for tables. Nothing under `caption`.
- Card heads in `heading` or bold `body`, never both on one slide.
- Card or strip figures use `bigNumber` with a `caption` label beneath.

## Parameters

- `accent`: the colour for the point that matters. Default `accent1`, blue.
- `variant`: a whole-deck theme change with `variables({ style: "neutral", variant })`. Without one, `body` holds up to four points.
  - `calm`: teal for the point and links instead of blue, for a calmer health, money or operations deck.
  - `dense`: `body` at 28, `body2` at 24 and `heading` at 36, for standalone reading: tables up to ten rows.

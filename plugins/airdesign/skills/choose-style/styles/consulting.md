# Consulting

For executive business, finance and strategy: board updates, quarterly reviews, market sizing, cost and pricing cases.

## Identity

Write for a senior reader who must decide. Each slide argues one claim with evidence below. Be calm, exact and austere, like a strategy firm. No decoration. Serif titles add authority; sans body text keeps numbers clear.

## Layout

- Every content slide: full-width title top left, body evidence, source bottom left.
- Align left. Centre only one headline number.
- Body: a chart, a table, or a chart with two or three plain-text takeaways on white in a 60 to 40 right column. No panel.
- Compare options in two or three plain columns, each with a `heading`, not cards.
- Tables: `label` headers, hairline row rules, numbers right-aligned, no row fills or outer border.

## Token map

- `background`: white on every slide.
- `text`: titles, body and table figures.
- `text2`: axis labels, column headers, notes, source.
- `accent1`: the title's point: one bar, row or figure. One per slide.
- `accent2`: totals, base series; fill one callout with `background` text.
- `text+75`: other bars or series; keep the highlight distinct.
- `text+85`: hairlines for table and axis rules, dividers.
- `background2`: one callout fill, no taller than its words.
- `accent3`, `accent4`: second and third series in comparisons only.
- `positive`, `negative`: bridge and variance gains or losses.
- Type: `title` titles; `heading` column heads; `body` points; `body2` table cells; `caption` source and notes; `label` table headers and axis titles; `bigNumber` headline figures.

## Decoration

- Allowed: hairline rules, square corners or at most `radius.card`, a number in a small `accent2` square for a numbered recommendation.
- Not allowed: shadows or `effect`, gradients, icons, mood pictures, tinted backgrounds, rounded cards, boxes taller than words, multiple highlight colours on a slide.

## Hierarchy

1. Title: the claim. 2. Accent: its proof. 3. Other evidence: neutral. 4. Source and notes: smallest and quietest.

Title and accent alone must make the point.

## Typography

- `title`: Source Serif 4 at 64, sentence case, at most two lines.
- Source Sans 3: `body` for two to four points; `body2` for tables and dense lists. Nothing under `caption`.

## Parameters

- `accent`: point colour. Default `accent1`, blue. Use `accent6`, red, for a problem or risk.
- `variant`: whole-deck theme with `variables({ style: "consulting", variant })`. Without one, `body` holds up to four points.
  - `dense`: `body` at 32, `body2` at 24 and `heading` at 36; table-heavy or standalone reading, tables up to ten rows.

# House

For every business deck, from board packs and client readouts to pitches and keynotes: calm, report-grade slides, read on a laptop or shown in a room.

## Identity

Each content slide argues one claim. The title states it in one sentence, in regular weight. One colour points at the proof; everything else is ink and grey.

## Layout

- Title top left; body below; source line bottom left in `caption`, `text2`.
- Align left. A chart or table takes the full body width.
- Tables: `label` headers over one ink rule, hairline row rules, no fills except one light column for the recommendation.

## Token map

- `accent1`: the point colour, on the one bar, row, figure or step that proves the title. One per slide.
- `text`: titles, body, figures. `text2`: labels, notes, source.
- `positive`, `negative`: gains and losses only. `total`: bridge totals.
- Type: `title` claims; `body` points; `body2` table cells; `label` headers and chart titles; `caption` source and notes; `bigNumber` headline figures; `display` the cover.

## Decoration

- Allowed: hairline rules between rows and under a table's header, square corners.
- Not allowed: icons, shadows or `effect`, gradients, cards, accent bars on a card, title or slide, a label above the title, more than one highlight colour on a slide.

## Hierarchy

1. Title: the claim. 2. `accent1`: its proof. 3. Other evidence: ink and grey. 4. Source and notes: smallest and quietest.

## Typography

- `title`: IBM Plex Sans at 56, regular weight, sentence case, at most two lines.
- `body` for points, `body2` for tables and dense lists. Nothing under `caption`.

## Parameters

- `accent`: point colour. Default `accent1`, blue. Use `accent6`, red, for a problem or risk.
- `colors`: the sender's brand, set with `variables({ colors })`. Give `accent1` a contrast of 3:1 against the background for marks and 4.5:1 for words, and keep it clear of the gain green and the loss red.
- `fonts`: `heading` and `body`, set with `variables({ fonts })`. Use one family, or a serif heading over a sans body.

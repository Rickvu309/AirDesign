# Technical

For engineering and data: design and architecture reviews, incident reviews, specs, findings, builder roadmaps.

## Identity

Cool off-white, Geist, strict grid. Give engineers exact labels, numbers and mechanisms. Trust precision, not polish.

## Layout

- Use `layout.grid.columns` across `layout.region.body.w`, with `layout.grid.gutter` between columns.
- Flow diagrams one way (see parameters). Join boxes with `line` connectors, `route: "elbow"` and arrows. Label inside; at most eight boxes per slide.
- Put a `label` above each box group and an outline frame around it.
- Put specs, limits and comparisons in tables.

## Token map

- `background`: every slide.
- `text`: titles, box labels and body.
- `text2`: connector labels, notes and source.
- `accent1`: title's path or component: stroke, connectors and label. One per slide.
- `background2`: box fills.
- `text+80`: box strokes, group outlines, hairlines, table rules.
- `text+70`: other bars or series.
- `accent2`: second series, or new and healthy parts.
- `accent5`: failing part or incident path.
- `positive`, `negative`: table status.
- Type: `title`; `heading` panel heads; `body`; `body2` tables and box text; `caption` source; `label` box and group headers; `bigNumber` key metrics.

## Decoration

- Allowed: `stroke.thin` strokes, `radius.card` boxes, dashed optional or async paths, Lucide icons inside boxes (database, server, queue), one set across slides.
- Not allowed: shadows or `effect`, gradients, filled whole-section blocks, decorative icons, illustrations, `accent3` (violet) highlights.

## Hierarchy

1. Title: what the diagram or data shows. 2. Highlighted path or component in the accent. 3. Other components, in neutral. 4. Annotations and source.

## Typography

- `title`: Geist at 56, sentence case, at most two lines.
- Box text in `body2`; headers in `label`. Sentence case, never upper-case labels.
- Numbers carry units; metrics use `bigNumber` with a `caption` label.
- Nothing under `caption`.

## Parameters

- `accent`: point colour. Default `accent1`, blue. Use `accent2`, teal, for a new or healthy part; `accent5`, rose, for a failure.
- `flow`: `across` (default): left to right. `down`: top to bottom, for layered stacks.
- `variant`: whole-deck theme with `variables({ style: "technical", variant })`. Without one, `body` holds up to four points.
  - `dense`: `body` at 28, `body2` at 24 and `heading` at 32, for a standalone spec or review: tables up to ten rows.

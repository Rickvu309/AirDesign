# Editorial

For research, strategy, culture, brand, annual letters and talks in stories or arguments.

## Identity

Magazine feature. Warm paper, serif headlines, space. Use a sentence and evidence, not density. Feel considered, human, unhurried.

## Layout

- Asymmetric: left word column about half `layout.region.body.w`; evidence or picture right. Do not span slides.
- Open the deck and each new part with one left-aligned `display` sentence centred in a statement slide.
- A quote or number may take a whole slide.
- Simple charts: one series, bar labels, no legend.
- Material pictures: full-bleed or a clean half, never thumbnails.

## Token map

- `background`: warm paper every slide.
- `text`: headlines and body.
- `text2`: captions, notes and source.
- `accent1`: terracotta: one bar, figure or phrase. One per slide.
- `text+70`: other bars or series.
- `text+80`: hairline column dividers and the rule above source.
- `background2`: quiet quote/aside panel.
- `accent2`: second series only. Keep `accent3` off text: too pale on paper.
- Type: `display` statements; `title`; `heading` columns; `body`; `body2` long passages; `caption` source; `label` kicker; `bigNumber` one figure.

## Decoration

- Allowed: hairline rules, square corners, a title kicker (see parameters), italic quotes.
- Not allowed: cards, rounded corners, shadows or `effect`, gradients, icons, white backgrounds, multiple accents on a slide.

## Hierarchy

1. Headline. 2. Evidence, accent on its key part. 3. Supporting passage. 4. Caption and source.

## Typography

- Source Serif 4 SemiBold. `title` at 56, sentence case, at most two lines.
- Inter `body`; lines under about 60 characters.
- Quotes: italic `heading` in the heading font; speaker in `caption` below.
- Nothing under `caption`.

## Parameters

- `accent`: the colour for the point that matters. Default `accent1`, terracotta.
- `kicker`: `on` adds a short upper-case section label above each title in `label` and the accent: "FINDING 2". Default `off` leaves titles alone.
- `density`: `airy` (default): one passage or evidence piece per slide. `standard`: at most four points for a read-ahead.
- `variant`: whole-deck theme with `variables({ style: "editorial", variant })`. Default: terracotta point.
  - `research`: steel blue point and links, not terracotta, for a cooler research tone.

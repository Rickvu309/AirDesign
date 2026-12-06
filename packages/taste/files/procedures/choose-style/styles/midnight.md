# Midnight

For decks shown on a big screen in a dark room: launches, keynotes, vision and roadmap talks, demos.

## Identity

A stage: dark navy, light type and colour that shines against the dark. Use few words, set large; each slide lands one beat. Feel confident and focused.

## Layout

- One beat per slide: a title and at most three short points, one big number, or one picture or diagram.
- A headline number sits in `display` or `bigNumber` with a short label beneath.
- Centre a statement or single number in the body; keep content slides left-aligned.
- Group items in equal-width `background2` panels, each as tall as its content. Fill the remaining body with evidence, never empty panels.
- Screenshots and pictures sit in a panel or go full-bleed.

## Token map

- `background`: every slide.
- `text`: titles, big numbers and body.
- `text2`: labels, notes and source.
- `accent1`: the one point: a bar, figure or word. One per slide.
- `background2`: panels and cards.
- `background2+12`: panel borders and hairlines.
- `text2-45`: every other bar or series.
- `accent2`, `accent3`: second and third series only.
- `positive`, `negative`: change and status.
- Type: `display` for statements, `bigNumber` for figures, `title`, `heading` for panel heads, `body`, `caption` for labels and source.

## Decoration

- Allowed: `background2` panels with `radius.card`, a `stroke.thin` border in `background2+12`, full-bleed pictures.
- Not allowed: glows or any `effect`, gradients, blur, white or light panels, pure black, decorative icons, more than one accent on a slide.

## Hierarchy

1. Beat: statement, number or title.
2. Accent element.
3. At most three supporting points.
4. Labels and source.

## Typography

- Titles in `title`: Inter SemiBold at 56, sentence case. Aim for one line.
- Body in `body`, regular weight: light text on dark looks heavier, so do not bold it.
- Big figures in `bigNumber` or `display`, with a `caption` label in `text2`.
- Nothing under `caption`.

## Parameters

- `accent`: the colour for the point that matters. Default `accent1`, blue. Use `accent3`, amber, for energy or a warning.
- `variant`: a whole-deck theme change with `variables({ style: "midnight", variant })`. Without one, each slide is one beat with at most three points.
  - `growth`: green for the point and blue for the second series, for growth or health.
  - `briefing`: `body` at 28, `body2` at 24 and `heading` at 36, for standalone reading: up to four points.

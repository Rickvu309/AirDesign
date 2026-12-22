# No drawing AirDesign ships carries a decorative accent bar

`accentBars` (`packages/taste/src/accent-bars.ts`) looks at plain marks: a rectangle, a thin frame with no children, or a straight line with no arrowheads, upright or turned 90 degrees, at most 16 px thick, painted solid or with a gradient and never with a picture. A one-sided top or left stroke on a layer that holds words counts too. A mark that is one of a series (a sibling of the same width or height, or a bar at the same place in rows of the same size whose lengths differ) is data, and is left alone unless it lines the slide's or a card's edge.

Each bar it names says what it decorates and whether that is certain:

- **Certain**, and told to agents: a coloured strip along the slide's top or left edge for 80% of it; a coloured mark that starts at a filled or stroked card's corner and lines 95% of its top or left edge, in a card that holds words; a coloured mark at most 120 px and half the text's width, right above or beside heading-size text; a rule of any colour down the left of a quote (words that open with a quotation mark); a coloured one-sided stroke, or any one-sided left stroke on a quote.
- **Our drawings only**: a short coloured mark before body-size words, and a rule of any colour down the left of two or more lines that are not a quote. These look the same as a legend key, a status bar or a bracket, so agents are not told.

Coloured means a theme accent or a saturated colour, never a grey, ink or background. A progress fill, a Gantt or score bar, an axis, a reference line, a table rule, a timeline spine, a divider between two things and a bar chart drawn as rows do not fire (`packages/agent/src/accent-bar-honest.test.ts`, `packages/taste/src/accent-bars.test.ts`); the bars that must fire are in `packages/agent/src/accent-bar-decoration.test.ts`.

The drawing check holds every level for every unit: `units.ts` beside this file adds each bar to a unit's findings, so a drawing that gains one is not the same as gold, and its gold takes a finding only with a reason and a countersign (`tooling/bar/bar-gold.rule.md`). Agents get the certain ones as the `accent-bar` advisory in `findings()`, which never blocks `clean`; the note names the mark, calls it decoration and says what to do instead, and nothing is refused.

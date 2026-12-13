import { grownKits } from "../../../families/services/index.js"
import { BlockPropertyError, items, text } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
import { insurerContexts, insurerSubtitle, insurerTitle } from "./sample.js"
import type { Kit } from "../../../parts/index.js"
import { roomOf } from "../../../families/services/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { drawMap, type Given, keyOf, widthOf } from "./context-map-draw.js"
import { checkInput, mapOf, most, plainLinks, relationships } from "./context-map-model.js"
import { defineBlock } from "../../../families/kit/index.js"
import { rowBox } from "../../../families/services/index.js"

const flat = { t: 0, r: 0, b: 0, l: 0 } as const

const guidance = [
  `Use \`system-landscape\` or \`dependency-map\` for ${plainLinks.split(":")[0]!}.`,
  `Give up to ${String(most.contexts)} bounded contexts, each with its responsibility in does. Type every relationship with a domain-driven design (DDD) pattern. Asymmetric patterns, customer-supplier and upstream-downstream, name their upstream and downstream context, with upstreamPatterns open-host-service or published-language and a downstreamPattern anticorruption-layer or conformist. Symmetric patterns, partnership and shared-kernel, name the two contexts in between.`,
  `A slide draws up to ${String(most.relationships)} relationships between side-by-side contexts in ${String(most.rows)} rows of ${String(most.columns)}; the block places the contexts. The key spells out the role codes. The first relationship with an anticorruption layer is drawn as the one to follow, so list it first among them.`,
].join("\n\n")

const givenOf = (kit: Kit): Given => ({
  pad: kit.number("{sizing.contextMap.pad}"),
  tag: kit.number("{sizing.contextMap.tag}"),
  gap: kit.number("{sizing.contextMap.gap}"),
  gapMost: kit.number("{sizing.contextMap.gap.most}"),
  card: kit.number("{sizing.contextMap.card}"),
  cardLeast: kit.number("{sizing.contextMap.card.least}"),
  row: kit.number("{sizing.contextMap.row}"),
  keyGap: kit.number("{sizing.contextMap.keyGap}"),
})

const widthFor = (
  input: { contexts: Parameters<typeof mapOf>[0]; relationships: Parameters<typeof mapOf>[1] },
  kit: Kit,
) =>
  Math.max(
    kit.number("{sizing.contextMap.minimum.w}"),
    widthOf(kit, givenOf(kit), mapOf(input.contexts, input.relationships)),
  )

export const contextMap = defineBlock({
  name: "context-map",
  evidence: ["A system and the people or systems outside it"],
  family: "architecture-diagrams",
  layout: "graph",
  purpose: "Show how bounded contexts integrate, each relationship typed with its DDD pattern and roles.",
  guidance,
  checkLines: true,
  checkInput,
  minimum: (input, _form, kit) => ({ w: widthFor(input, kit) }),
  props: {
    title: text(insurerTitle, titleMeaning),
    subtitle: text(insurerSubtitle, subtitleMeaning),
    contexts: items(["name", "does"], insurerContexts, { min: 0, max: most.contexts }),
    relationships,
    focus: text(
      "",
      'the relationship to light by its ends, such as "Policy to Claims"; empty lights the first anticorruption layer, none lights nothing',
    ),
  },
  variants: [],
  fill: (_props, kit) => grownKits(kit, ["{sizing.contextMap.pad}", "{sizing.contextMap.row}"]),
  advice: "Split the map around one integration question and repeat shared context names.",
  fitWidth: true,
  build: (input, kit, _form, width): LayoutFrame => {
    const map = mapOf(input.contexts, input.relationships)
    const room = roomOf(kit, width, "{sizing.contextMap.minimum.w}")
    const { frame } = drawMap(kit, givenOf(kit), map, room, input.focus, (note) => {
      throw new BlockPropertyError("focus", `context-map: ${note}`)
    })
    return {
      type: "frame",
      name: "Context map block",
      props: {
        box: rowBox(room, 0),
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{space.200}", padding: flat, align: "top-center" },
      },
      children: [
        chartHeader({ title: input.title.trim(), subtitle: input.subtitle.trim() }, kit),
        frame,
        keyOf(kit, givenOf(kit), map),
      ],
    }
  },
})

import type { Kit } from "../../parts/index.js"
import { inkWidthOf, type ServiceLook, textWidthOf } from "./stage-card.js"
import { type Cell, type Link, lineNeed, type Refuse } from "./stage-wires.js"

type Words = { readonly name: string; readonly role: string; readonly technology: string }

export function columnWidths(
  {
    stages,
    cells,
    wordsAt,
    words: said,
    keyFor,
    look,
    width,
    share,
    stacked,
    dropsFrom,
    verbs,
    baseInset,
    zoneInset,
    refuse,
  }: {
    readonly stages: readonly string[]
    readonly cells: readonly (readonly (readonly Cell[])[])[]
    readonly wordsAt: (cell: Cell) => Words
    readonly words: ReadonlyMap<string, Words>
    readonly keyFor: (name: string) => string
    readonly look: ServiceLook
    readonly width: number
    readonly share: number | undefined
    readonly stacked: boolean
    readonly dropsFrom: (column: number) => readonly Link[]
    readonly verbs: boolean
    readonly baseInset: number
    readonly zoneInset: number
    readonly refuse: Refuse
  },
  kit: Kit,
) {
  const fullWidth = stacked
    ? textWidthOf(
        [...said.values()],
        stages.map((stage) => keyFor(stage)),
        width,
        look,
        share === undefined
          ? kit
          : {
              ...kit,
              number: (reference) =>
                reference === "{sizing.stageService.share}"
                  ? Math.min(share, kit.number(reference))
                  : kit.number(reference),
            },
      )
    : 0
  if (stacked) {
    const widest = (text: string, measure: (word: string) => number) =>
      text.split(/ +/u).some((word) => word !== "" && measure(word) > fullWidth)
    const broken = [...said.entries()].find(
      ([, words]) =>
        widest(words.name, (word) => kit.labelSize(word, "heading", undefined, look.name).w) ||
        widest(words.role, (word) => kit.labelSize(word, look.role).w) ||
        widest(words.technology, (word) => kit.labelSize(word, "caption").w),
    )
    if (broken !== undefined) refuse("elements", `shorten the longest word in ${broken[0]} to fit its column`)
  }
  const rawInks = stages.map((stage, column) =>
    stacked
      ? Math.max(
          look.tile,
          Math.ceil(kit.labelSize(keyFor(stage), "label").w),
          ...cells[column]!.flat().map((cell) => inkWidthOf(wordsAt(cell), fullWidth, look, kit)),
        )
      : 0,
  )
  const textWidths = stages.map((_, column) =>
    stacked
      ? Math.max(
          Math.min(fullWidth, rawInks[column]! + kit.number("{sizing.stageService.wordSlack}")),
          ...dropsFrom(column).map(
            (link) =>
              lineNeed(link, kit, { verbs }) + kit.number("{sizing.stageLayout.labelClearance}") + 2 * zoneInset,
          ),
        )
      : 0,
  )
  const insets = textWidths.map((text) =>
    stacked ? Math.max(baseInset, Math.ceil((text - look.tile) / 2)) : baseInset,
  )
  return { textWidths, rawInks, insets }
}

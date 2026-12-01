import { expect, it, vi } from "vitest"
import type { TemplateNode } from "../block-tree.js"
import type { Kit } from "../parts/define-part.js"
import { kitFor } from "../parts/index.js"
import type { Need } from "../blocks/needs.js"

const outsideTable = Symbol("row drawn outside table.ts")

const nonTables = new Map([
  ["before-and-after", "Arrow-linked before and after cards borrow a header-row for the column heads."],
  ["findings-and-implications", "Arrow-linked finding and implication cards borrow a header-row for the column heads."],
  ["then-and-now", "Arrow-linked period cards use cells as card text, without rows or rules."],
  [
    "keyboard-shortcuts",
    "D63: A grouped list of actions and keys uses row rules, with no column heads or comparison across rows.",
  ],
])

function tableKit(kit: Kit): Kit {
  return {
    part: (...args) => Object.assign(kit.part(...args), { [outsideTable]: undefined }),
  }
}

function tableBuilt<D extends { build: (raw: unknown, kit: Kit, form?: string) => unknown }>(definition: D) {
  return {
    ...definition,
    build: (raw: unknown, kit: Kit, form?: string) => definition.build(raw, tableKit(kit), form),
  }
}

vi.mock("../blocks/table.js", async (original) => {
  const actual = await original<typeof import("../blocks/table.js")>()
  return {
    ...actual,
    ruledHeading: (...[kit, ...args]: Parameters<typeof actual.ruledHeading>) =>
      actual.ruledHeading(tableKit(kit), ...args),
    ruledRows: (...[kit, ...args]: Parameters<typeof actual.ruledRows>) => actual.ruledRows(tableKit(kit), ...args),
    ruledGrid: (...[kit, ...args]: Parameters<typeof actual.ruledGrid>) => actual.ruledGrid(tableKit(kit), ...args),
    pairedFrame: (...[kit, ...args]: Parameters<typeof actual.pairedFrame>) =>
      actual.pairedFrame(tableKit(kit), ...args),
    tableBlock: (...args: Parameters<typeof actual.tableBlock>) => tableBuilt(actual.tableBlock(...args)),
    optionsBlock: (...args: Parameters<typeof actual.optionsBlock>) => tableBuilt(actual.optionsBlock(...args)),
    table: tableBuilt(actual.table),
  }
})

const { blocksByNeed } = await import("../blocks/block-list.js")

function rowsOutsideTable(node: TemplateNode): readonly string[] {
  const part = outsideTable in node ? node[outsideTable] : undefined
  const here = typeof part === "string" ? [`${part} (${node.name})`] : []
  return [...here, ...(node.children?.flatMap(rowsOutsideTable) ?? [])]
}

export function testTableRows(need: Need) {
  for (const block of blocksByNeed[need]) {
    const reason = nonTables.get(block.name)
    it.skipIf(reason !== undefined)(reason === undefined ? block.name : `${block.name}: ${reason}`, () => {
      const base = kitFor(block)
      const kit: Kit = {
        part: (name, props, place) => {
          const node = base.part(name, props, place)
          return name === "header-row" || name === "row" ? Object.assign(node, { [outsideTable]: name }) : node
        },
      }
      for (const form of block.forms) {
        const { frame } = block.build({}, kit, form)
        expect(rowsOutsideTable(frame), `${block.name} (${form}) must assemble these parts through table.ts`).toEqual(
          [],
        )
      }
    })
  }
}

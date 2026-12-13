import { type ColorVar, type NodeId, textFromMarkdown } from "@airdesign/doom"
import { drawBlock, type Child, type LayoutFrame, type Place, type TemplateProps } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { type Control, refuse, type Scope, type Tree } from "./landing-zone-tree.js"

type Rect = { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

const fixed = { w: "fixed", h: "fixed" } as const
const place = (box: Rect): Place => ({ box: { ...box, rotation: 0, flipH: false, flipV: false }, sizing: fixed })
const textPlace = (box: Rect): Place => ({ ...place(box), sizing: { w: "fixed", h: "hug" } })
const frame = (name: string, box: Rect, children: readonly Child[]): LayoutFrame => ({
  type: "frame",
  name,
  props: { ...place(box), layout: { mode: "none" } },
  children,
})

export type LandingSizes = {
  readonly mark: number
  readonly markGap: number
  readonly groupGap: number
  readonly columnGap: number
  readonly split: number
  readonly fork: number
  readonly rank: number
  readonly row: number
  readonly rule: number
  readonly ruleShade: number
  readonly strip: number
  readonly lit: number
  readonly line: number
  readonly openLine: number
  readonly share: number
  readonly slack: number
  readonly ruleAt: number
}

export function focusedControl(tree: Tree, focus: readonly string[] | null): Control | undefined {
  if (focus !== null) {
    const [wanted] = focus
    if (wanted === undefined) return undefined
    const found = tree.controls.find(({ name }) => name.trim().toLowerCase() === wanted.trim().toLowerCase())
    return found ?? refuse("focus", `no guardrail or control is named ${wanted.trim()}: name one from guardrails`)
  }
  const workloads = (control: Control) => reached(tree, control).filter(({ account }) => account.kind === "workload")
  return tree.controls
    .filter((control) => control.scope.kind === "group" && control.confirmed)
    .reduce<Control | undefined>(
      (best, control) =>
        workloads(control).length > (best === undefined ? 0 : workloads(best).length) ? control : best,
      undefined,
    )
}

const within = (scope: Scope, ancestor: Scope) => {
  for (let at: Scope | undefined = scope; at !== undefined; at = at.up) if (at === ancestor) return true
  return false
}

function reached(tree: Tree, control: Control) {
  return control.confirmed ? tree.accounts.filter(({ scope }) => within(scope, control.scope)) : []
}

export function landingLayout(
  tree: Tree,
  { width, height, rows, lit }: { width: number; height: number; rows: number; lit: Control | undefined },
  sizes: LandingSizes,
  kit: Kit,
): LayoutFrame {
  const groupsUnder = (scope: Scope) => tree.groups.filter((group) => group.scope.up === scope)
  const accountsUnder = (scope: Scope) => tree.accounts.filter((account) => account.scope.up === scope)
  const leaves = tree.groups.filter(({ scope }) => groupsUnder(scope).length === 0)
  const columnsOf = (scope: Scope) => Math.max(1, Math.ceil(accountsUnder(scope).length / rows))
  const totalColumns = leaves.reduce((sum, { scope }) => sum + columnsOf(scope), 0)
  const columnW =
    (width - (leaves.length - 1) * sizes.groupGap - (totalColumns - leaves.length) * sizes.columnGap) / totalColumns
  const spans = new Map<Scope, { x: number; w: number }>()
  leaves.reduce((x, { scope }) => {
    const columns = columnsOf(scope)
    const w = columns * columnW + (columns - 1) * sizes.columnGap
    spans.set(scope, { x, w })
    return x + w + sizes.groupGap
  }, 0)
  for (const { scope } of [...tree.groups].reverse()) {
    if (spans.has(scope)) continue
    const parts = groupsUnder(scope).map((child) => spans.get(child.scope)!)
    const x = Math.min(...parts.map((part) => part.x))
    spans.set(scope, { x, w: Math.max(...parts.map((part) => part.x + part.w)) - x })
  }
  const controlsAt = (scope: Scope) => {
    const own = tree.controls.filter((control) => control.scope === scope)
    return [...own.filter((control) => control !== lit), ...own.filter((control) => control === lit)]
  }
  const reach = lit === undefined ? [] : reached(tree, lit)
  const nameOf = (control: Control) => (control.confirmed ? control.name : `${control.name} (scope unconfirmed)`)
  const ruleWords = (control: Control) => {
    const name = nameOf(control)
    if (control !== lit) return name
    const split = name.indexOf(": ")
    return split < 0 ? `**${name}**` : `**${name.slice(0, split)}**\n${name.slice(split + 2)}`
  }
  const textW = (w: number) => w - sizes.mark - sizes.markGap
  const ruleHeight = (control: Control, w: number, small = false) =>
    Math.max(sizes.mark, Math.ceil(kit.labelSize(ruleWords(control), small ? "caption" : "body2", textW(w)).h)) +
    sizes.row

  const disc = (name: string, number: number, look: "lit" | "plain" | "open-lit" | "open"): Child => {
    const open = look === "open" || look === "open-lit"
    const ink: ColorVar = look === "lit" || look === "open-lit" ? "accent1" : "text2"
    const words = textFromMarkdown(String(number), "label")
    const props: TemplateProps = {
      ...place({ x: 0, y: 0, w: sizes.mark, h: sizes.mark }),
      geometry: { kind: "ellipse" },
      fills: [{ kind: "solid", color: { var: open ? "background" : ink } }],
      ...(open
        ? {
            strokes: [{ kind: "solid", color: { var: ink } }],
            stroke: { weight: look === "open-lit" ? sizes.line : sizes.openLine, align: "inside", dash: "solid" },
          }
        : {}),
      text: {
        ...words,
        spans: [{ end: String(number).length, bold: true, color: { var: open ? ink : "background" } }],
        paras: words.paras.map(() => ({ align: "center" as const })),
        alignV: "center",
      },
    }
    return drawBlock({ type: "shape", name, props })
  }

  const ruleRow = (control: Control, box: Rect, small = false): Child =>
    frame(`Guardrail: ${control.key}`, box, [
      disc(`Guardrail mark: ${control.key}`, control.number, control === lit ? "lit" : "plain"),
      kit.part(
        "label",
        { name: `Guardrail words: ${control.key}`, text: ruleWords(control), size: small ? "caption" : "secondary" },
        textPlace({ x: sizes.mark + sizes.markGap, y: 0, w: textW(box.w), h: 0 }),
      ),
    ])

  const fitsLine = (words: string, style: "body" | "body2" | "label", w: number) =>
    words.split(/\s+/u).every((word) => kit.labelSize(`**${word}**`, style).w * sizes.share <= w - sizes.markGap)
  const nameStyle = (scope: Scope, depth: number) =>
    depth === 1 && fitsLine(scope.name, "body", spans.get(scope)!.w)
      ? "body"
      : fitsLine(scope.name, "body2", spans.get(scope)!.w)
        ? "body2"
        : "label"
  const appliedTo = (scope: Scope) =>
    tree.controls.filter((control) => control.scope === scope || (control.confirmed && within(scope, control.scope)))
  const appliesW = Math.ceil(kit.labelSize("Applies", "caption").w) + sizes.markGap
  const marksW = (scope: Scope) => appliedTo(scope).length * (sizes.mark + sizes.markGap)
  const labelled = (scope: Scope) => appliesW + marksW(scope) <= columnW + sizes.markGap
  const stripRows = (scope: Scope) => {
    const count = appliedTo(scope).length
    const room = columnW + sizes.markGap - (labelled(scope) ? appliesW : 0)
    const across = Math.max(1, Math.floor(room / (sizes.mark + sizes.markGap)))
    return Math.max(1, Math.ceil(count / across))
  }
  const stripH = (scope: Scope) => {
    const rows = stripRows(scope)
    return rows * sizes.mark + (rows - 1) * sizes.markGap + (sizes.strip - sizes.mark)
  }
  const depths = Math.max(1, ...tree.groups.map(({ depth }) => depth))
  const rootRules = controlsAt(tree.root)
  const rootNameW = Math.ceil(kit.labelSize(`**${tree.root.name}**`, "body").w) + sizes.slack
  const rootRuleW = (control: Control) =>
    Math.min(
      width / 2,
      Math.ceil(kit.labelSize(ruleWords(control), "body2").w) + sizes.mark + sizes.markGap + sizes.slack,
    )
  const rootH = Math.max(
    Math.ceil(kit.labelSize(`**${tree.root.name}**`, "body").h),
    ...rootRules.map((control) => ruleHeight(control, rootRuleW(control))),
  )
  const bandHeight = (depth: number) => {
    const at = tree.groups.filter((group) => group.depth === depth)
    const name = Math.max(
      ...at.map(({ scope }) =>
        Math.ceil(kit.labelSize(`**${scope.name}**`, nameStyle(scope, depth), spans.get(scope)!.w).h),
      ),
    )
    const rules = Math.max(
      0,
      ...at.map(({ scope }) =>
        controlsAt(scope).reduce((sum, control) => sum + ruleHeight(control, spans.get(scope)!.w), 0),
      ),
    )
    return name + sizes.rule + rules
  }
  const accountH = Math.max(
    ...tree.accounts.map(({ scope }) => {
      const name = kit.labelSize(`**${scope.name}**`, "body2", columnW).h
      const kind = kit.labelSize("Workload", "caption").h
      const local = controlsAt(scope).reduce((sum, control) => sum + ruleHeight(control, columnW, true), 0)
      return Math.ceil(name + kind + local) + sizes.row + stripH(scope)
    }),
  )
  const bands = Array.from({ length: depths }, (_, at) => bandHeight(at + 1))
  const accountsH = rows * accountH + (rows - 1) * sizes.columnGap
  const natural =
    rootH + sizes.split + bands.reduce((sum, h) => sum + h, 0) + (depths - 1) * sizes.rank + sizes.fork + accountsH
  const spare = Math.max(0, height - natural)
  const split = sizes.split + spare / 2
  const fork = sizes.fork + spare / 2
  const tops: number[] = []
  bands.reduce((y, h) => {
    tops.push(y)
    return y + h + sizes.rank
  }, rootH + split)
  const accountsTop = tops.at(-1)! + bands.at(-1)! + fork

  const rootWidth = rootNameW + rootRules.reduce((sum, control) => sum + sizes.groupGap + rootRuleW(control), 0)
  const rootX = Math.max(0, (width - rootWidth) / 2)
  let ruleX = rootX + rootNameW
  const rootChildren: Child[] = [
    kit.part(
      "label",
      { name: `Scope name: ${tree.root.key}`, text: tree.root.name, size: "heading-compact" },
      textPlace({ x: 0, y: 0, w: rootNameW, h: 0 }),
    ),
    ...rootRules.map((control) => {
      const x = ruleX + sizes.groupGap - rootX
      ruleX += sizes.groupGap + rootRuleW(control)
      return ruleRow(control, { x, y: 0, w: rootRuleW(control), h: rootH })
    }),
  ]
  const drawn: Child[] = [frame(`Root: ${tree.root.key}`, { x: rootX, y: 0, w: rootWidth, h: rootH }, rootChildren)]

  for (const { scope, depth } of tree.groups) {
    const span = spans.get(scope)!
    const top = tops[depth - 1]!
    const style = nameStyle(scope, depth)
    const nameH = Math.ceil(kit.labelSize(`**${scope.name}**`, style, span.w).h)
    let y = nameH + sizes.rule
    const rules = controlsAt(scope).map((control) => {
      const h = ruleHeight(control, span.w)
      const row = ruleRow(control, { x: 0, y, w: span.w, h: h - sizes.row })
      y += h
      return row
    })
    const hairline: TemplateProps = {
      ...place({ x: 0, y: nameH + sizes.ruleAt, w: span.w, h: sizes.openLine }),
      geometry: { kind: "rect" },
      fills: [{ kind: "solid", color: { var: "text2" }, opacity: sizes.ruleShade }],
    }
    drawn.push(
      frame(`Group: ${scope.key}`, { x: span.x, y: top, w: span.w, h: Math.max(y, nameH + sizes.rule) }, [
        kit.part(
          "label",
          {
            name: `Group name: ${scope.key}`,
            text: scope.name,
            size: style === "body" ? "heading-compact" : "subheading",
          },
          textPlace({ x: 0, y: 0, w: span.w, h: 0 }),
        ),
        drawBlock({ type: "shape", name: `Group rule: ${scope.key}`, props: hairline }),
        ...rules,
      ]),
    )
  }

  for (const leaf of leaves) {
    const span = spans.get(leaf.scope)!
    const columns = columnsOf(leaf.scope)
    for (const [at, { account, scope }] of accountsUnder(leaf.scope).entries()) {
      const x = span.x + (at % columns) * (columnW + sizes.columnGap)
      const y = accountsTop + Math.floor(at / columns) * (accountH + sizes.columnGap)
      const nameH = Math.ceil(kit.labelSize(`**${scope.name}**`, "body2", columnW).h)
      const kindH = Math.ceil(kit.labelSize("Workload", "caption").h)
      let ruleY = nameH + kindH + sizes.row
      const local = controlsAt(scope).map((control) => {
        const h = ruleHeight(control, columnW, true)
        const row = ruleRow(control, { x: 0, y: ruleY, w: columnW, h: h - sizes.row }, true)
        ruleY += h
        return row
      })
      const applied = appliedTo(scope)
      const strip = stripH(scope)
      const stripFrame: LayoutFrame = {
        type: "frame",
        name: `Control strip: ${scope.key}`,
        props: {
          ...place({ x: 0, y: accountH - strip, w: columnW, h: strip }),
          layout: {
            mode: "row",
            gap: sizes.markGap,
            padding: { t: 0, r: 0, b: 0, l: 0 },
            align: "center-left",
            wrap: true,
          },
        },
        children: [
          ...(applied.length === 0 || !labelled(scope)
            ? []
            : [
                kit.part(
                  "label",
                  { name: `Applies: ${scope.key}`, text: "Applies", size: "caption", emphasis: "muted", fit: "hug" },
                  { sizing: { w: "hug", h: "hug" } },
                ),
              ]),
          ...applied.map((control) =>
            disc(
              `Control ${String(control.number)}: ${scope.key}`,
              control.number,
              control === lit ? "open-lit" : "open",
            ),
          ),
        ],
      }
      drawn.push(
        frame(`Account: ${scope.key}`, { x, y, w: columnW, h: accountH }, [
          kit.part(
            "label",
            { name: `Account name: ${scope.key}`, text: scope.name, size: "subheading" },
            textPlace({ x: 0, y: 0, w: columnW, h: 0 }),
          ),
          kit.part(
            "label",
            {
              name: `Account type: ${scope.key}`,
              text: account.kind === "shared" ? "Shared service" : "Workload",
              size: "caption",
              emphasis: "muted",
            },
            textPlace({ x: 0, y: nameH, w: columnW, h: 0 }),
          ),
          ...local,
          stripFrame,
        ]),
      )
    }
  }

  const line = (name: string, from: string, to: string, lighted: boolean): Child => {
    const props: TemplateProps = {
      strokes: [{ kind: "solid", color: { var: lighted ? "accent1" : "text2" } }],
      stroke: { weight: lighted ? sizes.lit : sizes.line, align: "center", dash: "solid" },
      geometry: {
        kind: "line",
        start: { node: from as NodeId, site: "b" },
        end: { node: to as NodeId, site: "t" },
        route: "elbow",
        arrows: ["none", "none"],
      },
    }
    return drawBlock({ type: "shape", name, props })
  }
  const forked = lit !== undefined && lit.scope.kind === "group" && groupsUnder(lit.scope).length > 0
  const lines: Child[] = tree.groups
    .filter(({ scope }) => !(forked && scope.up === lit.scope))
    .map(({ scope }) =>
      line(
        `Hierarchy: ${scope.up!.key} to ${scope.key}`,
        scope.up!.kind === "root" ? `Root: ${scope.up!.key}` : `Group: ${scope.up!.key}`,
        `Group: ${scope.key}`,
        false,
      ),
    )
  if (lit !== undefined && lit.scope.kind !== "account") {
    const children = groupsUnder(lit.scope)
    const targets =
      lit.scope.kind === "group" && children.length > 0
        ? children.map(({ scope }) => `Group: ${scope.key}`)
        : lit.scope.kind === "group"
          ? reach.map(({ scope }) => `Account: ${scope.key}`)
          : []
    for (const target of targets)
      lines.push(
        line(`Reach: ${lit.key} to ${target.slice(target.indexOf(": ") + 2)}`, `Guardrail: ${lit.key}`, target, true),
      )
  }
  return frame("Hierarchy", { x: 0, y: 0, w: width, h: accountsTop + accountsH }, [...drawn, ...lines])
}

import { choice, counts, drawBlock, filled, text, type Property } from "../../../tree/index.js"
import type { Child, LayoutFrame } from "../../../tree/index.js"
import {
  type Account,
  type Group,
  type Guardrail,
  haldenAccounts,
  haldenGroups,
  haldenGuardrails,
  haldenRoot,
  haldenSubtitle,
  haldenTitle,
} from "./sample.js"
import type { Kit } from "../../../parts/index.js"
import { chartHeader, subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { type Control, poster, refuse, said, slide, type Scope, type Tree, treeOf } from "./landing-zone-tree.js"

const reading = counts({ stem: 5, matches: 2 })
const sizes = ["auto", "slide", "poster"] as const
const kinds = ["shared", "workload"] as const
const flat = { t: 0, r: 0, b: 0, l: 0 } as const
const origin = { x: 0, y: 0, w: 0, h: 0, rotation: 0, flipH: false, flipV: false } as const

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === "object" && value !== null && !Array.isArray(value)
const isName = (value: unknown): value is string => typeof value === "string"
const only = (value: Readonly<Record<string, unknown>>, fields: readonly string[]) =>
  Object.keys(value).every((field) => fields.includes(field))

const groups: Property<readonly Group[]> = {
  type: "ordered groups (organizational units, management groups or folders), each { name, parent? } where parent names a group; at most two ranks under the root",
  default: haldenGroups,
  accepts: (value): value is readonly Group[] =>
    Array.isArray(value) &&
    value.every(
      (group) =>
        isRecord(group) &&
        isName(group.name) &&
        (group.parent === undefined || isName(group.parent)) &&
        only(group, ["name", "parent"]),
    ),
}

const accounts: Property<readonly Account[]> = {
  type: "accounts, subscriptions or projects, each { name, group, kind: shared or workload, controls: [local control name, ...] }",
  default: haldenAccounts,
  accepts: (value): value is readonly Account[] =>
    Array.isArray(value) &&
    value.every(
      (account) =>
        isRecord(account) &&
        isName(account.name) &&
        isName(account.group) &&
        kinds.some((kind) => kind === account.kind) &&
        Array.isArray(account.controls) &&
        account.controls.every(isName) &&
        only(account, ["name", "group", "kind", "controls"]),
    ),
}

const guardrails: Property<readonly Guardrail[]> = {
  type: "guardrails, each { name, scope, confirmed? } where scope names the root, a group or an account; confirmed: false keeps it out of the inherited lists",
  default: haldenGuardrails,
  accepts: (value): value is readonly Guardrail[] =>
    Array.isArray(value) &&
    value.every(
      (guardrail) =>
        isRecord(guardrail) &&
        isName(guardrail.name) &&
        isName(guardrail.scope) &&
        (guardrail.confirmed === undefined || typeof guardrail.confirmed === "boolean") &&
        only(guardrail, ["name", "scope", "confirmed"]),
    ),
}

const people = "people reporting lines: use org-chart"
const tenants = "tenants sharing resources: use tenancy-model"

function checkInput(raw: unknown) {
  if (!isRecord(raw)) return
  if (["posts", "people", "reports", "manager", "managers"].some((field) => Object.hasOwn(raw, field)))
    refuse("groups", people)
  if (["tenants", "tenant", "isolation", "resources", "pools"].some((field) => Object.hasOwn(raw, field)))
    refuse("accounts", tenants)
  const empty = (field: string) => Object.hasOwn(raw, field) && (!Array.isArray(raw[field]) || raw[field].length === 0)
  if (empty("groups"))
    refuse("groups", "give the management groups, folders or organizational units between the root and the accounts")
  if (empty("accounts")) refuse("accounts", "give the accounts, subscriptions or projects under the groups")
  const tree = Object.hasOwn(raw, "groups") && Object.hasOwn(raw, "accounts")
  if (empty("guardrails") || (tree && !Object.hasOwn(raw, "guardrails")))
    refuse(
      "guardrails",
      "give at least one guardrail with the scope it is assigned at. A tree without guardrails shows no governance",
    )
}

type Input = {
  readonly size: (typeof sizes)[number]
  readonly groups: readonly Group[]
  readonly accounts: readonly Account[]
}

const leafGroups = ({ groups: list }: Pick<Input, "groups">) =>
  list.filter(({ name }) => !list.some(({ parent }) => parent !== undefined && said(parent) === said(name)))

function columnsOf(input: Pick<Input, "groups" | "accounts">, rows: number) {
  return leafGroups(input).map(
    (group) =>
      Math.ceil(input.accounts.filter(({ group: home }) => said(home) === said(group.name)).length / rows) || 1,
  )
}

function fitsSlide(input: Input) {
  return (
    input.groups.length <= slide.groups &&
    input.groups.every(({ parent }) => parent === undefined || parent.trim() === "") &&
    input.accounts.length <= slide.accounts
  )
}

function fitsPoster(input: Input) {
  return (
    input.groups.length <= poster.groups &&
    input.accounts.length <= poster.accounts &&
    columnsOf(input, poster.rows).reduce((sum, columns) => sum + columns, 0) <= poster.across
  )
}

function formOf(input: Input) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fitsSlide(input) ? "poster" : undefined
}

function narrowest(input: Pick<Input, "groups" | "accounts">, kit: Kit) {
  const columns = columnsOf(input, 1)
  const span =
    columns.reduce((sum, across) => sum + boxWidth(across, kit), 0) + (columns.length - 1) * kit.number("{space.150}")
  return Math.max(kit.number("{sizing.landingZone.minimum.w}"), Math.ceil(span))
}

function mark(kit: Kit, name: string, number: number, assigned: boolean): Child {
  return kit.part("status-mark", {
    name,
    treatment: "step-number",
    step: number,
    stepState: assigned ? "current" : "later",
    size: "regular",
  })
}

function railRows(kit: Kit, controls: readonly Control[], scope: Scope): readonly Child[] {
  return controls
    .filter((control) => control.scope === scope)
    .map((control) => ({
      type: "frame",
      name: `Guardrail: ${control.key}`,
      props: {
        sizing: { w: "fill", h: "hug" },
        layout: { mode: "row", gap: "{space.100}", padding: flat, align: "top-left" },
      },
      children: [
        mark(kit, `Guardrail mark: ${control.key}`, control.number, true),
        kit.part(
          "label",
          {
            name: `Guardrail name: ${control.key}`,
            text: control.confirmed ? control.name : `${control.name} (scope unconfirmed)`,
            size: "caption",
          },
          { sizing: { w: "fill", h: "hug" } },
        ),
      ],
    }))
}

function stripOf(kit: Kit, controls: readonly Control[], scope: Scope): Child {
  const ancestors: Scope[] = []
  for (let up = scope.up; up !== undefined; up = up.up) ancestors.push(up)
  const applied = controls.filter(
    (control) => control.scope === scope || (control.confirmed && ancestors.includes(control.scope)),
  )
  return {
    type: "frame",
    name: `Control strip: ${scope.key}`,
    props: {
      sizing: { w: "fill", h: "hug" },
      layout: { mode: "row", gap: "{space.075}", padding: flat, align: "center-left", wrap: true },
    },
    children: [
      ...(applied.length === 0
        ? []
        : [
            kit.part(
              "label",
              { name: `Applies: ${scope.key}`, text: "Applies", size: "caption", emphasis: "muted", fit: "hug" },
              { sizing: { w: "hug", h: "hug" } },
            ),
          ]),
      ...applied.map((control) =>
        mark(kit, `Control ${String(control.number)}: ${scope.key}`, control.number, control.scope === scope),
      ),
    ],
  }
}

function accountCard(kit: Kit, tree: Tree, account: Account, scope: Scope): Child {
  const shared = account.kind === "shared"
  return kit.part(
    "titled-box",
    {
      name: `Account: ${scope.key}`,
      title: account.name.trim(),
      size: "caption",
      spacing: "compact",
    },
    {
      sizing: { w: "fixed", h: "fill", minW: "{sizing.landingZone.card}", maxW: "{sizing.landingZone.card}" },
      children: [
        kit.part(
          "label",
          {
            name: `Account type: ${scope.key}`,
            text: shared ? "Shared service" : "Workload",
            size: "caption",
            emphasis: "muted",
          },
          { sizing: { w: "fill", h: "hug" } },
        ),
        ...railRows(kit, tree.controls, scope),
        stripOf(kit, tree.controls, scope),
      ],
    },
  )
}

const scopeName = (scope: Scope) => `${scope.kind === "root" ? "Root" : "Group"}: ${scope.key}`

function scopeNode(kit: Kit, tree: Tree, scope: Scope, rank: number, width: number): Child {
  return kit.part(
    "panel",
    { name: scopeName(scope), title: "", density: "compact" },
    {
      sizing: { w: "hug", h: "hug", maxW: width },
      graph: { rank },
      children: [
        {
          type: "frame",
          name: `Scope row: ${scope.key}`,
          props: {
            sizing: { w: "hug", h: "hug" },
            layout: { mode: "row", gap: "{gap.group}", padding: flat, align: "top-left" },
          },
          children: [
            kit.part(
              "label",
              { name: `Scope name: ${scope.key}`, text: scope.name, size: "subheading", fit: "hug" },
              { sizing: { w: "hug", h: "hug" } },
            ),
            ...railRows(kit, tree.controls, scope),
          ],
        },
      ],
    },
  )
}

const boxWidth = (across: number, kit: Kit) =>
  across * kit.number("{sizing.landingZone.card}") +
  (across - 1) * kit.number("{space.200}") +
  2 * kit.number("{part.titled-box.compact.inset}")

function leafBox(kit: Kit, tree: Tree, scope: Scope, across: number, content: readonly Child[]): Child {
  const width = boxWidth(across, kit)
  return kit.part(
    "titled-box",
    { name: scopeName(scope), title: scope.name, size: "caption", spacing: "compact" },
    {
      sizing: { w: "hug", h: "hug", minW: width, maxW: width },
      graph: { rank: tree.leafRank },
      children: [...railRows(kit, tree.controls, scope), ...content],
    },
  )
}

function litScopes(tree: Tree, title: string): ReadonlySet<Scope> {
  const stems = (words: string) =>
    new Set((words.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []).map((word) => word.slice(0, reading.stem)))
  const heading = stems(title)
  const scored = tree.controls.map((control) => ({
    control,
    score: [...stems(control.name)].filter((stem) => heading.has(stem)).length,
  }))
  const best = Math.max(0, ...scored.map(({ score }) => score))
  const chosen = best < reading.matches ? undefined : scored.find(({ score }) => score === best)!.control.scope
  const lit = new Set<Scope>()
  for (let scope = chosen; scope !== undefined; scope = scope.up) lit.add(scope)
  return lit
}

function drawing(kit: Kit, tree: Tree, rows: number, width: number, lit: ReadonlySet<Scope>): readonly Child[] {
  const leaves = tree.groups.filter(
    ({ scope }) =>
      !tree.groups.some((other) => other.scope.up === scope) && tree.accounts.some((each) => each.scope.up === scope),
  )
  const nodes: Child[] = [scopeNode(kit, tree, tree.root, 0, width)]
  for (const { scope, depth } of tree.groups) {
    const leaf = leaves.some((each) => each.scope === scope)
    if (!leaf) {
      nodes.push(scopeNode(kit, tree, scope, depth, width))
      continue
    }
    const held = tree.accounts.filter((each) => each.scope.up === scope)
    const across = Math.ceil(held.length / rows)
    const cards: LayoutFrame = {
      type: "frame",
      name: `Accounts: ${scope.key}`,
      props: {
        sizing: { w: "hug", h: "hug" },
        layout: {
          mode: "grid",
          columns: Array.from({ length: across }, () => "hug" as const),
          rows: Array.from({ length: Math.ceil(held.length / across) }, () => "hug" as const),
          gap: "{space.200}",
          padding: flat,
        },
      },
      children: held.map(({ account, scope: accountScope }, at) => {
        const card = accountCard(kit, tree, account, accountScope) as LayoutFrame
        return { ...card, props: { ...card.props, cell: { row: Math.floor(at / across), col: at % across } } }
      }),
    }
    nodes.push(leafBox(kit, tree, scope, across, [cards]))
  }
  const lines = tree.groups.map(({ scope }) => {
    const line = kit.part("arrow", {
      name: `Hierarchy: ${scope.up!.key} to ${scope.key}`,
      from: scopeName(scope.up!),
      to: scopeName(scope),
      direction: "down",
      heads: "none",
      emphasis: lit.has(scope) ? "emphasised" : "default",
    })
    const stroke = line.props?.stroke
    return lit.has(scope) && typeof stroke === "object"
      ? drawBlock({
          type: line.type,
          name: line.name,
          props: { ...line.props, stroke: { ...stroke, weight: kit.number("{sizing.landingZone.lit}") } },
        })
      : line
  })
  const graph: LayoutFrame = {
    type: "frame",
    name: "Hierarchy",
    props: {
      sizing: { w: "hug", h: "hug" },
      layout: {
        mode: "graph",
        direction: "down",
        arrange: "tree",
        rankGap: "{space.400}",
        gap: "{space.150}",
        padding: flat,
      },
    },
    children: [...nodes, ...lines],
  }
  return [graph]
}

const guidance = [
  "Use `org-chart` for people reporting lines and `tenancy-model` for tenants sharing resources.",
  `Give the organization root, the groups (organizational units, management groups or folders) with each one's parent, up to two ranks deep, and the accounts, subscriptions or projects in the lowest groups, each marked shared or workload. A group holds either groups or accounts. A slide holds ${String(slide.groups)} groups and ${String(slide.accounts)} accounts; size auto moves a larger zone to the poster, which holds ${String(poster.groups)} groups and ${String(poster.accounts)} accounts.`,
  `Give at least one guardrail and the scope it is assigned at: the root, a group or an account. Every account below inherits it. List an account's own controls in its controls. Set confirmed: false on a guardrail whose scope is not yet known. Up to ${String(slide.controls)} guardrails and controls in all; write each as a short rule, such as "Deny leaving the organization".`,
].join("\n\n")

export const landingZone = defineBlock({
  name: "landing-zone",
  evidence: ["Nested, stacked or ranked levels"],
  family: "architecture-diagrams",
  layout: "graph",
  purpose: "Show how cloud accounts are governed by groups and guardrails inherited from the root.",
  guidance,
  checkLines: true,
  checkInput,
  formOf,
  minimum: (input, _form, kit) =>
    formOf(input) === "poster"
      ? { w: "{sizing.zonePoster.w}", h: "{sizing.zonePoster.h}" }
      : { w: narrowest(input, kit) },
  props: {
    size: choice(sizes, "auto"),
    title: text(haldenTitle, titleMeaning),
    subtitle: text(haldenSubtitle, subtitleMeaning),
    root: filled(haldenRoot, "the organization root, tenant root or organization node"),
    groups,
    accounts,
    guardrails,
  },
  variants: [],
  advice: "Split the landing zone by management branch over two slides.",
  build: (input, kit): LayoutFrame => {
    const { title, subtitle, root, groups: groupList, accounts: accountList, guardrails: rails } = input
    if (rails.length === 0) refuse("guardrails", "give at least one guardrail with the scope it is assigned at")
    const tree = treeOf(root, groupList, accountList, rails)
    if (tree.controls.length > slide.controls)
      refuse(
        "guardrails",
        `draw up to ${String(slide.controls)} guardrails and controls in all: split it into two diagrams`,
      )
    const header = chartHeader({ title: title.trim(), subtitle: subtitle.trim() }, kit)
    if (formOf(input) === "poster") {
      if (!fitsPoster(input))
        refuse(
          "accounts",
          `the poster fits up to ${String(poster.groups)} groups and ${String(poster.accounts)} accounts in two rows of ${String(poster.across)}. To fit it, split it into two diagrams by management branch`,
        )
      const w = kit.number("{sizing.zonePoster.w}")
      return {
        type: "frame",
        name: "Landing zone poster",
        props: {
          box: { ...origin, w, h: "{sizing.zonePoster.h}" },
          sizing: { w: "fixed", h: "fixed", minW: w, minH: "{sizing.zonePoster.h}" },
          layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "center-center" },
        },
        children: [
          header,
          ...drawing(kit, tree, accountList.length > poster.across ? poster.rows : 1, w, litScopes(tree, title)),
        ],
      }
    }
    if (!fitsSlide(input)) refuse("size", "use auto or poster for a larger landing zone")
    return {
      type: "frame",
      name: "Landing zone",
      props: {
        box: { ...origin, w: "{layout.region.body.w}" },
        sizing: { w: "fixed", h: "hug" },
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-center" },
      },
      children: [header, ...drawing(kit, tree, 1, narrowest(input, kit), litScopes(tree, title))],
    }
  },
})

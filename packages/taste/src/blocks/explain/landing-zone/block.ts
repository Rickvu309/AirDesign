import { choice, filled, text, type Property } from "../../../tree/index.js"
import type { LayoutFrame } from "../../../tree/index.js"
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
import { poster, refuse, said, slide, treeOf } from "./landing-zone-tree.js"
import { focusedControl, type LandingSizes, landingLayout } from "./landing-zone-layout.js"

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
  const total = columns.reduce((sum, across) => sum + across, 0)
  const span =
    total * kit.number("{sizing.landingZone.column}") +
    (columns.length - 1) * kit.number("{sizing.landingZone.groupGap}") +
    (total - columns.length) * kit.number("{sizing.landingZone.columnGap}")
  return Math.max(kit.number("{sizing.landingZone.minimum.w}"), Math.ceil(span))
}

const focusProp: Property<readonly string[] | null> = {
  type: "null to light the group guardrail that reaches the most workload accounts, [] for none, or the name of one guardrail or control to light from its assignment to every account it reaches",
  default: null,
  accepts: (value): value is readonly string[] | null =>
    value === null || (Array.isArray(value) && value.length <= 1 && value.every((name) => typeof name === "string")),
}

function sizesOf(kit: Kit): LandingSizes {
  return {
    mark: kit.number("{sizing.landingZone.mark}"),
    markGap: kit.number("{sizing.landingZone.markGap}"),
    groupGap: kit.number("{sizing.landingZone.groupGap}"),
    columnGap: kit.number("{sizing.landingZone.columnGap}"),
    split: kit.number("{sizing.landingZone.split}"),
    fork: kit.number("{sizing.landingZone.fork}"),
    rank: kit.number("{sizing.landingZone.rank}"),
    row: kit.number("{sizing.landingZone.row}"),
    rule: kit.number("{sizing.landingZone.rule}"),
    ruleShade: kit.number("{sizing.landingZone.ruleShade}"),
    strip: kit.number("{sizing.landingZone.strip}"),
    lit: kit.number("{sizing.landingZone.lit}"),
    line: kit.number("{stroke.regular}"),
    openLine: kit.number("{stroke.thin}"),
    share: kit.number("{sizing.landingZone.share}"),
    slack: kit.number("{sizing.landingZone.slack}"),
    ruleAt: kit.number("{sizing.landingZone.ruleAt}"),
  }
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
  fitWidth: true,
  fitHeight: true,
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
    focus: focusProp,
  },
  variants: [],
  advice: "Split the landing zone by management branch over two slides.",
  build: (input, kit, _form, roomW, roomH): LayoutFrame => {
    const { title, subtitle, root, groups: groupList, accounts: accountList, guardrails: rails, focus } = input
    if (rails.length === 0) refuse("guardrails", "give at least one guardrail with the scope it is assigned at")
    const tree = treeOf(root, groupList, accountList, rails)
    if (tree.controls.length > slide.controls)
      refuse(
        "guardrails",
        `draw up to ${String(slide.controls)} guardrails and controls in all: split it into two diagrams`,
      )
    const header = chartHeader({ title: title.trim(), subtitle: subtitle.trim() }, kit)
    const lit = focusedControl(tree, focus)
    const drawing = (w: number, h: number, rows: number) => {
      const headed =
        (title.trim() === "" ? 0 : kit.labelSize(`**${title.trim()}**`, "body", w).h) +
        (subtitle.trim() === "" ? 0 : kit.labelSize(subtitle.trim(), "body2", w).h) +
        kit.number("{gap.group}")
      return landingLayout(tree, { width: w, height: Math.floor(h - headed), rows, lit }, sizesOf(kit), kit)
    }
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
          drawing(w, kit.number("{sizing.zonePoster.h}"), accountList.length > poster.across ? poster.rows : 1),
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
        layout: { mode: "column", gap: "{gap.group}", padding: flat, align: "top-left" },
      },
      children: [
        header,
        drawing(
          Math.max(narrowest(input, kit), roomW ?? kit.number("{layout.region.body.w}")),
          roomH ?? kit.number("{layout.region.body.h}"),
          1,
        ),
      ],
    }
  },
})

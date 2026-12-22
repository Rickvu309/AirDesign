import { BlockPropertyError, counts, keysOf, quote, advise } from "../../../tree/index.js"
import type { Account, Group, Guardrail } from "./sample.js"

export const slide = counts({ groups: 3, ranks: 1, accounts: 6, controls: 9 })
export const poster = counts({ groups: 7, ranks: 2, accounts: 12, across: 6, rows: 2, controls: 9 })

export function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `landing-zone: ${note}`)
}

export type Scope = {
  readonly key: string
  readonly name: string
  readonly kind: "root" | "group" | "account"
  readonly up: Scope | undefined
}
export type Control = {
  readonly number: number
  readonly key: string
  readonly name: string
  readonly scope: Scope
  readonly confirmed: boolean
}
export type Tree = {
  readonly root: Scope
  readonly groups: readonly { readonly group: Group; readonly scope: Scope; readonly depth: number }[]
  readonly accounts: readonly { readonly account: Account; readonly scope: Scope }[]
  readonly controls: readonly Control[]
  readonly leafRank: number
}

export const said = (name: string) => name.trim().toLowerCase()

export function treeOf(
  rootName: string,
  groupList: readonly Group[],
  accountList: readonly Account[],
  rails: readonly Guardrail[],
) {
  const names = [rootName, ...groupList.map(({ name }) => name), ...accountList.map(({ name }) => name)]
  if (names.some((name) => name.trim() === "")) refuse("groups", "name the root, every group and every account")
  const seen = new Set<string>()
  for (const name of names) {
    if (seen.has(said(name))) refuse("groups", `give ${name.trim()} one place: each name appears once`)
    seen.add(said(name))
  }
  const keys = keysOf(names.map((name) => name.trim()))
  const root: Scope = { key: keys[0]!, name: rootName.trim(), kind: "root", up: undefined }
  const byName = new Map<string, Scope>([[said(rootName), root]])
  const placed: { group: Group; scope: Scope; depth: number }[] = []
  const pending = groupList.map((group, at) => ({ group, key: keys[at + 1]! }))
  for (const { group } of pending) {
    if (group.parent !== undefined && !groupList.some(({ name }) => said(name) === said(group.parent!)))
      refuse("groups", `${group.name.trim()} has parent ${group.parent.trim()}, which names no group`)
  }
  const depthOf = (group: Group, trail: readonly string[] = []): number => {
    if (group.parent === undefined || group.parent.trim() === "") return 1
    if (trail.includes(said(group.name))) refuse("groups", `${group.name.trim()} is its own ancestor: break the loop`)
    const parent = groupList.find(({ name }) => said(name) === said(group.parent!))!
    return 1 + depthOf(parent, [...trail, said(group.name)])
  }
  const order = (parent: string | undefined): void => {
    for (const { group, key } of pending) {
      const up = group.parent === undefined || group.parent.trim() === "" ? undefined : said(group.parent)
      if (up !== parent) continue
      const depth = depthOf(group)
      if (depth > poster.ranks)
        advise(
          "groups",
          "block-count",
          `${quote(group.name.trim())} sits ${String(depth)} ranks under the root, and a landing zone reads well with ${String(poster.ranks)}. Split it by management branch.`,
        )
      const scope: Scope = { key, name: group.name.trim(), kind: "group", up: up === undefined ? root : byName.get(up) }
      byName.set(said(group.name), scope)
      placed.push({ group, scope, depth })
      order(said(group.name))
    }
  }
  order(undefined)
  if (placed.length !== groupList.length) refuse("groups", "give every group a parent that leads to the root")
  const accountsIn = (group: Group) => accountList.filter(({ group: home }) => said(home) === said(group.name))
  const placedAccounts: { account: Account; scope: Scope }[] = []
  for (const account of accountList) {
    if (!groupList.some(({ name }) => said(name) === said(account.group)))
      refuse("accounts", `${quote(account.name)} is in ${quote(account.group)}, which names no group`)
  }
  for (const { group, scope } of placed) {
    const children = groupList.filter(({ parent }) => parent !== undefined && said(parent) === said(group.name))
    const held = accountsIn(group)
    if (children.length > 0 && held.length > 0)
      refuse(
        "accounts",
        `${group.name.trim()} holds both groups and accounts: move ${held[0]!.name.trim()} into a child group`,
      )
    if (children.length === 0 && held.length === 0)
      advise(
        "groups",
        "block-form",
        `${quote(group.name.trim())} holds nothing. Give it an account or a child group, or leave it out.`,
      )
    for (const account of held) {
      const at = accountList.indexOf(account)
      const accountScope: Scope = {
        key: keys[1 + groupList.length + at]!,
        name: account.name.trim(),
        kind: "account",
        up: scope,
      }
      byName.set(said(account.name), accountScope)
      placedAccounts.push({ account, scope: accountScope })
    }
  }
  const unnamed = rails.find(({ name }) => name.trim() === "")
  if (unnamed !== undefined) refuse("guardrails", "name every guardrail")
  for (const rail of rails) {
    if (!byName.has(said(rail.scope)))
      refuse(
        "guardrails",
        `${rail.name.trim()} is assigned at ${rail.scope.trim() === "" ? "no scope" : rail.scope.trim()}, which names nothing: name the root, a group or an account, or set confirmed: false at the closest known scope`,
      )
  }
  const scopes = [root, ...placed.map(({ scope }) => scope), ...placedAccounts.map(({ scope }) => scope)]
  const found: Omit<Control, "number" | "key">[] = []
  for (const scope of scopes) {
    for (const rail of rails)
      if (byName.get(said(rail.scope)) === scope)
        found.push({ name: rail.name.trim(), scope, confirmed: rail.confirmed !== false })
    const own = placedAccounts.find((each) => each.scope === scope)
    for (const name of own?.account.controls ?? []) {
      if (name.trim() === "") refuse("accounts", `name every control on ${quote(scope.name)}`)
      found.push({ name: name.trim(), scope, confirmed: true })
    }
  }
  const controlKeys = keysOf(
    found.map(({ name, scope }) => (scope.kind === "account" ? `${name} on ${scope.key}` : name)),
  )
  const controls: Control[] = found.map((control, at) => ({ ...control, number: at + 1, key: controlKeys[at]! }))
  const leafRank = Math.max(...placed.map(({ depth }) => depth))
  return { root, groups: placed, accounts: placedAccounts, controls, leafRank } satisfies Tree
}

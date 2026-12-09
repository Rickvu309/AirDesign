import { pairingsBox, sizeBox } from "./prove-edits.mjs"
import { guardsBox } from "./prove-guards.mjs"
import { huntSeeds, seedsBox } from "./prove-seeds.mjs"

const here = ".agents/skills/verify-airdesign/bin"

export const editChecks = (short) => ({
  pairings: {
    shows: (ctx) =>
      `node ${here}/edit-pairings.mjs --main <tree at ${short(ctx)}> --head <tree at the head>: every scenario in ${here}/edit-scenarios.mjs, two tabs and the server in every pairing of main and head, a reload crossing both ways, a rollback and a deploy`,
    limit: 300,
    run: pairingsBox,
  },
  size: {
    shows: (ctx) =>
      `node ${here}/edit-size.mjs --main <tree at ${short(ctx)}> --head <tree at the head>: every scenario at 1,000 and 4,950 layers, each request's writes, bytes and landing time; fails past the server's body limit or 2x main`,
    limit: 400,
    run: sizeBox,
  },
  seeds: {
    shows: (ctx) =>
      `pnpm storm --json, then pnpm storm --seeds ${String(ctx.count ?? huntSeeds)} --from <seed from the head's hash>${ctx.minutes === undefined ? "" : ` (or --minutes ${String(ctx.minutes)} on the head and as many on main)`}, in a tree at ${short(ctx)} and one at the head`,
    limit: (ctx) => (ctx.minutes === undefined ? 600 : Math.ceil(ctx.minutes * 60 * 2 + 300)),
    run: seedsBox,
  },
  guards: {
    shows: (ctx) =>
      `node tooling/vitest/guards-on-base.mjs --base ${short(ctx)} in a tree at the head: each test, storm rule and model replay the diff adds or changes, on the base's product code`,
    limit: 900,
    run: guardsBox,
  },
})

export function readEditFlags(flags, refuse) {
  if (flags.seeds) flags.set ??= "EDITS"
  if (flags.seeds) flags.only ??= "seeds"
  for (const name of ["minutes", "count", "from"]) {
    if (flags[name] === undefined) continue
    if (!/^\d+(?:\.\d+)?$/.test(flags[name]) || (name !== "minutes" && !/^\d+$/.test(flags[name])))
      refuse(`--${name} takes a number`)
    flags[name] = Number(flags[name])
  }
}

export const againFlags = (flags) =>
  ["base", "head", "minutes", "count", "from"]
    .filter((name) => flags[name] !== undefined)
    .map((name) => ` --${name} ${String(flags[name])}`)
    .join("")

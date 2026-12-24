import { lastJson, plain, tail } from "./prove-readers.mjs"

const here = ".agents/skills/verify-airdesign/bin"
const short = (ctx) => ctx.base?.slice(0, 12) ?? "<base>"

const viewsBox = async (ctx) => {
  const { proveViews } = await import("./prove-views.mjs")
  const done = await proveViews({
    repo: ctx.repo,
    what: ctx.views,
    styles: ctx.style?.split(",").filter(Boolean),
    pages: ctx.pages,
    base: ctx.base,
    head: ctx.headRef,
    limitSeconds: Number(ctx.viewTimeout ?? 90),
    say: ctx.say,
  })
  for (const line of done.table) ctx.say(line)
  return { status: done.status, evidence: done.evidence }
}

const agentsBox = async (ctx) => {
  const { proveAgents } = await import("./prove-agents.mjs")
  const done = await proveAgents({ repo: ctx.repo, base: ctx.base, head: ctx.headRef, say: ctx.say })
  const perProbe = done.lines.findIndex((line) => line.startsWith("| probe | what differs"))
  const shown = perProbe === -1 ? done.lines : done.lines.slice(0, perProbe)
  for (const line of shown.filter((each) => !/^\| \S+ guide bytes \| ([\d,]+) \| \1 \|/.test(each))) ctx.say(line)
  return { status: done.status, evidence: done.evidence }
}

const sameBox = async (ctx) => {
  const { proveSame } = await import("./prove-same.mjs")
  const done = await proveSame({ repo: ctx.repo, base: ctx.base, head: ctx.headRef, say: ctx.say })
  for (const line of done.lines) ctx.say(line)
  return { status: done.status, evidence: done.evidence }
}

export const readStates = (ran) => {
  const said = plain(ran.output)
  const look = /^look\s+.*$/m.exec(said)?.[0]
  const passed = lastJson(said)?.passed
  if (passed === undefined)
    return { status: "NOT RUN", evidence: `prove --only look printed no answer: ${tail(ran.output)}` }
  if (look === undefined || /not run/.test(look))
    return { status: passed ? "PASS" : "FAIL", evidence: "no design state reads the changed files" }
  return { status: passed ? "PASS" : "FAIL", evidence: look.replace(/\s+/g, " ").slice(0, 300) }
}

export const visibleChecks = {
  views: {
    shows: (ctx) =>
      `pnpm prove --views ${ctx.views ?? "<block, kit piece or script file>"}${ctx.style ? ` --style ${ctx.style}` : ""}${ctx.format ? ` --format ${ctx.format}` : ""} --against ${short(ctx)}${ctx.headRef ? ` --head ${ctx.headRef}` : ""}`,
    limit: 1800,
    lane: "full",
    needs: "views",
    run: viewsBox,
  },
  agents: {
    shows: (ctx) => `pnpm prove --agents --against ${short(ctx)}${ctx.headRef ? ` --head ${ctx.headRef}` : ""}`,
    limit: 900,
    run: agentsBox,
  },
  same: {
    shows: (ctx) => `pnpm prove --same --against ${short(ctx)}${ctx.headRef ? ` --head ${ctx.headRef}` : ""}`,
    limit: 1800,
    lane: "full",
    run: sameBox,
  },
  states: {
    shows: (ctx) => `node ${here}/verify-airdesign.mjs prove --only look --base ${short(ctx)}`,
    limit: 900,
    lane: "full",
    run: async (ctx) =>
      readStates(
        await ctx.exec(["node", [`${here}/verify-airdesign.mjs`, "prove", "--only", "look", "--base", ctx.base]]),
      ),
  },
}

export const visibleBoxes = [
  ["VISIBLE", "Judge", "does not edit the code that judges it", "judges"],
  ["VISIBLE", "Look", "every drawing equals the gold the change carries", "drawings"],
  ["VISIBLE", "Look", "design states the change reaches", "states"],
  ["VISIBLE", "Views", "every view and export, main against head", "views"],
  ["VISIBLE", "Agents", "what an outside agent gets, main against head", "agents"],
]

export const askedBoxes = [["Same", "one deck on the base and on head: words, pictures, file and exports", "same"]]

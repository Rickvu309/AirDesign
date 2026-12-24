import { act } from "react"
import { expect, it, vi } from "vitest"
import type { AdminAgents, AdminAgentUse, AdminSource } from "@airdesign/catalog"
import { adminFault, adminLastWorked, adminUnanswered } from "@/copy/admin-health-copy"
import { sampleAgents, sampleAgentUse } from "./admin-agents-sample"
import { sampleOverview } from "./admin-sample"
import { button, click, held, leave, loader, show, text, window } from "./testing/admin-dom"

async function atAddress(address: string, run: () => Promise<void>) {
  window.history.replaceState(null, "", address)
  try {
    await run()
  } finally {
    await leave()
    window.history.replaceState(null, "", "/admin")
  }
}

const rowOf = (name: string) =>
  [...window.document.querySelectorAll("tbody tr, main li")].find((row) => row.textContent?.includes(name))?.textContent
const titles = () => [...window.document.querySelectorAll("main h2")].map((each) => each.textContent)

it("shows each agent's calls, what was refused in plain words, and how many calls a share stands on", () =>
  atAddress("/admin/agents", async () => {
    await show(loader(sampleOverview).load, "/admin/agents")
    expect(window.document.querySelector("h1")?.textContent).toBe("Agents")
    expect(window.document.querySelector('nav [aria-current="page"]')?.textContent).toBe("Agents")
    expect(text()).toContain("Compared with the 7 days before, up to the same time of day.")
    expect(rowOf("Claude")).toContain("10%14 of 134")
    expect(rowOf("Codex")).toContain("1 of 2too few calls")
    expect(rowOf("Codex")).not.toContain("%")
    expect(rowOf("field")).toContain("Sent a field that is missing, unknown or in the wrong form")
    expect(rowOf("field")).toContain("up from 9")
    expect(rowOf("Its script failed")).toContain("new")
    expect(text()).toContain("4 used in 7 days")
  }))

it("shares the period with the overview, in the address and across pages", () =>
  atAddress("/admin/agents?days=30", async () => {
    const { asked, load } = loader(sampleOverview)
    await show(load, "/admin/agents")
    expect(asked).toContain("agents true 30")
    expect(asked).toContain("agent use true 30")
    await act(async () => click(button("90 days")))
    expect(asked).toContain("agent use true 90")
    expect(window.location.search).toBe("?days=90")
    window.history.pushState(null, "", "/admin")
    await show(load, "/admin")
    expect(window.location.search).toBe("?days=90")
    expect(asked).toContain("overview true 90")
  }))

it("lists connected agents before PostHog answers, and when it is off or cannot be reached", async () => {
  const { load } = loader(sampleOverview)
  const { promise, answer } = held<AdminSource<AdminAgentUse>>()
  await show({ ...load, agentUse: () => promise }, "/admin/agents")
  expect(rowOf("Claude Code")).toBe("Claude Code2")
  expect(titles()).toEqual(["Calls by agent", "Connected agents", "Why calls were refused", "Tools by use"])
  await act(async () => answer({ state: "off", settings: ["POSTHOG_READ_KEY"] }))
  expect(text()).toContain("PostHog isn't connected.")
  expect(rowOf("Claude Code")).toBe("Claude Code2n/a")
  expect(text()).toContain("Use not known yet")
  expect(titles()).toEqual(["Calls by agent", "Connected agents"])
  await leave()
  await show({ ...load, agentUse: async () => undefined }, "/admin/agents")
  expect(text()).toContain(adminUnanswered("posthog"))
  expect(rowOf("Claude Code")).toBe("Claude Code2n/a")
  expect(button("Try again")).toBeDefined()
  await leave()
  const worked = "2026-12-23T01:10:00Z"
  await show({ ...load, agentUse: async () => ({ state: "unreachable", reason: "slow", worked }) }, "/admin/agents")
  expect(text()).toContain(`${adminFault("posthog", "slow")} ${adminLastWorked(worked)}`)
  expect(rowOf("Claude Code")).toBe("Claude Code2n/a")
})

it("waits instead of putting new numbers under an old period", () =>
  atAddress("/admin/agents", async () => {
    const { load } = loader(sampleOverview)
    const { promise, answer } = held<AdminAgents>()
    await show(
      { ...load, agents: (hideTeam, days) => (days === 30 ? promise : load.agents(hideTeam, days)) },
      "/admin/agents",
    )
    await act(async () => click(button("30 days")))
    expect(text()).toContain("Compared with the 7 days before")
    expect(rowOf("too few calls")).toBeUndefined()
    await act(async () => answer({ ...sampleAgents, period: { ...sampleAgents.period, days: 30 } }))
    expect(text()).toContain("Compared with the 30 days before")
    expect(text()).toContain("303 in the 30 days before")
  }))

it("waits instead of counting use against the other team choice", async () => {
  const { load } = loader(sampleOverview)
  const { promise } = held<AdminAgents>()
  await show(
    { ...load, agents: (hideTeam, days) => (hideTeam ? load.agents(hideTeam, days) : promise) },
    "/admin/agents",
  )
  expect(text()).toContain("4 used in 7 days")
  await act(async () => click(window.document.querySelector("[role=switch]")))
  expect(text()).not.toContain("used in 7 days")
})

it("says there is no earlier data instead of calling every reason new", async () => {
  const { load } = loader(sampleOverview)
  const { source } = sampleAgentUse
  if (source.state !== "live") throw new Error("The sample is not live")
  const { data } = source
  const agentUse = async () => ({
    ...source,
    data: {
      ...data,
      before: null,
      agents: data.agents.map((each) => ({ ...each, before: null })),
      refusals: data.refusals.map((each) => ({ ...each, before: null })),
    },
  })
  await show({ ...load, agentUse }, "/admin/agents")
  expect(text()).toContain("412No earlier data")
  expect(rowOf("Its script failed")).not.toContain("new")
})

it("shows four rows of a long list until asked for all", async () => {
  await show(loader(sampleOverview).load, "/admin/agents")
  expect(rowOf("Gemini")).toBeUndefined()
  await act(async () => click(button("Show all 5")))
  expect(rowOf("Gemini")).toContain("Gemini06")
})

it("offers to try again when the page itself fails", async () => {
  const { load } = loader(sampleOverview)
  const agents = vi.fn(async (): Promise<AdminAgents | undefined> => undefined)
  await show({ ...load, agents }, "/admin/agents")
  await act(async () => click(button("Try again")))
  expect(agents).toHaveBeenCalledTimes(2)
})

it("leaves the address alone for someone who is not an admin", () =>
  atAddress("/admin/agents?days=8&x=1", async () => {
    await show(loader(undefined).load, "/admin/agents")
    expect(window.location.href).toContain("/admin/agents?days=8&x=1")
    expect(window.document.querySelector("[data-source-state]")).toBeNull()
  }))

it("names each export format on the overview", async () => {
  await show(loader(sampleOverview).load)
  expect(text()).toContain("6exports in 7 days4 PDF, 2 PowerPoint")
})

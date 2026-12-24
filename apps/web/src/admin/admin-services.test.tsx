import type { AdminOverview, AdminPeriod } from "@airdesign/catalog"
import { act } from "react"
import { expect, it } from "vitest"
import type { AdminLoader } from "./admin-load"
import { sampleOverview, samplePeople, samplePerson } from "./admin-sample"
import { button, click, held, loader, panel, show, text, window } from "./testing/admin-dom"

it("shows the database's numbers while every service is still asked", async () => {
  const never = () => new Promise<never>(() => undefined)
  await show({ ...loader(sampleOverview).load, service: never })
  expect(text()).toContain("People who edited a deck, per day")
  expect(text()).toContain("The bar chart keeps its old colors")
  expect(window.document.querySelectorAll("[data-service] [aria-busy]")).toHaveLength(5)
  const states = [...window.document.querySelectorAll("[data-source-state]")].map((row) => row.textContent)
  expect(states).toEqual(["Databaselive", "Sentrychecking", "PostHogchecking", "GitHubchecking", "Intercomchecking"])
})

it.each([
  ["/admin/people", "Mia Chen"],
  ["/admin/people/ana%40example.com", "Claude Code edited 1 file"],
])("opens %s while the overview is still asked", async (path, words) => {
  const { promise, answer } = held<AdminOverview>()
  const { load } = loader(sampleOverview, samplePeople, samplePerson)
  await show({ ...load, overview: () => promise }, path)
  expect(text()).toContain(words)
  expect(window.document.querySelector("nav a[href='/admin/people']")?.textContent).toBe("People")
  await act(async () => answer(sampleOverview))
  expect(window.document.querySelector("nav a[href='/admin/people']")?.textContent).toBe("People11")
})

it("asks one failed service again from its own panel", async () => {
  let failing = true
  const { asked, load } = loader(sampleOverview)
  const service: AdminLoader["service"] = async (name, hideTeam, days) => {
    const answer = await load.service(name, hideTeam, days)
    return name === "sentry" && failing ? undefined : answer
  }
  await show({ ...load, service })
  expect(panel("sentry")?.textContent).toContain("AirDesign couldn't check Sentry.")
  expect(panel("github")?.textContent).toContain("Last deploy")
  const before = asked.length
  failing = false
  await act(async () => click(button("Try again")))
  expect(asked.slice(before)).toEqual(["sentry true 7"])
  expect(panel("sentry")?.textContent).toContain("Large HTTP payload")
})

it("never shows PostHog's numbers for the other setting of the team switch", async () => {
  const { load } = loader(sampleOverview)
  const { promise, answer } = held<never>()
  const service: AdminLoader["service"] = (name, hideTeam, days) =>
    name === "posthog" && !hideTeam ? promise : load.service(name, hideTeam, days)
  await show({ ...load, service })
  expect(panel("posthog")?.textContent).toContain("412")
  await act(async () => click(window.document.querySelector("[role=switch]")))
  expect(panel("posthog")?.querySelector("[aria-busy]")).not.toBeNull()
  expect(panel("posthog")?.textContent).not.toContain("412")
  await act(async () => answer(undefined))
  expect(panel("posthog")?.textContent).toContain("AirDesign couldn't check PostHog.")
})

it("offers Try again when the overview fails for someone already let in", async () => {
  let failing = true
  const { load } = loader(sampleOverview, samplePeople)
  const flaky = {
    ...load,
    overview: async (hideTeam: boolean, days: AdminPeriod) => (failing ? undefined : load.overview(hideTeam, days)),
  }
  await show(flaky, "/admin/people")
  expect(text()).toContain("Mia Chen")
  await show(flaky)
  expect(text()).toContain("Unable to load this page.")
  failing = false
  await act(async () => click(button("Try again")))
  expect(window.document.querySelector("h1")?.textContent).toBe("Overview")
})

it("links feedback to its Linear issue once Linear answers", async () => {
  const { promise, answer } = held<never>()
  const { load } = loader(sampleOverview)
  const service: AdminLoader["service"] = (name, hideTeam, days) =>
    name === "linear" ? promise : load.service(name, hideTeam, days)
  await show({ ...load, service })
  expect(window.document.querySelector("a[href*='linear.example.com']")).toBeNull()
  await act(async () =>
    answer({ links: [{ issue: "ad-12", link: "https://linear.example.com/issue/AD-12" }] } as never),
  )
  expect(window.document.querySelector("a[href*='linear.example.com']")?.textContent).toBe("Linear issue")
})

it("reads a person again when they are opened again", async () => {
  let credits = 0
  const { load } = loader(sampleOverview, samplePeople)
  const fresh = { ...load, person: async () => ({ ...samplePerson, credits }) }
  await show(fresh, "/admin/people/ana%40example.com")
  expect(text()).toContain("$0.00balance")
  await show(fresh, "/admin/people")
  credits = 1000
  await show(fresh, "/admin/people/ana%40example.com")
  expect(text()).toContain("$10.00balance")
})

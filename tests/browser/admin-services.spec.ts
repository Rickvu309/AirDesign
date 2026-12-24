import { expect, type Page } from "@playwright/test"
import {
  sampleOverview,
  samplePeople,
  samplePerson,
  samplePersonServices,
  sampleServices,
  sampleServicesOff,
  sampleServicesUnreachable,
} from "../../apps/web/src/admin/admin-sample.ts"
import {
  sampleHealth,
  sampleHealthServices,
  sampleHealthServicesOff,
  sampleHealthServicesTrouble,
} from "../../apps/web/src/admin/admin-health-sample.ts"
import type { HealthServices } from "../../apps/web/src/admin/admin-health.tsx"
import type { OverviewServices, PersonServices } from "../../apps/web/src/admin/admin-services.tsx"
import { adminBarsTitle, adminCopy } from "../../apps/web/src/copy/admin-copy.ts"
import { adminHealthCopy } from "../../apps/web/src/copy/admin-health-copy.ts"
import { productCopy } from "../../apps/web/src/copy/product-copy.ts"
import { test } from "./deck-test"
import { heldReply } from "./held-reply"

const long = "A very long title that a service sent and that no panel has the room to show on one line of its own"
const link = "https://service.example.com/"
const issue = { project: "api", events: 3, people: 1, seen: "2026-12-22T05:00:00Z", fresh: true }
const five = [1, 2, 3, 4, 5].map((at) => ({ at, link: `${link}${at}` }))

const live = { ...sampleServices.sentry.source, link }
const full = {
  sentry: {
    ...live,
    data: { unresolved: 48, issues: five.map((each) => ({ ...issue, title: long, where: long, link: each.link })) },
  },
  posthog: { ...live, data: { exports: 6, toolCalls: 412, topTool: { name: long, share: 0.61 } } },
  github: {
    ...live,
    data: {
      deploy: { at: "2026-12-23T01:52:00Z", title: long, ok: true, link },
      checks: { passed: 9, total: 10, link },
    },
  },
  intercom: {
    ...live,
    data: {
      open: 12,
      conversations: five.map((each) => ({ at: "2026-12-22T03:00:00Z", title: long, link: each.link })),
    },
  },
}

type Answers = { readonly [service: string]: unknown }

function answersOf({ links, ...services }: OverviewServices | PersonServices): Answers {
  return {
    ...Object.fromEntries(Object.entries(services).map(([name, { source }]) => [name, source])),
    linear: { links: [...links].map(([issue, found]) => ({ issue, link: found })) },
  }
}

const linear = answersOf(sampleServices).linear
const states: { readonly [name: string]: Answers } = {
  "a full answer": { ...full, linear },
  "an answer": answersOf(sampleServices),
  "an unreachable service": answersOf(sampleServicesUnreachable),
  "a service that is off": answersOf(sampleServicesOff),
}

async function serveAdmin(page: Page, services: Answers, person: Answers = answersOf(samplePersonServices)) {
  const overview = heldReply()
  const service = heldReply()
  await page.route("**/admin/data/**", async (route) => {
    const path = new URL(route.request().url()).pathname
    const body = route.request().postDataJSON() as { service?: string; email?: string }
    if (path.endsWith("/people")) return route.fulfill({ json: samplePeople })
    if (path.endsWith("/person")) return route.fulfill({ json: samplePerson })
    if (path.endsWith("/overview")) {
      await overview.promise
      return route.fulfill({ json: sampleOverview })
    }
    await service.promise
    return route.fulfill({ json: (body.email === undefined ? services : person)[body.service ?? ""] as object })
  })
  return { overview: overview.release, services: service.release }
}

function places(page: Page) {
  return page.locator("main section, main header, main h1, main h2").evaluateAll((all) =>
    all.map((each, at) => {
      const { top, height, left, width } = each.getBoundingClientRect()
      const box = each.tagName === "H2" ? [left, top] : [left, top, width, height]
      return `${at} ${each.closest("section")?.querySelector("h2")?.textContent ?? each.tagName} ${box.map(Math.round).join()}`
    }),
  )
}

const sizes = {
  desktop: { width: 1440, height: 900 },
  small: { width: 1024, height: 768 },
  phone: { width: 390, height: 844 },
}

const health: { readonly [name: string]: HealthServices } = {
  "a healthy answer": sampleHealthServices,
  "a troubled answer": sampleHealthServicesTrouble,
  "nothing connected": sampleHealthServicesOff,
}

for (const [size, viewport] of Object.entries(sizes))
  for (const [name, services] of Object.entries(health))
    test(`the Health page holds still while ${name} arrives on a ${size} screen`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const held = heldReply()
      await page.route("**/admin/data/**", async (route) => {
        const path = new URL(route.request().url()).pathname
        const { service, view } = route.request().postDataJSON() as { service: keyof HealthServices; view?: string }
        if (path.endsWith("/overview")) return route.fulfill({ json: sampleOverview })
        if (path.endsWith("/health")) return route.fulfill({ json: sampleHealth })
        if (view !== "health") return route.fulfill({ json: answersOf(sampleServices)[service] as object })
        await held.promise
        return route.fulfill({ json: services[service].source })
      })
      await page.goto("/admin/health")
      await expect(page.getByText(adminHealthCopy.checking).first()).toBeVisible()
      const above = async () =>
        (await places(page)).filter((each) => !each.includes(adminHealthCopy.services) && !each.includes("SECTION"))
      const before = await above()
      held.release()
      await expect(page.getByText(adminHealthCopy.checking)).toHaveCount(0)
      expect(await above()).toEqual(before)
    })

for (const [size, viewport] of Object.entries(sizes)) {
  for (const [name, services] of Object.entries(states))
    test(`the overview's numbers show first and ${name} moves nothing on a ${size} screen`, async ({ page }) => {
      await page.setViewportSize(viewport)
      const release = await serveAdmin(page, services)
      release.overview()
      await page.goto("/admin")
      await expect(page.getByText(adminBarsTitle(true))).toBeVisible()
      await expect(page.locator("[data-service] [aria-busy]")).toHaveCount(4)
      const before = await places(page)
      release.services()
      await expect(page.locator("[data-source-state=waiting]")).toHaveCount(0)
      await expect(page.locator("[data-service] [aria-busy]")).toHaveCount(0)
      expect(await places(page)).toEqual(before)
    })

  test(`a person's page holds still while a full answer arrives on a ${size} screen`, async ({ page }) => {
    await page.setViewportSize(viewport)
    const release = await serveAdmin(page, states["a full answer"]!, {
      ...answersOf(samplePersonServices),
      ...full,
      posthog: answersOf(samplePersonServices).posthog,
    })
    release.overview()
    await page.goto("/admin/people/ana%40example.com")
    await expect(page.getByText("Claude Code: 8 runs")).toBeVisible()
    const before = await places(page)
    release.services()
    await expect(page.locator("[data-service] [aria-busy]")).toHaveCount(0)
    const still = (all: string[]) => all.filter((each) => !each.includes(adminCopy.replays))
    expect(still(await places(page))).toEqual(still(before))
  })
}

test("people open while the overview is still asked", async ({ page }) => {
  const release = await serveAdmin(page, answersOf(sampleServices))
  await page.goto("/admin/people")
  await expect(page.getByRole("link", { name: "Mia Chen" })).toBeVisible()
  release.overview()
  await expect(page.getByRole("link", { name: "People 11" })).toBeVisible()
})

for (const path of ["/admin", "/admin/people", "/admin/people/ana%40example.com", "/admin/health"])
  test(`someone who is not an admin sees only the not-found page at ${path}`, async ({ page }) => {
    const held = heldReply()
    const frames: string[] = []
    await page.exposeFunction("adminFrameShown", (at: string) => frames.push(at))
    await page.addInitScript(() => {
      const watch = new MutationObserver(() => {
        if (document.querySelector("[data-source-state]") === null) return
        watch.disconnect()
        Reflect.get(window, "adminFrameShown")(location.pathname)
      })
      watch.observe(document, { childList: true, subtree: true })
    })
    await page.route("**/account/profile", (route) =>
      route.fulfill({ json: { ok: true, account: { email: "bo@example.com", name: "Bo", format: "standard" } } }),
    )
    await page.route("**/admin/data/**", async (route) => {
      if (route.request().url().endsWith("/service")) await held.promise
      await route.fulfill({ status: 404, json: {} })
    })
    await page.goto(path)
    await expect(page.getByRole("heading", { name: productCopy.addressNotFoundTitle })).toBeVisible()
    held.release()
    await expect(page.getByRole("heading", { name: productCopy.addressNotFoundTitle })).toBeVisible()
    expect(frames).toEqual([])
  })

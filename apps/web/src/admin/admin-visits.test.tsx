import { renderToStaticMarkup } from "react-dom/server"
import { expect, it } from "vitest"
import { AdminOverviewView } from "./admin-overview"
import { sampleOverview, sampleServices, sampleServicesEmpty, sampleServicesOff } from "./admin-sample"
import type { OverviewServices } from "./admin-services"

const nothing = () => undefined

function section(title: string, services: OverviewServices = sampleServices) {
  const page = renderToStaticMarkup(
    <AdminOverviewView
      data={sampleOverview}
      services={services}
      days={7}
      onDays={nothing}
      hideTeam
      onHideTeam={nothing}
      navigate={nothing}
    />,
  )
  const html = page.split("<section").find((each) => each.includes(`>${title}</h2>`)) ?? ""
  return { html, at: page.indexOf(`>${title}</h2>`), text: html.replace(/<[^<>]*>/g, "|").replace(/\|+/g, "|") }
}

const visits = "Visits to the site"
const funnel = "From sign-up to their own agent"

it("shows visits, the sites that sent them and the first page, ahead of the funnel", () => {
  const shown = section(visits)
  expect(shown.text).toContain("|214|visits in 7 days|One person can count more than once.")
  expect(shown.text).toContain(
    "|No referring site|121|google.com|48|news.ycombinator.com|27|github.com|12|chatgpt.com|6|",
  )
  expect(shown.text).toContain("|Home page|152|/mcp/|31|/pricing/|17|")
  expect(shown.at).toBeGreaterThan(0)
  expect(shown.at).toBeLessThan(section(funnel).at)
})

it("says so when nobody visited", () => {
  expect(section(visits, sampleServicesEmpty).text).toContain("|No visits in 7 days.|")
})

it("keeps the funnel as it is with PostHog off", () => {
  expect(section(visits, sampleServicesOff).text).toContain("PostHog isn&#x27;t connected.")
  expect(section(funnel, sampleServicesOff).html).toContain("Signed up")
  expect(section(funnel, sampleServicesOff).html).toBe(section(funnel).html)
})

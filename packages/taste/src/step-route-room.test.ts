import { describe, expect, it } from "vitest"

import { laidBlock } from "./testing/laid-block.js"

const part = (name: string, layer: string, type: string, does: string) => ({
  name,
  layer,
  type,
  technology: "",
  does,
})
const hop = (from: string, to: string, over: string, does: string) => ({
  link: { from, to, over },
  step: { from, to, does },
})
const hops = [
  hop("Client", "Amazon Cognito", "HTTPS", "Sign in"),
  hop("Client", "Amazon CloudFront", "HTTPS", "Request the app"),
  hop("Amazon CloudFront", "Amazon S3", "HTTPS", "Fetch static files"),
  hop("Amazon CloudFront", "Amazon API Gateway", "HTTPS", "Forward API calls"),
  hop("Amazon API Gateway", "AWS Lambda", "Invoke", "Invoke the handler"),
  hop("AWS Lambda", "Amazon DynamoDB", "SDK", "Read and write data"),
]
const serverless = {
  title: "Cognito signs users in, then CloudFront serves the app from S3 and the API",
  scenario: "Open the web app",
  view: "Serverless web application",
  scope: "container",
  parts: [
    part("Client", "Browser", "Person", "Opens the app"),
    part("Amazon Cognito", "Edge", "Container", "Signs users in"),
    part("Amazon CloudFront", "Edge", "Container", "Serves the site"),
    part("Amazon S3", "Origins", "Container", "Stores static files"),
    part("Amazon API Gateway", "Origins", "Container", "Routes API calls"),
    part("AWS Lambda", "Compute", "Container", "Runs app logic"),
    part("Amazon DynamoDB", "Data", "Container", "Stores app data"),
  ],
  zones: [],
  links: hops.map(({ link }) => link),
  steps: hops.map(({ step }) => step),
}

describe("a dynamic view across five layers", () => {
  const laid = laidBlock("dynamic-view", serverless)

  it("draws all six steps without a layout or line problem", () => {
    expect(laid.problems).toEqual([])
    expect(laid.names.filter((name) => /^Route step \d$/.test(name))).toHaveLength(6)
  })

  it("puts each step badge on its own line", () => {
    for (const [at, { link }] of hops.entries()) {
      const badge = laid.boxes.get(`Route marks ${String(at + 1)}`)!
      const line = [...laid.boxes].find(([name]) => name === `${link.from} to ${link.to}`)
      expect(line, link.to).toBeDefined()
      const [, box] = line!
      const centre = { x: badge.x + badge.w / 2, y: badge.y + badge.h / 2 }
      expect(centre.x >= box.x - 1 && centre.x <= box.x + box.w + 1, link.to).toBe(true)
      expect(centre.y >= box.y - 1 && centre.y <= box.y + box.h + 1, link.to).toBe(true)
    }
  })

  it("spreads the layers across the slide body", () => {
    const system = laid.boxes.get("System")!
    expect(system.w).toBeGreaterThan(1500)
  })
})

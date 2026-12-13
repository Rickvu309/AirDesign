import { describe, expect, it } from "vitest"

import { dynamicViewPoster } from "./blocks/explain/dynamic-view/testing/poster-sample.js"
import { laidBlock } from "./testing/laid-block.js"

const largest = (texts: readonly (readonly { readonly size: number }[])[]) =>
  Math.max(...texts.flat().map(({ size }) => size))

const twoZones = {
  size: "poster",
  title: "Health checks keep the web app serving when AZ 1 fails",
  region: "AWS Region",
  zones: ["Availability Zone 1", "Availability Zone 2"],
  lost: "Availability Zone 1",
  elements: [
    {
      name: "Load balancer",
      layer: "Load balancing",
      type: "Load balancer",
      technology: "",
      does: "Spreads traffic",
      icon: "aws/elb",
    },
    ...[1, 2].flatMap((zone) => [
      {
        name: `Web ${String(zone)}`,
        layer: "Web Auto Scaling group",
        type: "Web server",
        technology: "",
        does: "Serves requests",
        icon: "aws/ec2",
        zone: `Availability Zone ${String(zone)}`,
      },
      {
        name: `Database ${String(zone)}`,
        layer: "Amazon RDS Multi-AZ",
        type: "Database",
        technology: "RDS",
        does: zone === 1 ? "Writes data" : "Takes over",
        icon: "aws/rds",
        zone: `Availability Zone ${String(zone)}`,
      },
    ]),
  ],
  links: [
    { from: "Load balancer", to: "Web 1", says: "Routes if healthy", over: "HTTP" },
    { from: "Load balancer", to: "Web 2", says: "Routes if healthy", over: "HTTP" },
    { from: "Web 1", to: "Database 1", says: "Writes orders", over: "SQL" },
    { from: "Web 2", to: "Database 2", says: "Fails over to", over: "SQL" },
  ],
  path: ["Load balancer", "Web 2", "Database 2"],
}

describe("posters that trace a route", () => {
  it("draws a dynamic view as a poster with large icons above each name and its steps below", () => {
    const laid = laidBlock("dynamic-view", dynamicViewPoster)
    expect(laid.problems).toEqual([])
    expect(largest(laid.texts)).toBeGreaterThan(24)
    const icon = laid.boxes.get("Amazon S3 icon")!
    const card = laid.boxes.get("Amazon S3")!
    expect(icon.w).toBeGreaterThan(64)
    expect(icon.y + icon.h).toBeLessThanOrEqual(laid.boxes.get("Amazon S3 label")!.y)
    expect(laid.boxes.get("Steps")!.y).toBeGreaterThan(card.y + card.h)
    expect(laid.names).toContain("Step 6 description")
    expect(laid.names).not.toContain("Steps heading")
  })

  it("refuses a poster step that repeats a link, since each link carries one number", () => {
    const steps = [
      ...(dynamicViewPoster.steps as readonly object[]),
      { from: "Client", to: "Amazon Cognito", does: "Sign out" },
    ]
    expect(() => laidBlock("dynamic-view", { ...dynamicViewPoster, steps })).toThrow(/numbers each link once/)
  })

  it("traces the surviving route in place of numbered steps and grows its text", () => {
    const laid = laidBlock("high-availability", twoZones)
    expect(laid.problems).toEqual([])
    expect(laid.names).not.toContain("Steps")
    expect(laid.names).not.toContain("Key mark 1")
    expect(largest(laid.texts)).toBeGreaterThan(24)
  })
})

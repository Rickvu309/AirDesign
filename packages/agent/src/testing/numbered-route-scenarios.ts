import * as doom from "@airdesign/doom"
import { blockOf } from "@airdesign/taste"

import type { Scenario } from "./suite-architecture.js"

type RouteBlock = "auth-flow" | "dynamic-view"

const routeScript = (slide: string, name: RouteBlock, props: Readonly<Record<string, unknown>>) => `
const v = variables({})
insert({ kind: "block", block: ${JSON.stringify(name)}, parent: "${slide}", box: { x: v["layout.margin.side"], y: v["layout.region.body.y"] }, ...${JSON.stringify(props)} })`

const routeSample = (name: RouteBlock) =>
  Object.fromEntries(Object.entries(blockOf(name)!.props).map(([key, { default: value }]) => [key, value]))

function placedRoute(end: doom.Doom, name: RouteBlock, count: number, stepText: string) {
  const layers = doom.slidesOf(end).flatMap((slide) => doom.descendantsOf(end, slide.id))
  const badges = layers.filter((node) =>
    /^(Route step |Step \d+ number$)| step( \d+)?$/u.test(doom.propOf(node, "name") ?? ""),
  )
  const onLines = layers.filter(
    (node) => doom.propOf(node, "geometry")?.kind === "line" && /^\d+\s/u.test(doom.propOf(node, "text")?.chars ?? ""),
  )
  return (
    layers.some((node) => doom.propOf(node, "origin")?.block === name) &&
    (badges.length === count || onLines.length === count) &&
    layers.some((node) => doom.propOf(node, "text")?.chars.includes(stepText))
  )
}

export const numberedRouteScenarios: readonly Scenario[] = [
  {
    id: "auth-flow-cognito-refresh",
    prompt:
      "Show our web shop's OAuth token flow across the Cognito, storefront and Orders API trust boundaries. After the code exchange Cognito gives the shop a JWT access token for Orders API and a refresh token. The shop presents the access token to Orders API, where the gateway checks Cognito's signing keys, issuer and API audience and rejects invalid tokens. The shop uses its refresh token only at Cognito, which returns a replacement access token. Number the steps and label who issues and accepts each token.",
    theme: "technical",
    script: (slide) => routeScript(slide, "auth-flow", routeSample("auth-flow")),
    landed: (end) => placedRoute(end, "auth-flow", 6, "Check issuer"),
    wrong: (slide) =>
      routeScript(slide, "auth-flow", {
        ...routeSample("auth-flow"),
        steps: [
          { from: "Cognito", to: "Web shop", does: "Returns credentials" },
          { from: "Web shop", to: "Orders API", does: "Requests order history" },
        ],
      }),
    reason: "tool",
  },
  {
    id: "dynamic-view-banking-sign-in",
    prompt:
      "Show how balances load after sign-in in our internet banking container view. The customer submits credentials to Banking web, which verifies sign-in through Cognito. Banking web requests an account summary from Accounts API, which reads balances from Aurora. Number these four interactions. Keep the web app's link to the profile service muted.",
    theme: "consulting",
    script: (slide) => routeScript(slide, "dynamic-view", routeSample("dynamic-view")),
    landed: (end) => placedRoute(end, "dynamic-view", 4, "Read balances"),
    wrong: (slide) => routeScript(slide, "dynamic-view", { ...routeSample("dynamic-view"), steps: [] }),
    reason: "tool",
  },
]

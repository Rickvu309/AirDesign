import { pastMost, counts, filled, items, names, type Item } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { checkStepInput, checkSteps, refusal, resolvedPath } from "../../../families/flows/index.js"
import { tokenRoute } from "./token-route.js"
import type { ZoneStep } from "../../../families/zones/index.js"

const refuse = refusal("auth-flow")
const alternatives =
  "For a plain message exchange, use sequence-diagram. For a scenario on a topology, use dynamic-view."
const noToken =
  "no token kind on the steps; for a plain message exchange use sequence-diagram. For a numbered scenario on a topology use dynamic-view."
const limits = counts({ parts: 4, links: 8, steps: 8, zones: 5, tokens: 5 })
const tokenNames = new Map([
  ["access-token", "JWT access token"],
  ["id-token", "OIDC ID token"],
  ["refresh-token", "Refresh token"],
  ["saml-assertion", "SAML assertion"],
  ["authorization-code", "Authorization code"],
])
const actionNames = new Map([
  ["issue", "Issue"],
  ["present", "Present"],
  ["validate", "Validate"],
  ["refresh", "Refresh with"],
])
type Token = Item<"type" | "issuer" | "audience", "verification">
type AuthStep = ZoneStep & Item<never, "action" | "token">

function lifecycle(steps: readonly AuthStep[], tokens: readonly Token[], parts: readonly { readonly name: string }[]) {
  if (steps.length === 0 || steps.some(({ token }) => token === undefined || token.trim() === ""))
    refuse("steps", noToken)
  const known = new Set(parts.map(({ name }) => name))
  const byType = new Map<string, Token>()
  for (const token of tokens) {
    const { type, issuer, audience, verification } = token
    if (!tokenNames.has(type)) refuse("tokens", `choose a supported token type for ${type}`)
    if (byType.has(type)) refuse("tokens", `give ${type} one issuer and audience in this flow`)
    if (!known.has(issuer) || !known.has(audience))
      refuse("tokens", `name an issuer and audience from parts for ${type}`)
    if ((type === "access-token" || type === "saml-assertion") && !verification?.trim())
      refuse(
        "tokens",
        `name the issuer's verification material for ${type}, such as a JSON Web Key Set (JWKS) or a signing certificate`,
      )
    if (type === "refresh-token" && audience !== issuer)
      refuse("tokens", "the refresh token's audience is its issuer, the authorization server")
    byType.set(type, token)
  }
  const issued = new Set<string>()
  const presented = new Set<string>()
  const validated = new Set<string>()
  const used = new Set<string>()
  const awaitingRefresh = new Set<string>()
  const labeled = steps.map(({ from, to, does, action = "", token: type = "" }, at) => {
    const step = `step ${String(at + 1)}`
    const token =
      byType.get(type) ?? refuse("tokens", `${step} needs a token type with an issuer and audience. ${alternatives}`)
    const phase =
      actionNames.get(action) ?? refuse("steps", `${step} needs issue, present, validate or refresh. ${alternatives}`)
    if (does.trim() === "") refuse("steps", `${step} needs a short action in does`)
    if (from === to && action !== "validate") refuse("steps", `${step} must join two participants`)
    const { audience, issuer } = token
    used.add(type)
    if (type === "refresh-token" && action !== "issue" && to !== issuer)
      refuse("steps", `send the refresh token only to its issuer, ${issuer}`)
    if (action === "issue") {
      if (from !== issuer) refuse("steps", `${step} must issue the token at ${issuer}`)
      issued.add(type)
      presented.delete(type)
      if (type === "access-token") awaitingRefresh.delete(issuer)
    } else {
      if (!issued.has(type)) refuse("steps", `${step} must follow issuance of the same token kind`)
      if (action === "present" && to === audience) presented.add(type)
      if (action === "validate") {
        if (from !== to || to !== audience || !presented.has(type))
          refuse(
            "steps",
            `${step} must validate at the intended recipient after the token is presented there. Set from and to to ${audience}`,
          )
        validated.add(type)
      }
      if (action === "refresh") {
        if (type !== "refresh-token") refuse("steps", `${step} must use the refresh token`)
        awaitingRefresh.add(issuer)
      }
    }
    const check = action === "validate" && ["access-token", "id-token", "saml-assertion"].includes(type)
    const named = `Check issuer ${issuer} and audience ${audience}`
    const own =
      /issuer.*audience/i.test(does) || does.trim() === "" ? "" : `, ${does.charAt(0).toLowerCase()}${does.slice(1)}`
    const checked = check ? `${named}${own}` : does
    const material = token.verification?.trim() ?? ""
    const detail = check && material !== "" && !checked.includes(material) ? `${checked} using ${material}` : checked
    return {
      from,
      to,
      does: detail,
      action,
      label: `${phase} ${type === "access-token" ? (check ? "JWT access token" : "access token") : tokenNames.get(type)!.replace(/^(Refresh|Authorization)/, (word) => word.toLowerCase())}`,
    }
  })
  for (const issuer of awaitingRefresh)
    refuse("steps", `show ${issuer} issuing a replacement access token after refresh`)
  if (validated.size === 0) refuse("steps", `give a recipient its own validate step. ${alternatives}`)
  for (const type of used) {
    if (["access-token", "id-token", "saml-assertion"].includes(type) && !validated.has(type))
      refuse("steps", `show a separate validation of ${tokenNames.get(type)} at its recipient`)
  }
  return { steps: labeled }
}

function litSteps(
  path: readonly string[],
  steps: readonly { readonly from: string; readonly to: string; readonly action: string }[],
): ReadonlySet<number> {
  if (path.length === 0) return new Set()
  const named = resolvedPath(path, steps)
  const ends = new Set(steps.flatMap(({ from, to }) => [from.trim(), to.trim()]))
  if (!named.some((name) => ends.has(name))) return evidence(steps.map(({ action }) => action))
  const pairs = named.slice(1).map((to, at) => [named[at]!, to] as const)
  const same = (step: (typeof steps)[number], [from, to]: readonly [string, string]) =>
    step.from.trim() === from && step.to.trim() === to
  const run = steps.findIndex((_, start) =>
    pairs.every((pair, at) => steps[start + at] && same(steps[start + at]!, pair)),
  )
  if (run !== -1) return new Set(pairs.map((_, at) => run + at))
  return new Set(
    pairs.flatMap((pair) => {
      const at = steps.findIndex((step) => same(step, pair))
      return at === -1 ? [] : [at]
    }),
  )
}

function evidence(actions: readonly string[]): ReadonlySet<number> {
  const refresh = actions.indexOf("refresh")
  if (refresh !== -1) return new Set([refresh, ...(actions[refresh + 1] === "issue" ? [refresh + 1] : [])])
  const check = actions.indexOf("validate")
  const present = actions.lastIndexOf("present", check === -1 ? undefined : check)
  return new Set([present, check].filter((at) => at !== -1))
}

export const authFlow = defineBlock({
  name: "auth-flow",
  evidence: ["Messages or one traced scenario in time order"],
  family: "architecture-diagrams",
  checkLines: true,
  layout: "graph",
  purpose: "Trace token issuance, presentation and validation across named trust domains.",
  guidance:
    "Name each trust domain in zones and use it as the layer of its participants. Name the issuer and audience of every token using participant names. Use access-token (JWT), id-token (OIDC), refresh-token, authorization-code or saml-assertion. Every step uses one token and issue, present, validate or refresh. For validation use the recipient in both from and to. Name verification material for a JWT access token or SAML assertion. Show only the issuer receiving a refresh token and then issuing the replacement access token. List the participants of the one exchange the title is about in path, in message order, to light those steps. Without a matching path the refresh step and the issue after it are lit, or else the presentation and its validation; an empty path lights nothing.",
  minimum: { w: "{sizing.authFlow.minimum.w}", h: "{sizing.authFlow.minimum.h}" },
  checkInput: (raw) => checkStepInput(raw, refuse, noToken),
  props: {
    title: filled("The shop sends its refresh token only to Cognito"),
    scenario: filled("OAuth 2.0 token use and refresh"),
    parts: items(
      ["name", "layer", "type", "technology", "does"],
      [
        {
          name: "Cognito",
          layer: "Identity",
          type: "Issuer",
          technology: "OAuth",
          does: "Signs tokens",
          icon: "aws/cognito",
        },
        {
          name: "Web shop",
          layer: "Storefront",
          type: "Client",
          technology: "Node",
          does: "Keeps tokens",
          icon: "tech/nodejs",
        },
        {
          name: "Orders API",
          layer: "Orders",
          type: "Recipient",
          technology: "AWS",
          does: "Gates access",
          icon: "aws/api-gateway",
        },
      ],
      { min: 2, max: limits.parts, deferMax: true },
      ["icon"],
    ),
    zones: items(
      ["name", "icon"],
      [
        { name: "Identity", icon: "" },
        { name: "Storefront", icon: "" },
        { name: "Orders", icon: "" },
      ],
      { min: 2, max: limits.zones, deferMax: true },
      ["within"],
    ),
    links: items(
      ["from", "to", "over"],
      [
        { from: "Cognito", to: "Web shop", over: "HTTPS" },
        { from: "Web shop", to: "Cognito", over: "HTTPS" },
        { from: "Web shop", to: "Orders API", over: "HTTPS" },
      ],
      { min: 1, max: limits.links, deferMax: true },
      ["says"],
    ),
    tokens: items(
      ["type", "issuer", "audience"],
      [
        { type: "access-token", issuer: "Cognito", audience: "Orders API", verification: "Cognito keys" },
        { type: "refresh-token", issuer: "Cognito", audience: "Cognito" },
      ],
      { min: 0, max: limits.tokens },
      ["verification"],
    ),
    steps: items(
      ["from", "to", "does"],
      [
        {
          from: "Cognito",
          to: "Web shop",
          action: "issue",
          token: "access-token",
          does: "Sent after code exchange",
        },
        {
          from: "Cognito",
          to: "Web shop",
          action: "issue",
          token: "refresh-token",
          does: "In the same response",
        },
        { from: "Web shop", to: "Orders API", action: "present", token: "access-token", does: "Request order history" },
        {
          from: "Orders API",
          to: "Orders API",
          action: "validate",
          token: "access-token",
          does: "Check issuer and audience",
        },
        { from: "Web shop", to: "Cognito", action: "refresh", token: "refresh-token", does: "Send it to Cognito" },
        { from: "Cognito", to: "Web shop", action: "issue", token: "access-token", does: "Return a replacement" },
      ],
      { min: 0, max: limits.steps, deferMax: true },
      ["action", "token"],
    ),
    path: names(["Web shop", "Cognito"], { min: 0, max: limits.parts, deferMax: true }),
  },
  variants: [],
  advice: "Shorten the step labels or give issuance and refresh their own slides.",
  fitWidth: true,
  fitHeight: true,
  build: ({ title, scenario, parts, steps, links, zones, tokens, path }, kit, _form, roomW, roomH) => {
    for (const [field, given, most, things] of [
      ["parts", parts.length, limits.parts, "participants"],
      ["links", links.length, limits.links, "links"],
      ["steps", steps.length, limits.steps, "steps"],
      ["zones", zones.length, limits.zones, "trust domains"],
    ] as const)
      pastMost(field, given, most, {
        things,
        reads: "a token flow",
        fix: "Give issuance and refresh their own slides.",
      })
    const route = lifecycle(steps, tokens, parts)
    const named = new Set(zones.map(({ name }) => name.trim()))
    if (parts.some(({ layer }) => !named.has(layer.trim())))
      refuse("zones", "every participant needs a named trust boundary")
    checkSteps(
      steps.filter(({ from, to }) => from !== to),
      links,
      refuse,
      alternatives,
    )
    const protocols = new Set(links.map(({ over }) => over.trim()))
    const [shared] = protocols
    const over = (from: string, to: string) =>
      links.find((link) => link.from === from && link.to === to)?.over.trim() ?? ""
    return tokenRoute(
      {
        parts,
        zones,
        links,
        refuse,
        title,
        caption: protocols.size === 1 && shared ? `${scenario} over ${shared}` : scenario,
        lit: litSteps(path, route.steps),
        room: {
          w: roomW === undefined ? undefined : Math.max(kit.number("{sizing.authFlow.minimum.w}"), roomW),
          h: roomH === undefined ? undefined : Math.max(kit.number("{sizing.authFlow.minimum.h}"), roomH),
        },
        steps: route.steps.map((step) =>
          protocols.size === 1 || step.from === step.to || over(step.from, step.to) === ""
            ? step
            : { ...step, does: `${step.does} (${over(step.from, step.to)})` },
        ),
      },
      kit,
    )
  },
})

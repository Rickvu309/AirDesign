import { BlockPropertyError, counts, filled, items, names, advise, quote } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import {
  pathRead,
  buildStageBlock,
  lanesInOrder,
  stageFormOf,
  stageSize,
  type StageBlock,
  type StageInput,
  stageFills,
  stagePosterFills,
} from "../../../families/pipelines/index.js"
import type { ZonePart } from "../../../families/zones/index.js"
import type { ZoneLink } from "../../../families/zones/index.js"

const part = (
  name: string,
  layer: string,
  lane: string,
  type: string,
  technology: string,
  does: string,
  icon: string,
) => ({
  name,
  layer,
  lane,
  type,
  technology,
  does,
  icon,
})

const parts = [
  part("cart", "Source", "Staging", "Source", "GitLab", "Commit 3f9c2a1", "lucide/git-commit-horizontal"),
  part("Image build", "Build", "Staging", "Build", "Jenkins", "Tags cart:2.4", "lucide/container"),
  part("Unit tests", "Test gates", "Staging", "Test gate", "Jenkins", "All 1,240 pass", "lucide/list-checks"),
  part("Image scan", "Test gates", "Staging", "Test gate", "Docker", "Finds 0 flaws", "lucide/scan-line"),
  part("Staging", "Deploy", "Staging", "", "Kubernetes", "Runs cart:2.4", "lucide/server"),
  part("Production", "Deploy", "Production", "", "Kubernetes", "Runs cart:2.4", "lucide/server"),
] satisfies readonly ZonePart[]

const links = [
  { from: "cart", to: "Image build", says: "Starts on push", over: "webhook" },
  { from: "Image build", to: "Unit tests", says: "Tests cart:2.4", over: "Jenkins" },
  { from: "Image build", to: "Image scan", says: "Scans cart:2.4", over: "Docker" },
  { from: "Unit tests", to: "Staging", says: "Deploys cart:2.4", over: "Argo CD" },
  { from: "Image scan", to: "Staging", says: "Clears cart:2.4", over: "Docker" },
  { from: "Staging", to: "Production", says: "Promotes cart:2.4", over: "Argo CD" },
] satisfies readonly ZoneLink[]

const refuse = (field: string, note: string): never => {
  throw new BlockPropertyError(field, `ci-cd-pipeline: ${note}`)
}
const wish = (field: string, note: string) => advise(field, "block-form", note)

const least = counts({ lanes: 2 })
const version = /:v?\d+(?:\.\d+)+\b/iy
const named = /[\w.-]/
const letter = /[a-z]/i

function versionsIn(says: string): readonly string[] {
  const found: string[] = []
  let from = 0
  for (let colon = says.indexOf(":"); colon !== -1; colon = says.indexOf(":", Math.max(colon + 1, from))) {
    version.lastIndex = colon
    if (!version.test(says)) continue
    let start = colon
    while (start > from && named.test(says[start - 1]!)) start -= 1
    while (start < colon && !letter.test(says[start]!)) start += 1
    if (start === colon) continue
    found.push(says.slice(start, version.lastIndex))
    from = version.lastIndex
  }
  return found
}
const gate = (part: ZonePart) => /\btest gate\b/i.test(part.type)
const build = (part: ZonePart) => /^build$/i.test(part.type.trim())
const headed = ({ type, layer }: ZonePart) =>
  type.trim() !== "" && layer.trim().toLowerCase().startsWith(type.trim().toLowerCase())

function release(elements: readonly ZonePart[], flows: readonly ZoneLink[]) {
  if (elements.some(({ name, type }) => /\bmodel\b/i.test(`${name} ${type}`)))
    wish("elements", "a model release goes through training and a registry, which mlops-lifecycle shows better.")
  const named = new Map(elements.map((part) => [part.name.trim(), part]))
  const laneOf = (name: string) => named.get(name.trim())?.lane?.trim() ?? ""
  const artifacts = new Set(flows.flatMap(({ says }) => versionsIn(says ?? "")))
  const gates = elements.filter(gate)
  const builds = elements.filter(build)
  const [artifact] = artifacts
  if (artifact === undefined)
    wish(
      "links",
      `no link names a versioned artifact. Follow one, such as "cart:2.4", in the says of each link. For ${gates.length > 0 ? "go/no-go criteria alone, use stage-gate" : "generic stages, use pipeline"}.`,
    )
  if (artifacts.size > 1)
    wish(
      "links",
      `the links follow ${[...artifacts].join(" and ")}, and a release reads best with one artifact. Draw one, or split the artifacts over slides.`,
    )
  if (builds.length === 0)
    wish("elements", `no part has type Build. Set it on the part that produces ${artifact ?? "the artifact"}.`)
  if (gates.length === 0)
    wish("elements", "no part has type Test gate. Name each test gate, or use pipeline for generic stages.")
  for (const { name } of gates)
    if (!flows.some(({ from }) => from.trim() === name.trim()))
      wish("links", `no link leaves ${quote(name)}. Link it to where the release goes when it passes.`)
  const lanes = [...new Set(elements.map(({ lane }) => lane?.trim() ?? ""))]
  if (lanes.includes("") || lanes.length < least.lanes)
    wish(
      "elements",
      "the parts do not name two deployment environments. Put every part in a lane, such as Staging and Production, with the source and build in the first, or use pipeline for generic stages.",
    )
  if (artifact === undefined) return
  for (const { name } of builds)
    if (!flows.some(({ from, says }) => from.trim() === name.trim() && (says ?? "").includes(artifact)))
      wish("links", `no link shows ${artifact} leaving ${quote(name)}. Name it on the link from the build.`)
  const promotions = flows.filter(({ from, to }) => laneOf(from) !== laneOf(to))
  for (const { from, to, says } of promotions)
    if (!(says ?? "").includes(artifact))
      wish("links", `${from} to ${to} does not say which release it moves. Name it, such as "Promotes ${artifact}".`)
  for (const lane of lanes.slice(1))
    if (!promotions.some(({ to }) => laneOf(to) === lane))
      wish("links", `nothing promotes ${artifact} into the ${lane} lane. Link it from the lane before.`)
}

const fromSource = ({ name, technology, does }: ZonePart, withTool: boolean) =>
  [withTool ? technology.trim() : "", name.trim(), does.trim().split(/\s+/).at(-1) ?? ""].filter(Boolean).join(" ")

function folding(
  {
    size,
    elements,
    links: flows,
  }: { readonly size: string; readonly elements: readonly ZonePart[]; readonly links: readonly ZoneLink[] },
  most: number,
  withTool: boolean,
) {
  const stages = [...new Set(elements.map(({ layer }) => layer.trim()))]
  if (size === "poster" || stages.length <= most) return { elements, links: flows, triggered: new Set<string>() }
  const sources = new Map(
    elements.filter(({ layer }) => layer.trim() === stages[0]).map((each) => [each.name.trim(), each]),
  )
  const triggers = new Map(
    flows.flatMap(({ from, to }) => {
      const source = sources.get(from.trim())
      return source === undefined ? [] : [[to.trim(), fromSource(source, withTool)] as const]
    }),
  )
  return {
    elements: elements
      .filter(({ name }) => !sources.has(name.trim()))
      .map((each) => (triggers.has(each.name.trim()) ? { ...each, does: triggers.get(each.name.trim())! } : each)),
    links: flows.filter(({ from }) => !sources.has(from.trim())),
    triggered: new Set(triggers.keys()),
  }
}

const quiet = { tone: "quiet" } as const

const slide = counts({ stages: 4, across: 2, elements: 10, links: 12 })
const poster = counts({ stages: 5, across: 4, elements: 16, links: 20, zones: 8 })

const spec: StageBlock = {
  frame: "Release pipeline",
  refuse,
  slide,
  poster,
  splitBy: () =>
    "To fit it, split it into two views at an environment, repeating the artifact and its version at the handoff",
  cardStyle: () => quiet,
  key: [],
  minimum: { w: "{sizing.ciCdPipeline.minimum.w}", h: "{sizing.ciCdPipeline.minimum.h}" },
  sizes: (kit) => ({
    gutterLimit: kit.number("{sizing.ciCdPipeline.gutter}"),
    inset: kit.number("{sizing.ciCdPipeline.inset}"),
    cardFloor: kit.number("{sizing.ciCdPipeline.card}"),
    rowGap: kit.number("{sizing.ciCdPipeline.rowGap}"),
    labelLines: kit.number("{sizing.ciCdPipeline.labelLines}"),
  }),
  drops: true,
  laneBands: true,
}

const formOf = stageFormOf(slide)

export const ciCdPipeline = defineBlock({
  name: "ci-cd-pipeline",
  evidence: ["One versioned release through its test gates and environments"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Follow one versioned artifact through test gates and promotion across environment lanes.",
  guidance:
    "Use to show how a commit becomes a running release. Put stages in order through elements.layer: Source, Build, Test gates and Deploy, with an image registry in its own stage, such as Publish, before Deploy, and name the tool on each part in technology. Put each part in a lane, one per deployment environment, such as Staging and Production; the source, build and gates sit in the first lane. Set type to Build on the part that produces the artifact and Test gate on each check, and say what each gate checks in its does. Name one versioned artifact, such as cart:2.4, in the says of the build output and of every link that crosses into another lane. A link may drop straight down to the next card in its own stage to promote the release into the lane below. Use two words or more in says, and use over for the tool that moves it. On a slide the source folds into the build card; the poster keeps it. Size auto turns more than ten parts into a poster on a wide slide, up to three lanes and 16 parts. For generic stages use pipeline; for go/no-go criteria alone use stage-gate; for a model release use mlops-lifecycle. Write the finding the release shows in title. List the parts of the one relationship to light in path, in order, or set path to [] to light none; a path naming no part lights the gates' links into the next stage.",
  layout: "graph",
  fitWidth: true,
  formOf,
  leastWhenNarrow: true,
  fill: (props, kit) =>
    formOf(props) === "poster" ? stagePosterFills(kit) : stageFills(kit, props.elements, props.links, props),
  minimum: { w: "{sizing.ciCdPipeline.minimum.w}", h: "{sizing.ciCdPipeline.minimum.h}" },
  props: {
    size: stageSize,
    title: filled("Two test gates guard cart:2.4 before production"),
    path: names(["Unit tests", "Image scan", "Staging"], { min: 0, max: 6, deferMax: true }),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 4, max: poster.elements, deferMax: true, least: 2 },
      ["icon", "lane"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 3, max: poster.links, deferMax: true, least: 1 }),
  },
  variants: [],
  advice: "Shorten a link label or split the release at an environment.",
  build: (input, kit, _form, width) => {
    pathRead(input.path)
    release(input.elements, input.links)
    const details = kit.number("{sizing.ciCdPipeline.details}") > 0
    const folded = folding(input, kit.number("{sizing.ciCdPipeline.stages}"), details)
    const elements = folded.elements.map((part) => ({
      ...part,
      ...(headed(part) ? { type: "" } : {}),
      ...(details || folded.triggered.has(part.name.trim()) ? {} : { does: "" }),
    }))
    const named = new Map(input.elements.map((part) => [part.name.trim(), part]))
    const guarded = ({ from, to }: ZoneLink) => {
      const [source, target] = [named.get(from.trim()), named.get(to.trim())]
      return source !== undefined && target !== undefined && gate(source) && !gate(target)
    }
    return buildStageBlock(
      {
        ...spec,
        slide: { ...slide, stages: slide.stages + 1 },
        lit: () => guarded,
      },
      {
        ...input,
        elements: formOf(input) === "poster" ? elements : lanesInOrder(elements, () => "Release"),
        links: folded.links,
      } as StageInput,
      kit,
      width,
    )
  },
})

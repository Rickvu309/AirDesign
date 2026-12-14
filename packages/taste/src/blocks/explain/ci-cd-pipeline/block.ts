import { BlockPropertyError, counts, filled, items, names } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { posterFills } from "../../../families/zones/index.js"
import {
  buildStageBlock,
  lanesInOrder,
  stageFormOf,
  stageSize,
  type StageBlock,
  type StageInput,
  stageFills,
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
    refuse("elements", "a model release goes through training and a registry: use mlops-lifecycle")
  const named = new Map(elements.map((part) => [part.name.trim(), part]))
  const laneOf = (name: string) => named.get(name.trim())?.lane?.trim() ?? ""
  const artifacts = new Set(flows.flatMap(({ says }) => versionsIn(says ?? "")))
  const gates = elements.filter(gate)
  if (artifacts.size === 0)
    refuse(
      "links",
      gates.length > 0
        ? 'follow one versioned artifact, such as "cart:2.4", in the says of each link. For go/no-go criteria alone, use stage-gate'
        : 'follow one versioned artifact, such as "cart:2.4", in the says of each link. For generic stages, use pipeline',
    )
  if (artifacts.size > 1)
    refuse("links", `follow one artifact through the release, not ${[...artifacts].join(" and ")}`)
  const [artifact] = artifacts
  const builds = elements.filter(build)
  if (builds.length === 0) refuse("elements", `set type to Build on the part that produces ${String(artifact)}`)
  for (const { name } of builds)
    if (!flows.some(({ from, says }) => from.trim() === name.trim() && (says ?? "").includes(artifact!)))
      refuse("links", `show ${String(artifact)} leaving ${name}, the build output`)
  if (gates.length === 0)
    refuse("elements", "name each test gate with type Test gate. For generic stages, use pipeline")
  for (const { name } of gates) {
    if (!flows.some(({ from }) => from.trim() === name.trim()))
      refuse("links", `link ${name} to where the release goes when it passes`)
  }
  const lanes = [...new Set(elements.map(({ lane }) => lane?.trim() ?? ""))]
  if (lanes.includes("") || lanes.length < least.lanes)
    refuse(
      "elements",
      "put every part in a lane, one per deployment environment, such as Staging and Production, with the source and build in the first. For generic stages, use pipeline",
    )
  const promotions = flows.filter(({ from, to }) => laneOf(from) !== laneOf(to))
  for (const { from, to, says } of promotions)
    if (!(says ?? "").includes(artifact!))
      refuse("links", `say which release ${from} to ${to} moves, such as "Promotes ${String(artifact)}"`)
  for (const lane of lanes.slice(1))
    if (!promotions.some(({ to }) => laneOf(to) === lane))
      refuse("links", `promote ${String(artifact)} into the ${lane} lane from the lane before it`)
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
  posterKey: [
    { part: "swatch", props: { mark: "group" }, words: "Stage" },
    { part: "arrow", words: "Release step, numbered as in Steps" },
  ],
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
  plainCards: true,
  clearOfFrames: true,
  routeApart: true,
  posterSizes: (kit) => ({
    inset: kit.number("{sizing.ciCdPipeline.inset}"),
    gutter: kit.number("{sizing.ciCdPipeline.poster.gutter}"),
  }),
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
    formOf(props) === "poster" ? posterFills(kit) : stageFills(kit, props.elements, props.links, props),
  minimum: { w: "{sizing.ciCdPipeline.minimum.w}", h: "{sizing.ciCdPipeline.minimum.h}" },
  props: {
    size: stageSize,
    title: filled("Two test gates guard cart:2.4 before production"),
    path: names(["Unit tests", "Image scan", "Staging"], { min: 0, max: 6 }),
    elements: items(
      ["name", "layer", "type", "technology", "does"],
      parts,
      { min: 4, max: poster.elements, deferMax: true },
      ["icon", "lane"],
    ),
    links: items(["from", "to", "says", "over"], links, { min: 3, max: poster.links, deferMax: true }),
  },
  variants: [],
  advice: "Shorten a link label or split the release at an environment.",
  build: (input, kit, _form, width) => {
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
      { ...spec, slide: { ...slide, stages: slide.stages + 1 }, lit: () => guarded },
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

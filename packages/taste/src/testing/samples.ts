import { pairedCalendarSample } from "../blocks/calendar-heat-map.js"
import { blocks } from "../blocks/index.js"
import { orgChartComparisonSample } from "../org-chart-comparison-sample.js"
import { fixtureVariants, type Sample } from "./fixture-variants.js"
import { samplePictures } from "./sample-pictures.js"
import { proveChartSamples, proveChartVariantSamples } from "./prove-chart-samples.js"
import { stateSamples, stateVariantSamples } from "./state-samples.js"
import { apollo13Exchange } from "./apollo-13-exchange.js"
import { requestCacheSamples, requestCacheVariants } from "./request-cache-samples.js"

export { nearbyOfferings } from "./positioning-map-sample.js"
export { type Companion, companionOf } from "./companions.js"

const samples: Readonly<Record<string, Sample>> = {
  ...requestCacheSamples,
  "30-60-90": {
    title: "The new operations lead brings two-day delivery to three stores by day 90",
    windows: [
      {
        focus: "Learn",
        actions: "Meet all store managers\nReview store costs\nJoin delivery runs\nMap the order flow",
        result: "Cost and delivery baseline agreed",
      },
      {
        focus: "Decide",
        actions: "Set team priorities\nChoose three pilot stores\nAgree the pilot budget\nName the store leads",
        result: "Priorities and pilot agreed",
      },
      {
        focus: "Deliver",
        actions: "Train the store crews\nLaunch two-day delivery\nTrack times weekly\nReport to the board",
        result: "Two-day delivery live in three stores",
        marker: "number",
      },
    ],
  },
  line: {
    title: "Pilot stores ended week 8 ahead of control by 1.2 percentage points",
    subtitle: "Weekly conversion rate in pilot and control stores, weeks 1–8 (%)",
    source: "AirDesign, store conversion pilot dataset (illustrative)",
  },
  area: {
    title: "Online reached 45% of orders in 2025",
    source: "AirDesign, retail order volumes by channel, 2016–2025 (illustrative)",
  },
  slope: {
    title: "App satisfaction overtook branch satisfaction",
    source: "AirDesign, channel satisfaction survey (illustrative)",
  },
  "bump-chart": {
    title: "The app rose from fourth to first for customer contacts",
    source: "AirDesign, first customer contacts by channel, 2021–2025 (illustrative)",
  },
  "small-multiples": {
    title: "Online orders gained share in every region, with the North still last",
    source: "AirDesign, UK retail orders by region and channel, 2016–2025 (illustrative)",
  },
  "control-chart": { source: "AirDesign, Riverside clinic weekly check-in waits, August–October 2026 (illustrative)" },
  pareto: { source: "AirDesign, Leeds dispatch delay classification, July 2026 (illustrative)" },
  scatter: { source: "AirDesign, UK store footprint and sales productivity dataset, FY25 (illustrative)" },
  bubble: {
    title: "Cloud leads in revenue and outgrows Devices",
    peerLabels: ["Licences", "Analytics", "Consulting", "Security", "Payments", "Support", "Marketplace", "Training"],
    source: "AirDesign, product-line revenue and margins dataset, FY25 (illustrative)",
  },
  "box-plot": { source: "AirDesign, Dayton weld cycle-time summaries, April–June 2025 (illustrative)" },
  "error-bar-chart": { source: "AirDesign, Ohio plant training cohort score summaries, 2025 (illustrative)" },
  "range-chart": { source: "AirDesign, Brightline Software valuation analysis, 28 November 2026 (illustrative)" },
  histogram: {
    title: "14% of claims take 12 weeks or more to pay",
    source: "AirDesign, home insurance claim payment times, FY26 (illustrative)",
  },
  ...proveChartSamples,
  ...stateSamples,
  "benchmark-table": { title: "North East has the most GP visits per person" },
  "competitor-grid": { title: "We offer self-serve in the EU and US" },
  "cost-benefit": { title: "Estimated benefits exceed costs by £4.1m over ten years" },
  comparison: { title: "Building saves $2.7M over three years" },
  "do-and-dont": { title: "Make the finding clear and the numbers easy to check" },
  "myth-and-fact": { title: "What to know about flu and vaccination" },
  "scenario-comparison": { title: "2028 operating profit ranges from $31m to $62m" },
  "two-by-two": { title: "Invest in the Nordics and Benelux" },
  "annotated-picture": {
    picture: samplePictures["perseverance-three-forks.jpg"],
    aspect: 1440 / 1354,
    title: "Perseverance is beside the Atsah sample tube",
    notes: [
      { text: "Mast camera", x: 592 / 1440, y: 138.5 / 1354 },
      { text: "Middle wheel", x: 1160 / 1440, y: 907.5 / 1354 },
      { text: "Atsah sample tube", x: 279 / 1440, y: 1259.5 / 1354 },
    ],
    caption: "Three Forks · NASA/JPL-Caltech/MSSS",
  },
  "bubble-map": { source: "AirDesign worked example: UK parcel hub throughput, 2025 (simulated)" },
  "calendar-heat-map": {
    ...pairedCalendarSample,
    source: "AirDesign simulation: Riverside bike rental counts, 2024–2025",
  },
  candlestick: { source: "AirDesign worked example: Northbank Grid daily OHLC prices, June 2025 (simulated)" },
  "financial-table": { source: "AirDesign worked example: Northwind Tools income statement (simulated)" },
  "forest-plot": {
    source: "AirDesign worked example: Northlake relapse hazard ratios and pooled analysis (simulated)",
  },
  gauge: {
    title: "Recycling reached 48.2%, 2.7 points short of target",
    subtitle: "Household waste recycling rate, Buckinghamshire, year to June 2025",
    value: 48.2,
    target: 50.9,
  },
  "heat-map": { source: "AirDesign worked example: flu vaccine uptake by English region and age (simulated)" },
  "ranked-list": { source: "AirDesign worked example: European store sales by city, FY26 (simulated)" },
  "share-box": { title: "We serve a quarter of the $20M addressable market" },
  "sparkline-table": { source: "AirDesign simulation: contact centre service levels, Nov 2024–Oct 2025" },
  table: {
    title: "Enterprise accounts for 37% of FY26 revenue",
    source: "AirDesign worked example: FY26 revenue and growth by segment (simulated)",
  },
  "value-map": { source: "AirDesign worked example: employees working from home by UK region (simulated)" },
  "document-excerpt": { picture: samplePictures["constitution-senate-manual-p569.png"] },
  "figure-panels": {
    panels: [
      {
        picture: samplePictures["coastal-temperature.png"],
        caption: "Average land surface temperature (°C).",
      },
      { picture: samplePictures["coastal-canopy.png"], caption: "Tree canopy coverage (% of land area)." },
    ],
  },
  "medical-image-panel": {
    size: "Scale shown for b.",
    views: [
      {
        picture: samplePictures["orbital-oblique.png"],
        clearance: "cleared",
        plane: "Left oblique",
        modality: "Computed tomography",
        sequence: "Three-dimensional bone rendering",
        side: "L",
        arrow: "0.487, 0.494, 0.387, 0.494\n0.838, 0.21, 0.838, 0.382",
        mark: "the red landmarks",
      },
      {
        picture: samplePictures["orbital-axial.png"],
        clearance: "cleared",
        plane: "Axial",
        modality: "Computed tomography",
        sequence: "1 mm slice thickness, bone window",
        side: "R",
        arrow: "0.688, 0.052, 0.688, 0.219\n0.047, 0.812, 0.147, 0.812\n0.953, 0.864, 0.853, 0.864",
        mark: "the red landmarks",
        pixelSpacing: "0.21819580061056604",
        sourceWidth: "830",
        barLength: "30",
      },
    ],
  },
  storyboard: {
    title: "A port crew moves a container from ship to gate",
    scenes: [
      { picture: samplePictures["ship-to-shore-crane.jpg"], caption: "The quay crane lifts the container ashore" },
      { picture: samplePictures["straddle-carrier.jpg"], caption: "A carrier moves it to the yard" },
      { picture: samplePictures["reach-stacker.jpg"], caption: "A stacker lifts it into storage" },
      { picture: samplePictures["zeebrugge-container-tractor.jpg"], caption: "A tractor takes it to the gate" },
    ],
  },
  "card-grid": {
    cards: [
      {
        picture: samplePictures["ship-to-shore-crane.jpg"],
        title: "Ship-to-shore crane",
        line: "Lifts each box between the ship and the quay.",
      },
      {
        picture: samplePictures["straddle-carrier.jpg"],
        title: "Straddle carrier",
        line: "Carries the box from the quay to the stack.",
      },
      {
        picture: samplePictures["reach-stacker.jpg"],
        title: "Reach stacker",
        line: "Stacks the box up to five high in the yard.",
      },
      {
        picture: samplePictures["yard-tractor.jpg"],
        title: "Yard tractor",
        line: "Pulls the box from the stack to the gate.",
      },
    ],
  },
  "cohort-table": {
    subtitle: "Share of paying subscribers still active, by first-paid month, January to June 2025",
  },
  conversation: apollo13Exchange,
  "customer-quote": {
    title: "Astronauts treat Orion as their home on deep space missions",
    words: "Basically Orion is kind of like our RV, you could say, on these deep space missions.",
    person: "Christina Koch",
    role: "Artemis II mission specialist",
    company: "NASA",
    picture: samplePictures["artemis-ii-koch.jpg"],
  },
  "device-showcase": {
    screens: [
      { picture: samplePictures["airdesign-home.png"], label: "Find the deck" },
      { picture: samplePictures["airdesign-editor.png"], label: "Edit the slides" },
      { picture: samplePictures["airdesign-present.jpg"], label: "Present the deck" },
    ],
  },
  "logo-wall": {
    logos: [
      { company: "React", picture: samplePictures["logo-react.png"], ratio: "3.333" },
      { company: "Node.js", picture: samplePictures["logo-node-js.png"], ratio: "3.38" },
      { company: "Astro", picture: samplePictures["logo-astro.png"], ratio: "3.81" },
      { company: "Lucide", picture: samplePictures["logo-lucide.png"], ratio: "3.84" },
      { company: "TypeScript", picture: samplePictures["logo-typescript.png"], ratio: "1" },
      { company: "fast-check", picture: samplePictures["logo-fast-check.png"], ratio: "4.79" },
      { company: "pnpm", picture: samplePictures["logo-pnpm.png"], ratio: "1.397" },
      { company: "GitHub", picture: samplePictures["logo-github.png"], ratio: "4.364" },
      { company: "Vite", picture: samplePictures["logo-vite.png"], ratio: "5.783" },
      { company: "Vitest", picture: samplePictures["logo-vitest.png"], ratio: "8.136" },
      { company: "Fontsource", picture: samplePictures["logo-fontsource.png"], ratio: "5.275" },
      { company: "Terrazzo", picture: samplePictures["logo-terrazzo.png"], ratio: "5.217" },
      { company: "JSON Schema", picture: samplePictures["logo-json-schema.png"], ratio: "3.529" },
    ],
  },
  "goal-tree": {
    goal: "Cut operating costs by 2027",
    measure: "Operating costs: target €48M, now €60M",
    subgoals: [
      {
        goal: "Reduce energy costs",
        measure: "Annual energy cost: target €7M, now €12M",
        join: "times",
        subgoals: [
          { goal: "Reduce store power use", measure: "Target 35 GWh/yr, now 40 GWh/yr" },
          { goal: "Lower the energy unit price", measure: "Target €0.20/kWh, now €0.30/kWh" },
        ],
      },
      {
        goal: "Reduce logistics costs",
        measure: "Annual logistics cost: target €16M, now €20M",
        subgoals: [
          {
            goal: "Reduce cost of loaded trips",
            measure: "Loaded trips: target €11M, now €13M (truck fill 80% vs 62%)",
          },
          {
            goal: "Reduce cost of empty return trips",
            measure: "Empty return trips: target €5M, now €7M (2.1M vs 3.4M empty miles)",
          },
        ],
      },
      { goal: "Reduce overhead costs", measure: "Annual overhead cost: target €25M, now €28M" },
    ],
  },
  "hero-picture": { picture: samplePictures["hamburg-terminal-at-night.jpg"] },
  "icon-grid": {
    items: [
      { label: "Book a gate slot", detail: "Pick a 30-minute window up to two days ahead.", icon: "calendar-clock" },
      { label: "See the live queue", detail: "Wait times refresh every minute at both gates.", icon: "hourglass" },
      {
        label: "Check the box is ready",
        detail: "Know it is released before leaving the depot.",
        icon: "package-check",
      },
      { label: "Send customs papers", detail: "Upload them once; the gate reads them on arrival.", icon: "file-check" },
      { label: "Find the pickup bay", detail: "The app shows the bay and the road to it.", icon: "map-pin" },
      { label: "Get delay alerts", detail: "A message arrives when a crane falls behind.", icon: "bell-ring" },
    ],
  },
  "rollout-map": {
    sites: [["London", -0.128, 51.507]],
    source: "UK outpatient letters rollout schedule (AirDesign demo, 2027)",
  },
  "number-with-picture": { picture: samplePictures["straddle-carrier.jpg"] },
  "picture-and-text": { picture: samplePictures["koper-container-ship.jpg"] },
  "team-grid": {
    people: [
      {
        name: "Reid Wiseman",
        role: "Commander",
        detail: "Former chief of NASA’s Astronaut Office",
        picture: samplePictures["artemis-ii-wiseman.jpg"],
      },
      {
        name: "Victor Glover",
        role: "Pilot",
        detail: "Pilot of SpaceX Crew-1, 168 days in space",
        picture: samplePictures["artemis-ii-glover.jpg"],
      },
      {
        name: "Christina Koch",
        role: "Mission specialist",
        detail: "Longest single flight by a woman, 328 days",
        picture: samplePictures["artemis-ii-koch.jpg"],
      },
      {
        name: "Jeremy Hansen",
        role: "Mission specialist",
        detail: "First Canadian to lead a NASA astronaut class",
        picture: samplePictures["artemis-ii-hansen.jpg"],
      },
    ],
  },
  "picture-grid": {
    tiles: [
      { picture: samplePictures["ship-to-shore-crane.jpg"], label: "Ship-to-shore crane" },
      { picture: samplePictures["straddle-carrier.jpg"], label: "Straddle carrier" },
      { picture: samplePictures["reach-stacker.jpg"], label: "Reach stacker" },
      { picture: samplePictures["yard-tractor.jpg"], label: "Yard tractor" },
    ],
  },
  "picture-with-caption": {
    title: "The CMA CGM Tosca at dusk",
    picture: samplePictures["rotterdam-ship-at-night.jpg"],
    caption:
      "The CMA CGM Tosca loads under floodlit cranes at dusk in the Port of Rotterdam, 29 January 2006. Photo: Alf van Beem, Wikimedia Commons, CC0.",
  },
  persona: { picture: samplePictures["warehouse-dispatcher.jpg"] },
  "positioning-map": {
    source: "U.S. EPA and DOE, 2025 Fuel Economy Guide data",
  },
  profile: { picture: samplePictures["artemis-ii-koch.jpg"] },
  "quote-wall": {
    title: "Training taught the Artemis II crew to work as a team",
    quotes: [
      {
        words: "I’ve taken so much from Christina, Victor, and Jeremy.",
        person: "Reid Wiseman",
        role: "Commander",
        picture: samplePictures["artemis-ii-wiseman.jpg"],
      },
      {
        words: "You need your crewmates, you need your team on the ground",
        person: "Christina Koch",
        role: "Mission specialist",
        picture: samplePictures["artemis-ii-koch.jpg"],
      },
      {
        words: "I think every debrief, we learn something.",
        person: "Victor Glover",
        role: "Pilot",
        picture: samplePictures["artemis-ii-glover.jpg"],
      },
      {
        words: "If you work well as a team, you can do so much better.",
        person: "Jeremy Hansen",
        role: "Mission specialist",
        picture: samplePictures["artemis-ii-hansen.jpg"],
      },
    ],
    source: "NASA, Houston We Have a Podcast, episodes 283 and 417",
  },
  "terminal-output": {
    command: "df --output=source,pcent,target --exclude-type=FILESYSTEM_TYPE",
    placeholder: "FILESYSTEM_TYPE",
    placeholderMeaning: "the filesystem type to hide, such as squashfs",
  },
  video: {
    poster: samplePictures["artemis-ii-clip.jpg"],
    video:
      "https://images.nasa.gov/details/Artemis%20II%20Launches%20Astronauts%20to%20the%20Moon%20(Official%20NASA%20Recap)",
  },
  screenshot: {
    picture: samplePictures["airdesign-agent-at-work.png"],
    callouts: [{ text: "Agent's slide named", x: 0.511, y: 0.065 }],
    caption: "While you review slide 2, the editor shows that an agent is changing slide 3.",
  },
}

const variantSamples: Readonly<Record<string, Sample>> = {
  ...requestCacheVariants,
  ...proveChartVariantSamples,
  ...stateVariantSamples,
  "org-chart/comparison": orgChartComparisonSample,
  "kpi/row": {
    figures: [
      { value: "41%", label: "Nordics gross margin", reference: "+6 pts vs plan" },
      { value: "$18M", label: "Nordics quarterly revenue", reference: "+$2M vs plan" },
      { value: "92%", label: "Nordics renewal rate", reference: "−3 pts vs plan" },
    ],
  },
  "process-flow/chevron": {
    steps: [
      { name: "Collect samples", how: "Draw water at each outlet" },
      { name: "Log samples", how: "Match bottle IDs to sites" },
      { name: "Run tests", how: "Measure lead and copper" },
      { name: "Verify results", how: "Check readings against controls" },
      { name: "Release report", how: "Send signed results to site leads" },
    ],
    focus: "Run tests",
  },
  "comparison/versus": {
    title: "Shared dispatch would assign jobs as calls arrive",
    options: [
      {
        heading: "Current · Branch dispatch",
        points: "Branches assign jobs overnight\nEach branch uses its own queue\nUrgent calls wait for a planner",
      },
      {
        heading: "Proposed · Shared dispatch",
        points:
          "One team assigns jobs as calls arrive\nAll branches use a shared queue\nUrgent calls go to the next free crew",
      },
    ],
    focus: "Proposed · Shared dispatch",
  },
  "list/number": {
    heading: "Top complaints by share of customer interviews",
    items: [
      "Unclear delivery dates · 42%",
      "Slow postal returns · 35%",
      "Different prices in the app · 28%",
      "Hard-to-find loyalty points · 21%",
      "Late replies from live chat · 14%",
    ],
  },
}

const definitions = new Map(blocks().map((block) => [block.name, block]))
const variantProperties: Readonly<Record<string, string>> = {
  "cache-pattern": "policy",
  kpi: "emphasis",
  list: "marker",
  principles: "marker",
  takeaways: "marker",
}
const variantPropertyOf = (block: string, variant?: string) =>
  block === "kpi" && variant === "row" ? "variant" : (variantProperties[block] ?? "variant")
const namedDefaultSamples: Readonly<Record<string, string>> = { list: "bullet" }

export function defaultVariantOf(block: string): string | undefined {
  const definition = definitions.get(block)
  const property = variantPropertyOf(block)
  const value = samples[block]?.[property] ?? definition?.props[property]?.default
  return variantsOf(block).find((variant) => variant === value)
}

export const variantsOf = (block: string): readonly string[] => {
  const variants = [...(definitions.get(block)?.variants ?? []), ...Object.keys(fixtureVariants[block] ?? {})]
  const namedDefault = namedDefaultSamples[block]
  return namedDefault === undefined || variants.includes(namedDefault) ? variants : [namedDefault, ...variants]
}

export function sampleOf(block: string, variant?: string): Sample {
  const sample = samples[block] ?? {}
  if (variant === undefined || variant === defaultVariantOf(block)) return sample
  if (variantsOf(block).includes(variant)) {
    const fixture = fixtureVariants[block]?.[variant]
    if (fixture !== undefined) return { ...sample, ...fixture }
    const property = variantPropertyOf(block, variant)
    if (definitions.get(block)?.props[property] !== undefined)
      return { ...sample, ...variantSamples[`${block}/${variant}`], [property]: variant }
  }
  throw new Error(`${block}: no sample selector for variant ${variant}`)
}

import { advise, BlockPropertyError, choice, filled, names, text, counts } from "../../../tree/index.js"
import { columnFrame, rowFrame } from "../../../tree/index.js"
import { fixedFacts } from "../../../tree/index.js"
import { sized, type Sized } from "../../../plotted-property.js"
import { subtitleMeaning, titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { sourceProperty } from "../../../families/charts/index.js"
import { geography, mapExtent, mapFrame, mapPlot, mapRules, regionsOf } from "../../../families/maps/index.js"

const rules = counts({ least: 2, most: 30, listed: 100, named: 6 })
const printed = new Intl.NumberFormat("en-GB", {
  maximumSignificantDigits: fixedFacts.bubbleMapSampleSignificantDigits,
})

type Extent = ReturnType<typeof mapExtent>

function placesWithin(sites: readonly Sized[], map: Extent) {
  return sites.map(([name, x, y, value]) => {
    if (x === null || y === null || x < map.west || x > map.east || y < map.south || y > map.north)
      throw new BlockPropertyError(
        "sites",
        `Give ${name} a longitude and latitude within the map. Add an outline if the place is outside it.`,
      )
    if (value !== null && value < 0)
      throw new BlockPropertyError(
        "sites",
        `The size for ${name} is negative. Use a value map for a signed rate or a bar chart for signed totals.`,
      )
    return { name, x, y, value }
  })
}

export const bubbleMap = defineBlock({
  name: "bubble-map",
  evidence: ["Places on a map"],
  purpose: "Show where totals are concentrated with circles whose area represents the amount.",
  guidance:
    'Give two to 30 sites and name the geographic pattern in the title. Use the actual longitude and latitude, or an area\'s centroid. For countries, set `geography: "countries"` with at least one Natural Earth `ADM0_A3` code in `areas`; the UK is the default. All sites share one size scale. A zero has no circle and a null is hollow. Name up to six sites the finding needs in `named`, and they are labelled beside their bubbles; `named: []` labels none. Split crowded or widely unequal values by geography or magnitude. Use `location-map` for locations alone.',
  layout: "plot",
  minimum: {
    regular: { w: "{sizing.bubbleMap.minimum.regular.w}", h: "{sizing.bubbleMap.minimum.regular.h}" },
    compact: { w: "{sizing.bubbleMap.minimum.compact.w}", h: "{sizing.bubbleMap.minimum.compact.h}" },
  },
  forms: ["regular", "compact"],
  props: {
    title: text("Hull handles the most parcels", titleMeaning),
    subtitle: text("Parcels handled by United Kingdom hubs, 2025, millions", subtitleMeaning),
    geography: choice(geography, "uk"),
    areas: names(
      [],
      { min: 0, max: mapRules.countries },
      "ADM0_A3 Natural Earth country codes for the map, or empty for all UK regions when geography is uk",
    ),
    sites: {
      ...sized(
        [
          ["Hull", -0.34, 53.745, 80],
          ["Glasgow", -4.25, 55.86, 36],
          ["Bristol", -2.59, 51.45, 20],
          ["London", -0.1276, 51.5072, 26],
          ["Belfast", -5.93, 54.6, 14],
        ],
        { min: 0, max: rules.listed },
      ),
      type: "a list of [place, longitude, latitude, value] rows with distinct place names, 2 to 30 reading best, decimal degrees and non-negative values, or null when the value is unknown",
    },
    named: {
      ...names(["Hull", "Glasgow", "Bristol", "London", "Belfast"], { min: 0, max: rules.listed }),
      type: `a list of places to label beside their bubbles, up to ${String(rules.named)} reading best, with names matching sites`,
    },
    measure: filled("Parcels, millions", "the measure and unit shown in the size key"),
    suffix: text("", "text after each key value, or empty when the heading gives the unit"),
    source: sourceProperty,
  },
  variants: [],
  build: ({ title, subtitle, geography, areas, sites, named, measure, suffix, source }, kit, form) => {
    if (sites.length === 0) throw new BlockPropertyError("sites", "Give at least one place to map.")
    if (sites.length < rules.least)
      advise(
        "sites",
        "block-count",
        "1 place is fewer than the 2 a bubble map needs for a comparison. Add places to compare with, or state the total in text.",
      )
    if (sites.length > rules.most)
      advise(
        "sites",
        "block-count",
        `${String(sites.length)} places are more than the ${String(rules.most)} a bubble map reads well with. Combine nearby places or split them across maps.`,
      )
    if (named.length > rules.named)
      advise(
        "named",
        "block-count",
        `${String(named.length)} labelled places are more than the ${String(rules.named)} a bubble map reads well with. Name only the places the finding needs.`,
      )
    if (geography === "countries" && areas.length === 0)
      throw new BlockPropertyError("areas", "Give the Natural Earth country codes for the area you want to show.")
    const circle = kit.number("{size.80}")
    const dot = kit.number("{space.100}")
    const regions = regionsOf(geography, geography === "uk" ? [] : areas, "areas")
    const room = {
      w: kit.number("{sizing.bubbleMap.map.w}"),
      h: kit.number(form === "regular" ? "{sizing.bubbleMap.map.regular.h}" : "{sizing.bubbleMap.map.compact.h}"),
    }
    const inset = kit.number("{sizing.bubbleMap.map.inset}")
    const labelRoom = kit.number("{sizing.bubbleMap.labelRoom}")
    const extent = mapExtent(regions, room, inset, named.length > 0 ? labelRoom : circle / 2)
    const places = placesWithin(sites, extent)
    const largest = Math.max(...places.map(({ value }) => value ?? 0))
    if (largest === 0)
      throw new BlockPropertyError(
        "sites",
        "Give at least one value above zero. Use a location map to show places without quantities.",
      )
    const diameter = Math.min(circle, extent.w * kit.number("{layout.region.bubbleMap.largestShare}"))
    const middleShare = kit.number("{layout.region.bubbleMap.keyMiddleShare}")
    const smallestShare = kit.number("{layout.region.bubbleMap.keySmallestShare}")
    if (diameter * Math.sqrt(middleShare) < dot)
      throw new BlockPropertyError("areas", "Choose a wider map so the smaller circles and size key remain visible.")
    const shareOf = (value: number) => (value / largest) * (diameter / circle) ** 2
    const diameterOf = (value: number | null) => (value === null ? dot : circle * Math.sqrt(shareOf(value)))
    const tooSmall = places.find(({ value }) => value !== null && value > 0 && diameterOf(value) < dot)
    if (tooSmall !== undefined)
      throw new BlockPropertyError(
        "sites",
        `The circle for ${tooSmall.name} is too small to see. Split the map by magnitude or choose a wider geography.`,
      )
    const points = places.filter(({ value }) => value !== 0)
    for (const [at, place] of points.entries()) {
      if (
        points.slice(0, at).some(({ x, y, value }) => {
          const distance = Math.hypot(x - place.x, y - place.y) * extent.scale
          const difference = Math.abs(diameterOf(value) - diameterOf(place.value))
          return distance + difference / 2 < dot / 2
        })
      )
        throw new BlockPropertyError(
          "sites",
          `Circles of similar size at or near the same location would cover each other at ${place.name}. Combine the values or show separate maps.`,
        )
    }
    const unknown = named.find((name) => !places.some((place) => place.name === name))
    if (unknown !== undefined)
      throw new BlockPropertyError("named", `Choose a place from sites. No site is named ${JSON.stringify(unknown)}.`)

    const labelReach = kit.number("{sizing.bubbleMap.label.h}") / (2 * extent.scale)
    const labels = places
      .filter(({ name }) => named.includes(name))
      .map(({ name, x, y, value }) => {
        const nearby = regions.filter(({ bounds }) => bounds.south <= y + labelReach && bounds.north >= y - labelReach)
        const west = Math.min(x, ...nearby.map(({ bounds }) => bounds.west))
        const east = Math.max(x, ...nearby.map(({ bounds }) => bounds.east))
        const side = x - west < east - x ? "left" : "right"
        const site = side === "left" ? "l" : "r"
        const clearance = value === 0 ? 0 : (diameterOf(value) / 2 + dot) / extent.scale
        const at = side === "left" ? Math.min(west, x - clearance) : Math.max(east, x + clearance)
        const label = kit.part(
          "label",
          {
            name: `Site: ${name}`,
            text: value === 0 ? `${name} (0)` : name,
            size: "caption",
            side,
            fit: "hug",
          },
          { plot: { x: at, y } },
        )
        return {
          label,
          leader:
            value === 0
              ? []
              : [
                  kit.part("leader-line", {
                    name: `Leader: ${name}`,
                    from: `Bubble: ${name} circle`,
                    to: `Site: ${name}`,
                    fromSite: site,
                    toSite: side === "left" ? "r" : "l",
                  }),
                ],
        }
      })

    const map = mapPlot(extent, [
      ...regions.map(({ code, name, outline, bounds }) =>
        kit.part(
          "region",
          { name: `Region: ${name} (${code})`, outline, fill: "land", edge: "map", emphasis: "muted" },
          {
            plot: { x: [bounds.west, bounds.east], y: [bounds.south, bounds.north] },
            sizing: { w: "fill", h: "fill" },
          },
        ),
      ),
      ...points
        .toSorted((a, b) => (b.value ?? 0) - (a.value ?? 0))
        .map(({ name, x, y, value }) => {
          const size = diameterOf(value)
          return kit.part(
            "bubble",
            {
              name: `Bubble: ${name}`,
              look: "map",
              size: value === null ? "unknown" : "known",
            },
            {
              plot: { x, y },
              box: { x: 0, y: 0, w: size, h: size, rotation: 0, flipH: false, flipV: false },
            },
          )
        }),
      ...labels.map(({ label }) => label),
      ...labels.flatMap(({ leader }) => leader),
    ])
    const missing = points.some(({ value }) => value === null)
    const entries = [
      ...[1, middleShare, smallestShare]
        .map((fraction) => largest * fraction)
        .filter((value) => diameterOf(value) >= dot),
      ...(missing ? [null] : []),
    ]
    const key = kit.part(
      "legend",
      {
        name: "Size key",
        heading: measure,
        flow: "column",
        sampleSize: "proportional",
        entries: entries.map((value) => ({
          part: "bubble",
          words: value === null ? "No data" : `${printed.format(value)}${suffix}`,
          diameter: diameterOf(value),
          props: { look: "map", size: value === null ? "unknown" : "known" },
        })),
      },
      {
        box: { x: 0, y: 0, w: "{sizing.bubbleMap.key.w}", h: 0, rotation: 0, flipH: false, flipV: false },
        sizing: { w: "fixed", h: "hug" },
      },
    )
    const frame = mapFrame("Bubble map", { title, subtitle }, map, key, geography, source, kit)
    if (form === "compact") return frame
    const [header, , ...credits] = frame.children
    const guide = columnFrame(
      "Size key and credits",
      { sizing: { w: "fill", h: "hug", maxW: "{layout.region.bubbleMap.guide.w}" }, gap: "{gap.group}" },
      [key, ...credits],
    )
    const body = rowFrame(
      "Map and key",
      { sizing: { w: "fill", h: "fill" }, gap: "{gap.group}", align: "center-center" },
      [map, guide],
    )
    return { ...frame, children: [header!, body] }
  },
  advice: "Name fewer hubs or split the map by geography.",
})

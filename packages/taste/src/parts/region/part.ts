import { isRefusal, props } from "@airdesign/doom"

import { choice, emphasis, emphases, type Property, text } from "../../tree/index.js"
import { fillSettings, rampFill, rampFills, rampSteps } from "../../tree/index.js"
import { definePart } from "../define-part.js"
import { originBox } from "../../tree/index.js"

const swissOutline = "M.7304 .0422L.1797 0 0 .1627 .0058 1 .8522 .741 1 .4398 .7478 .3193 .7217 .3193 .7333 .1928Z"
const coordinate = "(?:0?(?:\\.\\d+)|0|1(?:\\.0+)?)"
const pair = `${coordinate} ${coordinate}`
const rings = new RegExp(`^(?:M${pair}L${pair}(?:[ L]${pair})+Z)+$`)
const phaseFills = rampSteps.map((step) => rampFill("sequential", step))
const outline: Property<string> = {
  type: "closed polygon rings in normalized coordinates from 0 to 1, in an M/L/Z path of up to 4,000 characters",
  default: swissOutline,
  accepts: (value): value is string =>
    typeof value === "string" && !isRefusal(props.geometry.read({ kind: "path", d: value })) && rings.test(value),
}

export const region = definePart({
  name: "region",
  group: "mark",
  tier: "simple",
  props: {
    name: text("Region"),
    outline,
    fill: choice(["land", "missing", ...rampFills, "diverging lower"], "land"),
    edge: choice(["local", "map", "phase-map"], "local"),
    emphasis,
  },
  variants: emphases,
  settings: {
    width: "{part.region.width}",
    height: "{part.region.height}",
    border: "{part.region.border}",
    borderWeight: "{part.region.border.weight}",
    mapBorderWeight: "{part.region.border.weight.map}",
    focus: "{part.region.focus}",
    focusWeight: "{part.region.focus.weight}",
    reversePhases: "{part.region.phase.reverse}",
    fills: {
      ...fillSettings("region"),
      "diverging lower": "{part.region.diverging.lower}",
      land: "{part.region.land}",
      missing: "{part.region.missing}",
    },
  },
  build: ({ name, outline, fill, edge, emphasis }, settings, _content, kit, owner) => {
    const colouredMap = owner === "value-map" && edge === "map" && fill !== "land" && fill !== "missing"
    const map = edge !== "local"
    const missingMap = map && fill === "missing"
    const darkRollout = edge === "phase-map" && kit.number(settings.reversePhases) > 0
    const phase = darkRollout ? phaseFills.findIndex((phaseFill) => phaseFill === fill) : -1
    const regionFill = phaseFills[phaseFills.length - 1 - phase] ?? fill
    const focused = emphasis === "emphasised"
    const outlineColor =
      darkRollout && missingMap
        ? settings.fills.land
        : focused || (map && emphasis !== "muted")
          ? settings.focus
          : settings.border
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "path", d: outline },
        box: originBox(settings.width, settings.height),
        sizing: { w: "fixed", h: "fixed" },
        fills: [{ kind: "solid", color: settings.fills[regionFill] }],
        strokes: [{ kind: "solid", color: colouredMap ? settings.fills.missing : outlineColor }],
        stroke: {
          weight: focused
            ? settings.focusWeight
            : colouredMap || missingMap
              ? settings.mapBorderWeight
              : settings.borderWeight,
          align: "center",
          dash: missingMap ? "dash" : "solid",
        },
      },
    }
  },
})

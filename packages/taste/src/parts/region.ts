import { isRefusal, props } from "@airdesign/doom"

import { choice, emphasis, emphases, type Property, text } from "../block-props.js"
import { fillSettings, rampFills } from "../ramps.js"
import { definePart } from "./define-part.js"
import { originBox } from "../block-tree.js"

const swissOutline = "M.7304 .0422L.1797 0 0 .1627 .0058 1 .8522 .741 1 .4398 .7478 .3193 .7217 .3193 .7333 .1928Z"
const coordinate = "(?:0?(?:\\.\\d+)|0|1(?:\\.0+)?)"
const pair = `${coordinate} ${coordinate}`
const rings = new RegExp(`^(?:M${pair}L${pair}(?:[ L]${pair})+Z)+$`)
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
    edge: choice(["local", "map"], "local"),
    emphasis,
  },
  variants: emphases,
  settings: {
    width: "{part.region.width}",
    height: "{part.region.height}",
    border: "{part.region.border}",
    borderWeight: "{part.region.border.weight}",
    focus: "{part.region.focus}",
    focusWeight: "{part.region.focus.weight}",
    fills: {
      ...fillSettings("region"),
      "diverging lower": "{part.region.diverging.lower}",
      land: "{part.region.land}",
      missing: "{part.region.missing}",
    },
  },
  build: ({ name, outline, fill, edge, emphasis }, settings, _content, _kit, owner) => {
    const colouredMap = owner === "value-map" && edge === "map" && fill !== "land" && fill !== "missing"
    const focused = emphasis === "emphasised"
    const outlineColor = focused || (edge === "map" && emphasis !== "muted") ? settings.focus : settings.border
    return {
      type: "shape",
      name,
      props: {
        geometry: { kind: "path", d: outline },
        box: originBox(settings.width, settings.height),
        sizing: { w: "fixed", h: "fixed" },
        fills: [{ kind: "solid", color: settings.fills[fill] }],
        strokes: [{ kind: "solid", color: colouredMap ? settings.fills.missing : outlineColor }],
        stroke: {
          weight: focused ? settings.focusWeight : colouredMap ? "{stroke.thin}" : settings.borderWeight,
          align: "center",
          dash: edge === "map" && fill === "missing" ? "dash" : "solid",
        },
      },
    }
  },
})

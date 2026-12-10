import { appearanceCopy } from "./appearance-copy"
import { frameCopy } from "./frame-copy"

const layerCount = (count: number, kind: string) =>
  `${new Intl.NumberFormat("en").format(count)} ${kind} ${count === 1 ? "layer" : "layers"}`

export const fontLoadFailed = (where: "this frame" | "these slides") => `Unable to load a font in ${where}.`

const ownKinds = new Intl.ListFormat("en", { style: "long", type: "conjunction" })

export const designCopy = {
  slide: (number: number) => `Slide ${String(number)}`,
  background: "Background",
  theme: "Theme",
  figure: "Figure",
  appearance: "Appearance",
  opacity: "Opacity",
  figureAngle: "Angle",
  figureApart: "Apart",
  figureRefused: "The figure can't be drawn in this pose. Try another angle or apart.",
  customTheme: "Custom theme",
  themeSample: "Aa",
  useTheme: (name: string) => `Use ${name}`,
  backgroundColor: (name: string) => `Background color, ${name}`,
  ...appearanceCopy,
  panels: {
    shape: "Shape",
    path: "Vector",
    connector: "Line",
    group: "Group",
    frame: frameCopy.frame,
  },
  selected: (count: number) => `${String(count)} selected`,
  selectMatching: "Select matching layers",
  titles: { text: "Text", picture: "Image", icon: "Icon" },
  autoFrame: frameCopy.autoFrame,
  layoutFontFailed: `${fontLoadFailed("this frame")} Try again.`,
  themeBlocksFailed: "Unable to load a block in this deck. Check your connection, or reload the page.",
  themeBlocksPending: "Blocks are still loading.",
  ownValues: {
    summary: (kinds: readonly string[]) => (kinds.length === 0 ? "Own values" : `Own ${ownKinds.format(kinds)}`),
    value: (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value)),
    clear: "Clear",
    clearLabel: "Clear the deck's own values",
    show: "Show each of the deck's own values",
    kinds: {
      radius: "corners",
      spacing: "spacing",
      sizing: "sizes",
      layout: "layout",
      color: "colors",
      fontFamily: "fonts",
      fontSize: "type sizes",
      fontWeight: "weights",
      strokeWidth: "lines",
      strokeStyle: "lines",
      opacity: "opacity",
      blur: "blur",
      chart: "charts",
      part: "block parts",
    },
  },
  layoutMeasuring: "Measuring text…",
  layoutFontPending: "Fonts are still loading.",
  removeAutoLayout: frameCopy.removeAutoLayout,
  square: "Rectangle",
  layerName: "Layer name",
  layerNameEmpty: "Enter a name for this layer.",
  renameLayer: (name: string) => `Rename layer: ${name}`,
  nothing: "Nothing on this layer can be changed here yet.",
  mixed: "Mixed",
  points: "pt",
  percent: "%",
  degrees: "°",
  addStop: "Add stop",
  remove: "Remove",
  removeStop: (number: number) => `Remove stop ${String(number)}`,
  stop: (number: number) => `Stop ${String(number)}`,
  heldLayers: {
    hidden: (count: number) => layerCount(count, "hidden"),
    locked: (count: number) => layerCount(count, "locked"),
  },
  heldLayersBack: { hidden: "Show all", locked: "Unlock all" },
} as const

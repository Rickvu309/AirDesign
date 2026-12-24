import { appearanceCopy } from "./appearance-copy"
import { frameCopy } from "./frame-copy"
import { forEachProduct } from "./product-words"

const layerCount = (count: number, kind: string) =>
  `${new Intl.NumberFormat("en").format(count)} ${kind} ${count === 1 ? "layer" : "layers"}`

const ownKinds = new Intl.ListFormat("en", { style: "long", type: "conjunction" })

export const designCopy = {
  background: "Background",
  theme: "Theme",
  figure: "Figure",
  face: "Face",
  faceRefused: "Choose Bust or Initials.",
  appearance: "Appearance",
  opacity: "Opacity",
  figureAngle: "Angle",
  figureApart: "Apart",
  figureRefused: "The figure can't be drawn in this pose. Try another angle or apart.",
  figureWaiting: "This figure's 3D model hasn't loaded, so it can't turn yet.",
  modelUnread: "Unable to read that model. Choose a .glb, .gltf with embedded data, .stl or .obj file.",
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
  layoutFontFailed: "Unable to load a font in this frame. Try again.",
  themeBlocksPending: "Blocks are still loading.",
  ownValues: {
    summary: (kinds: readonly string[]) => (kinds.length === 0 ? "Own values" : `Own ${ownKinds.format(kinds)}`),
    value: (value: unknown) => (typeof value === "string" ? value : JSON.stringify(value)),
    clear: "Clear",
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

export const designFileCopy = forEachProduct(({ file, unit, Unit }) => ({
  slide: (number: number) => `${Unit} ${String(number)}`,
  modelRefused: `Unable to place that model on this ${unit}. Try a simpler file.`,
  modelSimplified: `The model was simplified to fit the ${unit}. Ask your agent for the details.`,
  blocksFailed: `Unable to load a block in this ${file}. Check your connection, or reload the page.`,
  clearOwnValues: `Clear the ${file}'s own values`,
  showOwnValues: `Show each of the ${file}'s own values`,
}))

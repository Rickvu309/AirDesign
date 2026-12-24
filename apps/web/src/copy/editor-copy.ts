import { forEachProduct } from "./product-words.ts"

export const editorCopy = {
  coveredByApp: "Covered by app controls",
  tools: "Tools",
  toolMove: "Move",
  toolHand: "Hand tool",
  loading: "Opening file",
  designPanel: "Design",
  useAsMask: "Use as mask",
  removeMask: "Remove mask",
  detachBlock: "Detach block",
  alignLeft: "Align left",
  alignCenter: "Align center",
  paintKinds: { image: "Image" },
  textTool: "Text",
  moveTools: "Move tools",
  toolMoveKey: "V",
  toolHandKey: "H",
  actions: "Actions",
  actionsSearch: "Search actions, icons and logos",
  exportPdf: "Export as PDF",
  exportPowerPoint: "Export as PowerPoint",
  imageGroup: "Image",
  placeImage: "Place image",
  iconsGroup: "Icons",
  allIcons: "All icons…",
  iconPacks: "Icon packs",
  packTabs: { all: "All", lucide: "Lucide", aws: "AWS", gcp: "GCP", azure: "Azure", k8s: "K8s", tech: "Tech" },
  noActions: "Nothing matches. Try another word.",
  logosGroup: "Logos",
  logoKinds: { logo: "Full logo", mark: "Mark", icon: "Site icon" },
  noLogo: "No logo found. Try the company's web address, like stripe.com.",
  smallLogo: "This site only has small icons, which would print blurry.",
  logosOffline: "Finding logos needs a connection. You can still place an image file.",
  logosLimit: "You have looked up many new logos this hour. Try again later, or place an image file.",
  slideStarts: {
    title: "Title",
    text: "Title and text",
    grid: "Grid",
    blank: "Blank",
  },
  panelAgent: "Agent",
  panelDesign: "Design",
  sidePanel: "Side panel",
  textStyles: {
    display: "Display",
    bigNumber: "Big number",
    title: "Title",
    heading: "Heading",
    body: "Body",
    body2: "Body 2",
    caption: "Caption",
    label: "Label",
  },
  percent: (value: number) => `${String(value)}%`,
} as const

const counted = new Intl.NumberFormat("en")

export const editorFileCopy = forEachProduct(({ file, File, Unit }) => ({
  canvas: `${Unit} canvas`,
  fileGroup: File,
  inFile: `In this ${file}`,
  rename: `Rename ${file}`,
  name: `${File} name`,
  nameEmpty: `Enter a name for this ${file}.`,
}))

export const refusalCopy = {
  tooLarge: "Unable to make this change. It is too large to save.",
  textTooLong: (most: number, what: "paragraphs" | "changes of style") =>
    `Unable to make this change. A text holds up to ${counted.format(most)} ${what}, so split this one across text layers.`,
  nestedTooDeep: (most: number) =>
    `Unable to make this change. Layers sit up to ${counted.format(most)} frames deep, so ungroup some frames first.`,
  cycle: "Unable to put a layer inside itself.",
  refused: "Unable to make this change.",
  accountFull:
    "Unable to save this change because this account is full. Move files you no longer need to Trash, delete them for good, then try again.",
  contentRoom: (block: string) => `Unable to resize the ${block.toLowerCase()}. Its content needs more room.`,
  undoChanged: "Unable to undo. Someone else changed those layers.",
  redoChanged: "Unable to redo. Someone else changed those layers.",
} as const

export const refusalFileCopy = forEachProduct(({ file }) => ({
  layerLimit: (limit: number) => `A ${file} can have up to ${counted.format(limit)} layers.`,
  deckFull: `Unable to save this change because this ${file} is full. Ask its owner to make the change.`,
  sizeFull: `Unable to save this change because this ${file} is full. Continue in a new ${file}.`,
  stale: `Unable to make this change. The ${file} changed, so try again.`,
  unlinked: (block: string) =>
    `Brought back the ${block.toLowerCase()} without its saved design, which is no longer in this ${file}.`,
}))

export const blockCopy = {
  block: (name: string) => `Block: ${name}`,
  detached: (name: string) => `Detached the ${name.toLowerCase()} block from its data.`,
  undo: "Undo",
} as const

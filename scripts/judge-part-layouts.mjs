export const widths = [376, 488, 710]

const equalColumns = { columns: [234, 772, 1310], widths: [488, 488, 488] }
const byColumn = { matchColumn: true }
const arrow = { arrowSpans: [332, 392, 560] }
const leftHeadings = { headingInset: 12, headingAlign: "left" }
const captionSizes = { sizes: ["Caption", "Small", "Regular"], sampleSizes: ["caption", "small", "regular"] }
const wideRegular = { sizes: ["Small", "Regular", "Regular (wide)"] }
const padding = (t, r = t, b = t, l = r) => ({ t, r, b, l })

const layouts = new Map([
  ["arrow", arrow],
  [
    "bar",
    {
      dimensions: [
        [168, 16],
        [252, 24],
        [360, 32],
      ],
    },
  ],
  [
    "big-number",
    {
      sizes: ["Small", "Medium", "Regular"],
      matchProps: [{ size: "small" }, { size: "medium" }, { size: "regular" }],
      emptyHeight: 64,
    },
  ],
  ["callout", byColumn],
  ["caption", { ...equalColumns, sampleSizes: ["compact", "regular", "body"] }],
  ["card", { preferStandalone: true }],
  ["cell", { content: { padding: padding(0, 32) } }],
  ["chevron", byColumn],
  ["code-mark", { explicitHardCases: true }],
  ["code-snippet", { ...byColumn, explicitHardCases: true }],
  ["cycle-arc", byColumn],
  [
    "definition",
    {
      explicitHardCases: true,
      content: { padding: padding(10, 12, 0), align: "top-left" },
      emptyHeight: 80,
      rowExtras: { Default: 40 },
    },
  ],
  ["delta", { ...byColumn, ...wideRegular }],
  ["equation", { ...byColumn, ...equalColumns, explicitHardCases: true, sizes: ["Body", "Heading", "Title"] }],
  ["flow-arrow", arrow],
  ["heat-cell", { ...byColumn, ...equalColumns }],
  [
    "key-value",
    {
      ...leftHeadings,
      sizes: ["Narrow", "Default", "Wide"],
      content: { align: "center-left" },
      emptyTitle: "No key role",
    },
  ],
  [
    "kicker",
    {
      ...byColumn,
      ...leftHeadings,
      headingWidthInset: 12,
      sizes: ["Small headline", "Section headline", "Display headline"],
      content: { padding: padding(6, 12, 0), align: "top-left" },
    },
  ],
  [
    "line",
    {
      dimensions: [
        [240, 80],
        [336, 112],
        [504, 168],
      ],
    },
  ],
  ["list-item", captionSizes],
  ["logo", { emptyTitle: "No artwork", specimenScales: [0.7, 1, 1.25] }],
  [
    "marker-number",
    {
      sizes: ["Plain number", "Regular badge", "Large badge"],
      matchProps: [
        { treatment: "axis", size: "regular" },
        { treatment: "badge", size: "regular" },
        { treatment: "badge", size: "large" },
      ],
    },
  ],
  ["map-pin", { ...byColumn, ...equalColumns }],
  ["milestone", { ...byColumn, ...equalColumns }],
  ["node", { sampleSizes: ["detail", "small", "regular"] }],
  ["note", { ...wideRegular, widths: [320, 416, 620], sampleSizes: ["small", "regular", "regular"] }],
  ["operator", { emptyTitle: "Figures only" }],
  ["point", { pointScales: [0.75, 1, 1.5] }],
  ["progress-bar", { ...byColumn, explicitHardCases: true, sizes: ["Thin", "Small", "Regular"] }],
  [
    "quote",
    {
      content: { padding: padding(10, 16), align: "top-left" },
      rowExtras: { "Long text": 56 },
      emptyTitle: "Empty name",
      explicitNumberCase: true,
    },
  ],
  ["rating", { ...byColumn, ...equalColumns }],
  ["rule", { standaloneContent: { padding: padding(28, 12), align: "top-left" } }],
  ["set", byColumn],
  ["source-line", { content: { padding: padding(0) } }],
  ["status-mark", equalColumns],
  ["tag", equalColumns],
  ["tier", byColumn],
  ["tile", byColumn],
  ["titled-box", captionSizes],
  ["track", byColumn],
  ["value-axis", { plotAxis: true }],
  ["value-label", { sampleSizes: ["regular", "large", "headline"], requiredSize: "headline" }],
])

const defaults = {}
export const layoutFor = (name) => layouts.get(name) ?? defaults

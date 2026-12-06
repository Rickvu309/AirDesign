export const widths = [376, 488, 710]

const equalColumns = { columns: [234, 772, 1310], widths: [488, 488, 488] }
const byColumn = { matchColumn: true }
const flowArrow = { arrowSpans: [300, 400, 488], columns: [234, 778, 1322], widths: [520, 520, 520] }
const leftHeadings = { headingInset: 12, headingAlign: "left" }
const captionSizes = { sizes: ["Caption", "Small", "Regular"], sampleSizes: ["caption", "small", "regular"] }
const wideRegular = { sizes: ["Small", "Regular", "Regular (wide)"] }
const padding = (t, r = t, b = t, l = r) => ({ t, r, b, l })

const layouts = new Map([
  ["area", { ...byColumn, explicitHardCases: true, emptyTitle: "Missing interval" }],
  ["arrow", { ...byColumn, explicitHardCases: true, columns: [234, 730, 1270], widths: [480, 516, 572] }],
  ["avatar", { ...equalColumns, ...leftHeadings, ink: { left: 12 }, specimenScales: [0.75, 0.75, 0.65] }],
  [
    "axis",
    {
      ...byColumn,
      ...equalColumns,
      ...leftHeadings,
      explicitHardCases: true,
      sizes: ["Short", "Medium", "Long"],
      ink: { left: 12, top: 12 },
      rowExtras: { Default: 36 },
    },
  ],
  ["bar", { ...byColumn, explicitHardCases: true, ink: { left: 8 }, emptyHeight: 104 }],
  ["branch", { ...byColumn, explicitHardCases: true, columns: [234, 718, 1214], widths: [468, 480, 628] }],
  [
    "big-number",
    {
      sizes: ["Small", "Medium", "Regular"],
      matchProps: [{ size: "small" }, { size: "medium" }, { size: "regular" }],
      emptyHeight: 64,
    },
  ],
  [
    "bubble",
    {
      ...byColumn,
      ...equalColumns,
      explicitHardCases: true,
      emptyTitle: "No label",
      emptyHeight: 112,
      ink: { left: 148 },
    },
  ],
  [
    "boundary",
    {
      ...equalColumns,
      ...byColumn,
      explicitHardCases: true,
      sizes: ["Two services", "Three services", "Four services"],
      emptyTitle: "No label",
      emptyHeight: 120,
    },
  ],
  [
    "callout",
    {
      ...equalColumns,
      explicitHardCases: true,
      widths: [526, 526, 526],
      ink: { left: 7 },
      emptyHeight: 104,
      specimenScales: [0.82, 1, 1.18],
    },
  ],
  [
    "caption",
    {
      ...equalColumns,
      ...leftHeadings,
      sampleSizes: ["compact", "regular", "body"],
      ink: { left: 12 },
      emptyTitle: "No text",
      emptyHeight: 64,
    },
  ],
  [
    "card",
    {
      ...byColumn,
      explicitHardCases: true,
      columns: [234, 659, 1184],
      widths: [408, 508, 640],
      emptyHeight: 88,
      rowExtras: { Default: 64, Emphasised: 64, "Number text": 24 },
      ink: { top: 8 },
    },
  ],
  ["cell", { ...byColumn, ...leftHeadings, explicitHardCases: true, ink: { left: 12 } }],
  ["chevron", { ...byColumn, specimenScales: [0.82, 1, 1.17] }],
  [
    "code-mark",
    {
      ...equalColumns,
      ...leftHeadings,
      explicitHardCases: true,
      ink: { left: 12 },
      emptyHeight: 64,
      specimenScales: [0.8, 1, 1.2],
    },
  ],
  ["code-snippet", { ...byColumn, explicitHardCases: true }],
  ["connector", { ...byColumn, ...equalColumns, explicitHardCases: true, rowExtras: { "Long text": 84 } }],
  [
    "color-scale",
    { ...byColumn, ...equalColumns, explicitHardCases: true, specimenScales: [0.76, 0.9, 1.06], emptyHeight: 64 },
  ],
  ["cycle-arc", { ...byColumn, columns: [234, 704, 1234], widths: [440, 500, 576] }],
  [
    "definition",
    {
      ...leftHeadings,
      explicitHardCases: true,
      content: { padding: padding(10, 12, 0), align: "top-left" },
      emptyHeight: 80,
      rowExtras: { Default: 40 },
      ink: { left: 12, top: 10 },
    },
  ],
  [
    "device-frame",
    {
      ...byColumn,
      explicitHardCases: true,
      sizes: ["Browser", "Laptop", "Phone", "None"],
      columns: [234, 642, 1098, 1458],
      widths: [384, 432, 336, 384],
      emptyHeight: 156,
    },
  ],
  ["delta", { ...byColumn, ...wideRegular }],
  ["equation", { ...byColumn, ...equalColumns, explicitHardCases: true, sizes: ["Body", "Heading", "Title"] }],
  ["flow-arrow", flowArrow],
  ["heat-cell", { ...byColumn, ...equalColumns }],
  ["header-row", { ...byColumn, explicitHardCases: true, emptyHeight: 120 }],
  [
    "icon-badge",
    {
      ...byColumn,
      columns: [234, 770, 1306],
      widths: [536, 536, 536],
      explicitHardCases: true,
      sizes: ["Small", "Medium", "Large"],
      emptyTitle: "Without label",
    },
  ],
  [
    "key-value",
    {
      ...leftHeadings,
      sizes: ["Narrow", "Default", "Wide"],
      content: { align: "center-left" },
      emptyTitle: "No key role",
      ink: { left: 12, top: 18 },
      rowExtras: { "Long text": 56 },
    },
  ],
  [
    "kicker",
    {
      ...byColumn,
      ...leftHeadings,
      headingWidthInset: 12,
      sizes: ["Small headline", "Section headline", "Title headline"],
      content: { padding: padding(6, 12, 16), align: "top-left" },
      emptyHeight: 112,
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
  ["leader-line", { ...leftHeadings, ink: { left: 12 }, emptyHeight: 64 }],
  [
    "legend",
    {
      ...equalColumns,
      ...leftHeadings,
      explicitHardCases: true,
      content: { align: "top-left" },
      ink: { left: 12, top: 8 },
      specimenScales: [0.8, 1, 1.16],
      emptyTitle: "No heading",
      emptyHeight: 64,
      rowExtras: { "Long text": 54, "Number text": 66 },
    },
  ],
  ["list-item", { ...captionSizes, ink: { left: 12 }, emptyTitle: "No text", emptyHeight: 64 }],
  ["logo", { emptyTitle: "No artwork", specimenScales: [0.8, 0.95, 1.25] }],
  [
    "marker-number",
    {
      sizes: ["Plain number", "Regular badge", "Large badge"],
      matchProps: [
        { treatment: "axis", size: "regular" },
        { treatment: "badge", size: "regular" },
        { treatment: "badge", size: "large" },
      ],
      ink: { top: 48 },
    },
  ],
  [
    "map-pin",
    {
      ...byColumn,
      ...equalColumns,
      sizes: ["Regular", "Large", "Extra large"],
      emptyTitle: "No label",
      emptyHeight: 96,
    },
  ],
  ["milestone", { ...byColumn, ...equalColumns }],
  ["node", { sampleSizes: ["detail", "small", "regular"], rowExtras: { "Long text": 72 } }],
  [
    "note",
    {
      ...leftHeadings,
      sizes: ["Small", "Regular, narrow", "Regular, wide"],
      widths: [320, 416, 620],
      sampleSizes: ["small", "regular", "regular"],
      ink: { left: 12, top: 10 },
      emptyHeight: 64,
      rowExtras: { "Long text": 24, "Number text": 342 },
    },
  ],
  ["operator", { emptyTitle: "Figures only" }],
  [
    "panel",
    {
      ...byColumn,
      explicitHardCases: true,
      emptyTitle: "No title",
      emptyHeight: 112,
      rowExtras: { "Long text": 36 },
      specimenScales: [1, 0.92, 0.92],
    },
  ],
  ["picture-mask", { ...byColumn, explicitHardCases: true, ink: { top: 16 } }],
  ["point", { ...byColumn, explicitHardCases: true }],
  ["progress-bar", { ...byColumn, explicitHardCases: true, sizes: ["Thin", "Small", "Regular"], emptyHeight: 72 }],
  [
    "range-bar",
    {
      ...byColumn,
      ...equalColumns,
      explicitHardCases: true,
      rowExtras: { "Long text": 30 },
      ink: { top: 4 },
      emptyHeight: 80,
    },
  ],
  [
    "quote",
    {
      columns: [234, 661, 1238],
      widths: [410, 560, 604],
      content: { padding: padding(10, 16), align: "top-left" },
      rowExtras: { "Long text": 56 },
      emptyTitle: "Empty name",
      explicitNumberCase: true,
      ink: { left: 12, top: 10 },
    },
  ],
  ["rating", { ...byColumn, ...equalColumns, ink: { top: 16 }, emptyHeight: 96 }],
  [
    "reference-line",
    {
      dimensions: [
        [340, 220],
        [460, 252],
        [640, 280],
      ],
      explicitHardCases: true,
    },
  ],
  [
    "region",
    {
      ...byColumn,
      ...equalColumns,
      explicitHardCases: true,
      emptyTitle: "No data",
      emptyHeight: 116,
      rowExtras: { "Long text": 24 },
    },
  ],
  [
    "row",
    {
      ...byColumn,
      explicitHardCases: true,
      columns: [234, 666, 1210],
      widths: [376, 488, 632],
      ink: { left: 12 },
      emptyHeight: 76,
      rowExtras: { "Long text": 28 },
    },
  ],
  [
    "rule",
    {
      ...byColumn,
      ...leftHeadings,
      columns: [234, 714, 1246],
      widths: [312, 364, 464],
      explicitHardCases: true,
      standaloneContent: { align: "top-left" },
      ink: { left: 12 },
      emptyHeight: 64,
      rowExtras: { "Long text": 20 },
    },
  ],
  [
    "segment",
    { ...byColumn, ...equalColumns, explicitHardCases: true, emptyTitle: "Unlabelled", rowExtras: { "Long text": 40 } },
  ],
  ["set", { ...byColumn, explicitHardCases: true, emptyHeight: 76, rowExtras: { "Long text": 76 } }],
  ["slice", { ...byColumn, ...equalColumns, explicitHardCases: true, rowExtras: { "Long text": 40 } }],
  [
    "source-line",
    {
      ...byColumn,
      ...equalColumns,
      ...leftHeadings,
      explicitHardCases: true,
      sizes: ["Source", "With attribution", "With boundary credit"],
      ink: { left: 12, top: 32 },
    },
  ],
  [
    "sparkline",
    {
      ...byColumn,
      ...equalColumns,
      ...leftHeadings,
      explicitHardCases: true,
      explicitNumberCase: true,
      sizes: ["Word", "Small", "Regular"],
      emptyHeight: 126,
      rowExtras: { "Long text": 28 },
      ink: { left: 12, top: 12 },
    },
  ],
  [
    "status-mark",
    {
      columns: [210, 670, 1230],
      widths: [440, 560, 640],
      content: { padding: padding(0, 4), align: "center-center" },
    },
  ],
  [
    "swimlane",
    {
      ...byColumn,
      ...wideRegular,
      explicitHardCases: true,
      emptyTitle: "Empty lane",
      emptyHeight: 96,
      ink: { left: 12 },
    },
  ],
  [
    "swatch",
    {
      ...byColumn,
      ...equalColumns,
      ...leftHeadings,
      explicitHardCases: true,
      content: { align: "center-left" },
      ink: { left: 12 },
    },
  ],
  [
    "step-line",
    {
      ...equalColumns,
      ...byColumn,
      ...leftHeadings,
      explicitHardCases: true,
      emptyTitle: "No labels",
      emptyHeight: 120,
      rowExtras: { "Long text": 24 },
      ink: { left: 12 },
    },
  ],
  ["tag", equalColumns],
  ["tick", { ...byColumn, explicitHardCases: true, columns: [234, 700, 1226], widths: [430, 490, 616] }],
  [
    "tick-box",
    { ...equalColumns, ...byColumn, explicitHardCases: true, content: { align: "center-left" }, ink: { left: 40 } },
  ],
  ["target-mark", { ...byColumn, ...equalColumns, explicitHardCases: true, emptyTitle: "No label", emptyHeight: 64 }],
  [
    "threshold-label",
    {
      ...byColumn,
      ...leftHeadings,
      explicitHardCases: true,
      emptyTitle: "No label",
      sizes: ["Narrow", "Regular", "Wide"],
      columns: [224, 708, 1236],
      widths: [468, 512, 564],
      rowExtras: { "Long text": 12 },
      ink: { left: 12 },
    },
  ],
  ["tier", byColumn],
  ["tile", byColumn],
  ["titled-box", { ...captionSizes, emptyHeight: 96, rowExtras: { "Long text": 30 }, specimenScales: [1, 1, 0.97] }],
  ["time-axis", { ...byColumn, explicitHardCases: true, emptyTitle: "No dates", emptyHeight: 64 }],
  ["track", { ...byColumn, explicitHardCases: true, emptyHeight: 112, ink: { top: 56 } }],
  ["value-axis", { plotAxis: true }],
  ["value-label", { ...byColumn, explicitHardCases: true }],
  ["whisker", { ...byColumn, ...equalColumns, explicitHardCases: true }],
])

const defaults = {}
export const layoutFor = (name) => layouts.get(name) ?? defaults

import { textLayer } from "../../../parts/index.js"
import { advise, BlockPropertyError, filled, items, counts } from "../../../tree/index.js"
import {
  drawBlock,
  type Child,
  type LayoutFrame,
  type PartNode,
  columnFrame,
  originBox,
  rowFrame,
} from "../../../tree/index.js"
import { codeExcerpt, codeLines } from "../../../tree/index.js"
import { defineBlock } from "../../../families/kit/index.js"

const limits = counts({ lines: 12, columns: 80, notes: 2 })
const sample = [
  "function readyJobs(queue) {",
  "  const ready = queue.filter(job => {",
  '    return job.status === "ready";',
  "  });",
  "  // Input validation omitted.",
  "",
  "  return ready.sort((a, b) => {",
  "    return a.priority - b.priority;",
  "  });",
  "}",
].join("\n")

function footnote(number: number, text: string) {
  const name = `Line ${String(number)} note`
  const look = { style: "body2", size: "{part.footnote.size}", color: { var: "text2" } } as const
  return drawBlock(
    rowFrame(name, { sizing: { w: "fill", h: "hug" }, gap: "{part.footnote.gap}" }, [
      textLayer(
        { name: `${name} number`, text: `[${String(number)}]`, emphasis: "default" },
        { ...look, hug: true, figures: "tabular", bold: true },
      ),
      textLayer({ name: `${name} text`, text, emphasis: "default" }, { ...look, lastWordsTogether: true }),
    ]),
  )
}

function besideListing(snippet: PartNode, notes: ReadonlyMap<number, Child>, lines: readonly string[]): LayoutFrame {
  return rowFrame("Annotated listing", { sizing: { w: "fill", h: "hug" }, gap: "{gap.related}" }, [
    snippet,
    columnFrame(
      "Line notes",
      { box: originBox("{sizing.codeBlock.notes}", 0), sizing: { w: "fixed", h: "hug" } },
      lines.map((_, at) => {
        const number = at + 1
        const note = notes.get(number)
        return columnFrame(
          `Note at line ${String(number)}`,
          { box: originBox(0, "{part.code-snippet.height}"), sizing: { w: "fill", h: "fixed" }, align: "center-left" },
          note === undefined ? [] : [note],
        )
      }),
    ),
  ])
}

export const codeBlock = defineBlock({
  name: "code-block",
  evidence: ["An example of a method, code, API exchange or shortcut", "Code, an API exchange or command output"],
  purpose: "Show how a short code excerpt works.",
  guidance:
    'Introduce the excerpt with one sentence that says what to look for. Use a language or file name as the code label. Preserve indentation and show omissions with a comment in the language’s syntax. Break lines at syntactically valid points before they reach 80 characters or run past the box. Give up to two notes, each with its visible line number as text, such as { line: "8", text: "Low numbers first." }.',
  layout: "sequence",
  forms: ["beside", "below"],
  minimum: { w: "{sizing.codeBlock.minimum.w}", h: "{sizing.codeBlock.minimum.h}" },
  props: {
    introduction: filled("the function returns ready jobs in ascending priority order."),
    file: filled("queue.js", "the language or file name"),
    code: codeExcerpt(sample),
    notes: items(
      ["line", "text"],
      [
        { line: "3", text: "Keep ready jobs." },
        { line: "8", text: "Low numbers first." },
      ],
      { min: 0, max: 99 },
    ),
  },
  variants: [],
  advice: "Break the code at a valid boundary or move the full listing to an appendix.",
  build: ({ introduction, file, code, notes }, kit, form) => {
    const lines = codeLines(code)
    if (lines.length > limits.lines)
      advise(
        "code",
        "block-count",
        `${String(lines.length)} lines are more than the ${String(limits.lines)} a listing reads well with. Split it across code-block blocks, or move the full listing to an appendix.`,
      )
    const longest = Math.max(...lines.map((line) => [...line].length))
    if (longest > limits.columns)
      advise(
        "code",
        "block-words",
        `a line has ${String(longest)} characters, and one reads best at ${String(limits.columns)} or fewer. Break it at a valid boundary.`,
      )
    if (notes.length > limits.notes)
      advise(
        "notes",
        "block-count",
        `${String(notes.length)} notes are more than the ${String(limits.notes)} a listing reads well with. Keep the lines the point needs, or split the listing across code-block blocks.`,
      )
    const annotations = notes
      .map(({ line, text }) => {
        const number = Number(line)
        if (!/^\d+$/u.test(line) || number < 1 || number > lines.length || text.trim() === "" || text.includes("\n"))
          throw new BlockPropertyError(
            "notes",
            "code-block: give each note one short explanation and a visible line number.",
          )
        return { number, text }
      })
      .toSorted((left, right) => left.number - right.number)
    if (new Set(annotations.map(({ number }) => number)).size !== annotations.length)
      throw new BlockPropertyError("notes", "code-block: give each noted line one explanation.")

    const beside = form === "beside" && annotations.length > 0
    const snippet = kit.part("code-snippet", { code, highlights: annotations.map(({ number }) => number) })
    const notesByLine = new Map(annotations.map(({ number, text }) => [number, footnote(number, text)]))
    const listing = kit.part(
      "panel",
      { name: "Listing", title: "" },
      { children: beside ? [besideListing(snippet, notesByLine, lines)] : [snippet] },
    )
    const listingInset = "{space.300}"

    return columnFrame(
      "Code block",
      {
        box: originBox("{layout.region.codeBlock.w}", "{layout.region.codeBlock.h}"),
        sizing: { w: "fixed", h: "hug" },
        gap: beside ? "{space.400}" : "{gap.related}",
      },
      [
        kit.part("code-mark", {
          name: "Introduction",
          before: "In ",
          code: file,
          after: `, ${introduction}`,
          emphasis: "emphasised",
        }),
        {
          ...listing,
          props: {
            ...listing.props,
            layout: {
              mode: "column",
              gap: "{part.panel.gap}",
              padding: { t: listingInset, r: listingInset, b: listingInset, l: listingInset },
              align: "top-left",
            },
          },
        },
        ...(beside ? [] : notesByLine.values()),
      ],
    )
  },
})

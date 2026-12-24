export const roles = [
  "button",
  "link",
  "tab",
  "option",
  "menuitem",
  "radio",
  "checkbox",
  "switch",
  "textbox",
  "combobox",
  "searchbox",
  "slider",
  "spinbutton",
  "dialog",
  "group",
  "heading",
  "region",
  "listbox",
  "menu",
  "tabpanel",
  "log",
  "status",
  "img",
]

export const clickable = ["button", "link", "tab", "option", "menuitem", "radio", "checkbox", "switch", "combobox"]

export const regions = {
  page: null,
  canvas: "[data-slide-box]",
  slides: "[data-slide-list]",
  panel: "[data-editor-panel]",
  design: "[data-design-panel]",
}

const keyNames = { mod: "ControlOrMeta", cmd: "ControlOrMeta", ctrl: "Control", option: "Alt", esc: "Escape" }

export const grammar = [
  "sign in [as <email>]           the proof account drive@example.com unless named; steps that need it sign in first",
  "new deck [style <id>] [format wide|standard]",
  "                               a blank deck from Home's New deck; with a style or format, the agent's createDeck makes it",
  "new page <format>              a blank page portrait, square, story, a4 or poster, at the address Home's New sends",
  "open last|<deck>|/<path>       reopen this run's last deck, a deck by id, or an app path ({deck} is the open deck)",
  "slide <n>                      show slide n",
  "click [<role>] <name>          a control by its full accessible name or its exact words; also click slide <n>, click layer <name>",
  "double-click, right-click      the same targets as click",
  "select <layer>                 select a layer on the canvas by its name or its words",
  "drag <layer> by <dx> <dy>      drag a layer by slide pixels",
  "fill [<role>] <name> with <text>  replace a field's value",
  "type <text>                    type into what has focus",
  "press <chord> [<chord>...]     keys such as Mod+z, Shift+Enter, Escape",
  "see [no] <words>               wait until those exact words or a control with that full name show, or are gone",
  "wait saved                     wait for the save status to read saved",
  "shot [page|canvas|slides|panel|design|layer <name>|<role> <name>|region <x> <y> <w> <h>] [as <label>]",
  "read layers|layer <name>|[<role>] <name>  the saved layers, one saved layer, or a field's value",
  "agent <execute script>         airdesign_execute as a connected agent on the open deck, then stop its run;",
  "                               {result} is the last text result, such as the id insert() gave",
  "size <w>x<h>                   resize the page",
  "reload                         reload the page",
]

export const example = [
  "new deck",
  'agent insert({ parent: get().slides[0], kind: "text", text: "Churn fell" })',
  "select Churn fell",
  "press Delete",
  "see no Churn fell",
  "press Mod+z",
  "see Churn fell",
  "shot canvas",
]

export function stepHelp() {
  const quoted = example.map((each) => `'${each}'`).join(" ")
  return [
    "Steps:",
    ...grammar.map((line) => `  ${line}`),
    "Names match in full: see Slide 2 does not match a button named Slide 2 of 2.",
    "Mod+z takes back a person's own edit; an agent's run is taken back by its airdesign_undo_run, not by a step.",
    "Example, an agent's insert and a person's delete and undo, ending in a picture:",
    `  verify-airdesign drive <run> ${quoted}`,
  ].join("\n")
}

const unquote = (text) => text.replace(/^"(.*)"$/s, "$1").replace(/^'(.*)'$/s, "$1")

function named(words, kinds = roles) {
  const [first, ...rest] = words.split(" ")
  if (kinds.includes(first) && rest.length > 0) return { role: first, name: unquote(rest.join(" ")) }
  return { name: unquote(words) }
}

function target(words) {
  const slide = /^slide (\d+)$/.exec(words)
  if (slide) return { kind: "slide", n: Number(slide[1]) }
  if (words.startsWith("layer ")) return { kind: "layer", name: unquote(words.slice(6)) }
  return { kind: "control", ...named(words) }
}

function chord(key) {
  return key
    .split("+")
    .map((part) => keyNames[part.toLowerCase()] ?? (part.length === 1 ? part : part[0].toUpperCase() + part.slice(1)))
    .join("+")
}

function shotOf(words) {
  const label = / as ([\w-]+)$/.exec(words)
  const what = label ? words.slice(0, label.index) : words
  const base = label ? { label: label[1] } : {}
  if (what === "" || Object.hasOwn(regions, what)) return { verb: "shot", region: what || "page", ...base }
  const region = /^region (\d+) (\d+) (\d+) (\d+)$/.exec(what)
  if (region) {
    const [x, y, width, height] = region.slice(1).map(Number)
    return { verb: "shot", clip: { x, y, width, height }, ...base }
  }
  if (what.startsWith("layer ")) return { verb: "shot", layer: unquote(what.slice(6)), ...base }
  const control = named(what)
  if (control.role === undefined) return undefined
  return { verb: "shot", control, ...base }
}

function readOf(words) {
  if (words === "layers") return { verb: "read", layers: true }
  if (words.startsWith("layer ")) return { verb: "read", layer: unquote(words.slice(6)) }
  return words === "" ? undefined : { verb: "read", control: named(words) }
}

const parsers = [
  [/^sign in(?: as (\S+@\S+))?$/, (m) => ({ verb: "sign-in", ...(m[1] ? { email: m[1] } : {}) })],
  [
    /^new deck(?: style (\S+))?(?: format (wide|standard))?$/,
    (m) => ({ verb: "new-deck", ...(m[1] ? { style: m[1] } : {}), ...(m[2] ? { format: m[2] } : {}) }),
  ],
  [/^new page (a4|poster|square|portrait|story)$/, (m) => ({ verb: "new-page", format: m[1] })],
  [/^open (\S+)$/, (m) => ({ verb: "open", to: m[1] })],
  [/^slide (\d+)$/, (m) => ({ verb: "click", target: { kind: "slide", n: Number(m[1]) }, button: "left", count: 1 })],
  [
    /^(click|double-click|right-click) (.+)$/,
    (m) => ({
      verb: "click",
      target: target(m[2]),
      button: m[1] === "right-click" ? "right" : "left",
      count: m[1] === "double-click" ? 2 : 1,
    }),
  ],
  [
    /^select (.+)$/,
    (m) => ({ verb: "click", target: { kind: "layer", name: unquote(m[1]) }, button: "left", count: 1 }),
  ],
  [
    /^drag (.+) by (-?\d+) (-?\d+)$/,
    (m) => ({ verb: "drag", layer: unquote(m[1]), dx: Number(m[2]), dy: Number(m[3]) }),
  ],
  [/^fill (.+?) with (.*)$/s, (m) => ({ verb: "fill", control: named(m[1]), text: unquote(m[2]) })],
  [/^type (.+)$/s, (m) => ({ verb: "type", text: unquote(m[1]) })],
  [/^press (.+)$/, (m) => ({ verb: "press", keys: m[1].split(/\s+/).map(chord) })],
  [/^see no (.+)$/, (m) => ({ verb: "see", absent: true, ...named(m[1]) })],
  [/^see (.+)$/, (m) => ({ verb: "see", absent: false, ...named(m[1]) })],
  [/^wait saved$/, () => ({ verb: "wait-saved" })],
  [/^shot(?: (.+))?$/, (m) => shotOf(m[1] ?? "")],
  [/^read (.+)$/, (m) => readOf(m[1])],
  [/^agent (.+)$/s, (m) => ({ verb: "agent", script: m[1] })],
  [/^size (\d+)x(\d+)$/, (m) => ({ verb: "size", width: Number(m[1]), height: Number(m[2]) })],
  [/^reload$/, () => ({ verb: "reload" })],
]

export function parseStep(text) {
  const said = text.trim().replace(/[ \t]+/g, " ")
  for (const [pattern, make] of parsers) {
    const found = pattern.exec(said)
    if (!found) continue
    const step = make(found)
    if (step !== undefined) return { ok: true, step: { ...step, said } }
  }
  return { ok: false, message: `cannot read step "${said}".\n${stepHelp()}` }
}

export function parseSteps(texts) {
  const steps = []
  for (const text of texts) {
    if (text.trim() === "") continue
    const read = parseStep(text)
    if (!read.ok) return read
    steps.push(read.step)
  }
  if (steps.length === 0) return { ok: false, message: `name at least one step.\n${stepHelp()}` }
  return { ok: true, steps }
}

export function ariaNames(snapshot) {
  const found = []
  for (const line of snapshot.split("\n")) {
    const match = /^\s*- (\w+) "((?:[^"\\]|\\.)*)"/.exec(line)
    if (match) found.push({ role: match[1], name: match[2].replace(/\\"/g, '"') })
  }
  return found
}

const wordsOf = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])

export function nearest(wanted, names, limit = 8) {
  const want = wordsOf(wanted)
  const lower = wanted.toLowerCase()
  const score = (name) => {
    const have = wordsOf(name)
    const shared = [...want].filter((word) => have.has(word)).length
    const inside = name.toLowerCase().includes(lower) || lower.includes(name.toLowerCase()) ? 2 : 0
    return shared + inside
  }
  const unique = [...new Set(names)]
  return unique
    .map((name, at) => ({ name, at, score: score(name) }))
    .toSorted((a, b) => b.score - a.score || a.at - b.at)
    .slice(0, limit)
    .map(({ name }) => name)
}

export function fullNames(wanted, shown) {
  const lower = wanted.toLowerCase()
  return shown.filter((each) => each.name.toLowerCase().includes(lower) && each.name !== wanted)
}

export function describeControl({ role, name }) {
  return role === undefined ? `a control or words "${name}"` : `a ${role} named "${name}"`
}

import { optimize } from "svgo"

const drawn = new Set([
  "g",
  "path",
  "rect",
  "circle",
  "ellipse",
  "line",
  "polyline",
  "polygon",
  "defs",
  "linearGradient",
  "radialGradient",
  "stop",
  "clipPath",
  "mask",
  "use",
])
const editorLeftovers = new Set(["title", "desc", "metadata"])
const reactNames = {
  id: "id",
  d: "d",
  x: "x",
  y: "y",
  x1: "x1",
  y1: "y1",
  x2: "x2",
  y2: "y2",
  cx: "cx",
  cy: "cy",
  r: "r",
  rx: "rx",
  ry: "ry",
  fx: "fx",
  fy: "fy",
  width: "width",
  height: "height",
  points: "points",
  transform: "transform",
  offset: "offset",
  opacity: "opacity",
  fill: "fill",
  "fill-rule": "fillRule",
  "fill-opacity": "fillOpacity",
  stroke: "stroke",
  "stroke-width": "strokeWidth",
  "stroke-linecap": "strokeLinecap",
  "stroke-linejoin": "strokeLinejoin",
  "stroke-miterlimit": "strokeMiterlimit",
  "stroke-dasharray": "strokeDasharray",
  "stroke-dashoffset": "strokeDashoffset",
  "stroke-opacity": "strokeOpacity",
  "clip-path": "clipPath",
  "clip-rule": "clipRule",
  mask: "mask",
  "stop-color": "stopColor",
  "stop-opacity": "stopOpacity",
  gradientUnits: "gradientUnits",
  gradientTransform: "gradientTransform",
  spreadMethod: "spreadMethod",
  clipPathUnits: "clipPathUnits",
  maskUnits: "maskUnits",
  maskContentUnits: "maskContentUnits",
  href: "href",
  display: "display",
  visibility: "visibility",
}
const allowedReact = new Set(Object.values(reactNames))
const referring = new Set(["use", "linearGradient", "radialGradient"])
const painting = new Set(Object.keys(reactNames).filter((name) => !["id", "href", "d", "points"].includes(name)))
const xmlEscapes = new Set(["amp", "lt", "gt", "quot", "apos"])

const inFilter = (element) => element.name.startsWith("fe")

const refuse = (why) => {
  throw new Error(why)
}

const urls = (value) => [...String(value).matchAll(/url\(\s*['"]?([^'")]*)['"]?\s*\)/gi)].map((match) => match[1])

const unread = (element) => element.name.includes(":") || editorLeftovers.has(element.name)

const elementsOf = (node) =>
  (node.children ?? []).flatMap((child) =>
    child.type === "element" && !unread(child) ? [child, ...elementsOf(child)] : [],
  )

function refuseEntities(source) {
  if (/<!ENTITY/i.test(source) || /<!DOCTYPE[^>]*\[/i.test(source)) refuse("entity declarations are refused")
  for (const [, name] of source.matchAll(/&([a-zA-Z][\w.-]*);/g))
    if (!xmlEscapes.has(name)) refuse(`entity &${name}; is refused`)
}

function refuseActive(root) {
  for (const element of elementsOf(root)) {
    const { name } = element
    if (name === "a" && Object.keys(element.attributes).some((attribute) => /(^|:)href$/.test(attribute)))
      refuse("element a with a link is refused")
    if (Object.hasOwn(element.attributes, "filter")) refuse(`a filter on ${name} is refused`)
    if (!["svg", "style", "a", "filter"].includes(name) && !drawn.has(name) && !inFilter(element))
      refuse(`element ${name} is refused`)
    if (name === "style") {
      const css = element.children.map((child) => child.value ?? "").join("")
      if (css.includes("\\")) refuse("style holds an escape")
      if (/@import/i.test(css) || urls(css).some((url) => !url.startsWith("#")))
        refuse("style holds an import or an external url")
    }
    for (const [attribute, value] of Object.entries(element.attributes)) {
      if (/^on/i.test(attribute)) refuse(`attribute ${attribute} is refused`)
      if (/(^|:)href$/.test(attribute) && !String(value).startsWith("#"))
        refuse(`href ${value} points outside the icon`)
      if (String(value).includes("\\")) refuse(`attribute ${attribute} holds an escape`)
      if (/javascript:/i.test(String(value))) refuse(`attribute ${attribute} holds a script url`)
      if (urls(value).some((url) => !url.startsWith("#"))) refuse(`url ${value} points outside the icon`)
    }
  }
}

const numbers = (text) =>
  (text ?? "")
    .trim()
    .split(/[\s,]+/)
    .filter(Boolean)
    .map(Number)

function boxOf(attributes) {
  const box = numbers(attributes.viewBox)
  if (box.length === 4 && box.every(Number.isFinite)) return box
  const [width, height] = [attributes.width, attributes.height].map((size) => Number.parseFloat(size ?? ""))
  if (Number.isFinite(width) && Number.isFinite(height)) return [0, 0, width, height]
  return refuse("the svg names no viewBox and no size")
}

export const decimalsFor = (box) => Math.max(1, 3 - Math.floor(Math.log10(Math.max(box[2], box[3]))))

const rounded = (value, decimals) => String(Number(value.toFixed(decimals)))

function rootOf(source, plugins, decimals) {
  let found
  optimize(source, {
    multipass: false,
    floatPrecision: decimals,
    plugins: [...plugins, { name: "keep-tree", fn: (root) => void (found = root) }],
  })
  return found
}

const svgOf = (root) =>
  root.children.find((child) => child.type === "element" && child.name === "svg") ?? refuse("no svg element")

const placed = (box) => ({
  name: "place-at-origin",
  fn: (root) => {
    const svg = svgOf(root)
    const kept = Object.fromEntries(Object.entries(svg.attributes).filter(([name]) => painting.has(name)))
    const shift = box[0] === 0 && box[1] === 0 ? {} : { transform: `translate(${-box[0]} ${-box[1]})` }
    if (Object.keys(kept).length + Object.keys(shift).length === 0) return
    for (const name of Object.keys(kept)) delete svg.attributes[name]
    svg.children = [{ type: "element", name: "g", attributes: { ...kept, ...shift }, children: svg.children }]
  },
})

const cleaning = [
  "removeXlink",
  {
    name: "preset-default",
    params: {
      overrides: { inlineStyles: { onlyMatchedOnce: false }, removeUnknownsAndDefaults: { keepRoleAttr: false } },
    },
  },
  "convertStyleToAttrs",
  "removeTitle",
  "removeEditorsNSData",
]

const letters = (index) =>
  index < 26 ? String.fromCharCode(97 + index) : letters(Math.floor(index / 26) - 1) + letters(index % 26)

function rebuilt(element, rename) {
  if (unread(element) || element.name === "filter") return []
  if (element.name === "a") return rebuilt({ ...element, name: "g" }, rename)
  if (element.name === "style") return refuse("a style sheet is left that cannot be inlined")
  if (!drawn.has(element.name)) return refuse(`element ${element.name} is refused`)
  const attributes = {}
  for (const [name, value] of Object.entries(element.attributes)) {
    const react = reactNames[name]
    if (react === undefined) continue
    if (react === "id") {
      if (rename.has(value)) attributes.id = rename.get(value)
      continue
    }
    if (react === "href") {
      if (!referring.has(element.name)) continue
      attributes.href = `#${rename.get(value.slice(1)) ?? refuse(`href ${value} names no element in this icon`)}`
      continue
    }
    attributes[react] = String(value).replace(
      /url\(\s*['"]?#([^'")]*)['"]?\s*\)/g,
      (_, id) => `url(#${rename.get(id) ?? refuse(`url(#${id}) names a missing element`)})`,
    )
  }
  const children = element.children
    .filter((child) => child.type === "element")
    .flatMap((child) => rebuilt(child, rename))
  return [children.length === 0 ? [element.name, attributes] : [element.name, attributes, children]]
}

function referencedIds(root) {
  const named = []
  for (const element of elementsOf(root))
    for (const [name, value] of Object.entries(element.attributes)) {
      if (name === "href" && String(value).startsWith("#")) named.push(String(value).slice(1))
      for (const url of urls(value)) if (url.startsWith("#")) named.push(url.slice(1))
    }
  const defined = elementsOf(root).flatMap((element) =>
    element.attributes.id === undefined ? [] : [element.attributes.id],
  )
  for (const id of named) if (!defined.includes(id)) refuse(`url(#${id}) names a missing element`)
  const wanted = new Set(named)
  return new Map([...new Set(defined.filter((id) => wanted.has(id)))].map((id, index) => [id, letters(index)]))
}

export function compiledIcon(source) {
  refuseEntities(source)
  const raw = rootOf(source, [{ name: "refuse-active", fn: (root) => void refuseActive(root) }], 3)
  const box = boxOf(svgOf(raw).attributes)
  if (!(box[2] > 0 && box[3] > 0)) refuse("the viewBox has no area")
  const decimals = decimalsFor(box)
  const clean = rootOf(source, [placed(box), ...cleaning], decimals)
  const svg = svgOf(clean)
  const rename = referencedIds(svg)
  const nodes = svg.children.filter((child) => child.type === "element").flatMap((child) => rebuilt(child, rename))
  if (nodes.length === 0) refuse("nothing is left to draw")
  const icon = { viewBox: `0 0 ${rounded(box[2], decimals)} ${rounded(box[3], decimals)}`, nodes }
  const [problem] = iconProblems(icon)
  if (problem !== undefined) refuse(problem)
  return icon
}

function walk(nodes, visit) {
  for (const [tag, attributes, children] of nodes) {
    visit(tag, attributes)
    if (children !== undefined) walk(children, visit)
  }
}

export function iconProblems({ viewBox, nodes }) {
  const problems = []
  const box = numbers(viewBox)
  if (box.length !== 4 || box[0] !== 0 || box[1] !== 0) problems.push(`viewBox ${viewBox} does not start at 0 0`)
  if (!(box[2] > 0 && box[3] > 0)) problems.push(`viewBox ${viewBox} has no area`)
  const ids = new Set()
  const named = []
  walk(nodes, (tag, attributes) => {
    if (!drawn.has(tag)) problems.push(`element ${tag} is not allowed`)
    for (const [name, value] of Object.entries(attributes)) {
      if (!allowedReact.has(name)) {
        problems.push(`attribute ${name} on ${tag} is not allowed`)
        continue
      }
      if (name === "id") {
        if (ids.has(value)) problems.push(`id ${value} is used twice`)
        ids.add(value)
      }
      if (name === "href" && (!referring.has(tag) || !String(value).startsWith("#")))
        problems.push(`href ${value} on ${tag} is not a reference inside this icon`)
      else if (name === "href") named.push({ id: String(value).slice(1), as: `href ${value}` })
      if (String(value).includes("\\")) problems.push(`${name} on ${tag} holds an escape`)
      for (const url of urls(value))
        if (url.startsWith("#")) named.push({ id: url.slice(1), as: `url(${url})` })
        else problems.push(`url(${url}) on ${tag} points outside the icon`)
    }
  })
  for (const { id, as } of named) if (!ids.has(id)) problems.push(`${as} names no element in this icon`)
  return problems
}

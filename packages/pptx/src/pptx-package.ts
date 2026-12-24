import * as doom from "@airdesign/doom"
import { zipSync, type Zippable } from "fflate"
import { morphNames } from "./morph-names.js"
import { esc, paintXml } from "./pptx-draw.js"
import { assetKey, blipXml, nodeXml, type Embedded, type Picture, type SlideKit } from "./pptx-slide.js"

export type PptxSlide = {
  readonly id: doom.NodeId
  readonly nodes: readonly doom.Resolved[]
  readonly background: readonly doom.ResolvedPaint[]
}

export type PptxDeck = {
  readonly view: doom.Doom
  readonly slides: readonly PptxSlide[]
  readonly pictures: ReadonlyMap<string, Picture>
}

const ns = {
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  r: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  p: "http://schemas.openxmlformats.org/presentationml/2006/main",
  mc: "http://schemas.openxmlformats.org/markup-compatibility/2006",
  p14: "http://schemas.microsoft.com/office/powerpoint/2010/main",
  p159: "http://schemas.microsoft.com/office/powerpoint/2015/09/main",
}
const roots = `xmlns:a="${ns.a}" xmlns:r="${ns.r}" xmlns:p="${ns.p}"`
const head = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n`
const rel = (name: string) => `${ns.r}/${name}`
const office = "application/vnd.openxmlformats-officedocument"
const presentationml = `${office}.presentationml`
const standardWidth = 12_192_000
const largestSide = 51_206_400
const emuPerPoint = 12_700
const emuPerPixel = 9_525
const notesSize = { cx: 6_858_000, cy: 9_144_000 }
const masterId = 2_147_483_648
const firstSlideId = 256
const sectionsUri = "{521415D9-36F7-43E2-AB2F-B90AF26B5E84}"
const tableStyle = "{5C22544A-7EE6-4342-B048-85BDC9FD1C3A}"
const transitionSpeed = (ms: number) => (ms <= 500 ? "fast" : ms <= 1_000 ? "med" : "slow")

type Rel = { readonly id: string; readonly type: string; readonly target: string; readonly external?: boolean }

function relsXml(rels: readonly Rel[]): string {
  const rows = rels
    .map(
      (each) =>
        `<Relationship Id="${each.id}" Type="${each.type}" Target="${esc(each.target)}"${each.external === true ? ` TargetMode="External"` : ""}/>`,
    )
    .join("")
  return `${head}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rows}</Relationships>`
}

function relSet() {
  const rels: Rel[] = []
  const add = (type: string, target: string, external = false): string => {
    const found = rels.find((each) => each.type === type && each.target === target)
    if (found !== undefined) return found.id
    const id = `rId${rels.length + 1}`
    rels.push({ id, type, target, ...(external ? { external } : {}) })
    return id
  }
  return { rels, add }
}

const emptyTree =
  `<p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>` +
  `<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>`

const colorMap =
  `bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" ` +
  `accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"`

function themeXml(theme: doom.Theme, name: string): string {
  const hex = (color: string) => `<a:srgbClr val="${color.slice(1).toUpperCase()}"/>`
  const { colors, fonts } = theme
  const slots: readonly (readonly [string, string])[] = [
    ["dk1", colors.text],
    ["lt1", colors.background],
    ["dk2", colors.text2],
    ["lt2", colors.background2],
    ["accent1", colors.accent1],
    ["accent2", colors.accent2],
    ["accent3", colors.accent3],
    ["accent4", colors.accent4],
    ["accent5", colors.accent5],
    ["accent6", colors.accent6],
    ["hlink", colors.link],
    ["folHlink", colors.link],
  ]
  const scheme = slots.map(([slot, color]) => `<a:${slot}>${hex(color)}</a:${slot}>`).join("")
  const font = (face: string) => `<a:latin typeface="${esc(face)}"/><a:ea typeface=""/><a:cs typeface=""/>`
  const fill = `<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>`
  const line = `<a:ln w="9525">${fill}</a:ln>`
  const effect = `<a:effectStyle><a:effectLst/></a:effectStyle>`
  return (
    `${head}<a:theme xmlns:a="${ns.a}" name="${esc(name)}"><a:themeElements>` +
    `<a:clrScheme name="${esc(name)}">${scheme}</a:clrScheme>` +
    `<a:fontScheme name="${esc(name)}"><a:majorFont>${font(fonts.heading)}</a:majorFont><a:minorFont>${font(fonts.body)}</a:minorFont></a:fontScheme>` +
    `<a:fmtScheme name="${esc(name)}"><a:fillStyleLst>${fill.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${line.repeat(3)}</a:lnStyleLst>` +
    `<a:effectStyleLst>${effect.repeat(3)}</a:effectStyleLst><a:bgFillStyleLst>${fill.repeat(3)}</a:bgFillStyleLst></a:fmtScheme>` +
    `</a:themeElements><a:objectDefaults/><a:extraClrSchemeLst/></a:theme>`
  )
}

const masterXml =
  `${head}<p:sldMaster ${roots}><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree>${emptyTree}</p:spTree></p:cSld>` +
  `<p:clrMap ${colorMap}/><p:sldLayoutIdLst><p:sldLayoutId id="${masterId + 1}" r:id="rId1"/></p:sldLayoutIdLst>` +
  `<p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>`

const layoutXml =
  `${head}<p:sldLayout ${roots} type="blank" preserve="1"><p:cSld name="Blank"><p:spTree>${emptyTree}</p:spTree></p:cSld>` +
  `<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:sldLayout>`

function placeholder(id: number, name: string, type: string, frame: string, extra = ""): string {
  return (
    `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr><a:spLocks noGrp="1"/></p:cNvSpPr>` +
    `<p:nvPr><p:ph type="${type}"${type === "body" ? ` idx="1"` : ""}/></p:nvPr></p:nvSpPr><p:spPr>${frame}</p:spPr>${extra}</p:sp>`
  )
}

const notesFrames = {
  image: `<a:xfrm><a:off x="381000" y="685800"/><a:ext cx="6096000" cy="3429000"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/>`,
  body: `<a:xfrm><a:off x="685800" y="4400550"/><a:ext cx="5486400" cy="3600450"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom>`,
}

const notesMasterXml =
  `${head}<p:notesMaster ${roots}><p:cSld><p:spTree>${emptyTree}` +
  placeholder(2, "Slide Image", "sldImg", notesFrames.image) +
  placeholder(3, "Notes", "body", notesFrames.body, `<p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody>`) +
  `</p:spTree></p:cSld><p:clrMap ${colorMap}/></p:notesMaster>`

function notesXml(chars: string, lang: string | undefined): string {
  const language = lang === undefined ? "" : ` lang="${esc(lang)}"`
  const paragraphs = chars
    .split("\n")
    .map((line) =>
      line === "" ? "<a:p/>" : `<a:p><a:r><a:rPr${language} dirty="0"/><a:t>${esc(line)}</a:t></a:r></a:p>`,
    )
    .join("")
  return (
    `${head}<p:notes ${roots}><p:cSld><p:spTree>${emptyTree}` +
    placeholder(2, "Slide Image", "sldImg", "") +
    placeholder(3, "Notes", "body", "", `<p:txBody><a:bodyPr/><a:lstStyle/>${paragraphs}</p:txBody>`) +
    `</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr></p:notes>`
  )
}

function transitionXml(transition: doom.Props["transition"] | undefined): string {
  if (transition === undefined || transition.kind === "none") return ""
  const speed = transitionSpeed(transition.ms)
  if (transition.kind === "fade") return `<p:transition spd="${speed}"><p:fade/></p:transition>`
  if (transition.kind === "push") return `<p:transition spd="${speed}"><p:push dir="l"/></p:transition>`
  return (
    `<mc:AlternateContent xmlns:mc="${ns.mc}"><mc:Choice xmlns:p159="${ns.p159}" Requires="p159">` +
    `<p:transition xmlns:p14="${ns.p14}" spd="${speed}" p14:dur="${transition.ms}"><p159:morph option="byObject"/></p:transition></mc:Choice>` +
    `<mc:Fallback><p:transition spd="${speed}"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>`
  )
}

const guid = (at: number) => `{A1D0E5A0-0000-4000-8000-${String(at).padStart(12, "0")}}`

function sectionsXml(view: doom.Doom, slides: readonly PptxSlide[]): string {
  const groups: { name: string; parent: string | undefined; ids: number[] }[] = []
  slides.forEach((slide, at) => {
    const parent = doom.propOf(view.nodes.get(slide.id), "parent")?.id
    const last = groups.at(-1)
    if (last !== undefined && last.parent === parent) last.ids.push(firstSlideId + at)
    else {
      const row = parent === undefined ? undefined : view.nodes.get(parent)
      groups.push({ name: doom.propOf(row, "name") ?? "", parent, ids: [firstSlideId + at] })
    }
  })
  if (groups.length < 2) return ""
  const list = groups
    .map(
      (group, at) =>
        `<p14:section name="${esc(group.name)}" id="${guid(at + 1)}"><p14:sldIdLst>${group.ids.map((id) => `<p14:sldId id="${id}"/>`).join("")}</p14:sldIdLst></p14:section>`,
    )
    .join("")
  return `<p:extLst><p:ext uri="${sectionsUri}"><p14:sectionLst xmlns:p14="${ns.p14}">${list}</p14:sectionLst></p:ext></p:extLst>`
}

export function writePptx(deck: PptxDeck): Uint8Array {
  const { view, slides, pictures } = deck
  const { theme, size, language } = doom.deckOf(view)
  const name = doom.deckName(view)
  const scale = Math.min(standardWidth / size.w, largestSide / size.h)
  const emu = (px: number) => Math.round(px * scale)
  const points = (px: number) => (px * scale) / emuPerPoint
  const files: Record<string, string | Uint8Array> = {}
  const media = new Map<Uint8Array, string>()
  const mediaPath = (bytes: Uint8Array, ext: string) => {
    const known = media.get(bytes)
    if (known !== undefined) return known
    const path = `media/image${media.size + 1}.${ext}`
    media.set(bytes, path)
    files[`ppt/${path}`] = bytes
    return path
  }
  const morphName = morphNames(
    view,
    slides.map((slide) => slide.id),
  )
  const slideIndex = new Map(slides.map((slide, at) => [slide.id as string, at]))
  const withNotes = slides.map((slide) => doom.propOf(view.nodes.get(slide.id), "notes")?.chars.trim() ?? "")
  const anyNotes = withNotes.some((chars) => chars !== "")

  slides.forEach((slide, at) => {
    const { rels, add } = relSet()
    add(rel("slideLayout"), "../slideLayouts/slideLayout1.xml")
    let shapeId = 1
    const picture = (key: string): Embedded | undefined => {
      const found = pictures.get(key)
      if (found === undefined) return undefined
      const embed = add(rel("image"), `../${mediaPath(found.bytes, found.type)}`)
      const svg = found.svg === undefined ? undefined : add(rel("image"), `../${mediaPath(found.svg, "svg")}`)
      return { embed, ...(svg === undefined ? {} : { svg }), picture: found }
    }
    const link = (target: string): string => {
      const address = doom.readLinkAddress(target)
      if (address !== undefined) return `<a:hlinkClick r:id="${add(rel("hyperlink"), address, true)}"/>`
      const index = slideIndex.get(target)
      if (index === undefined) return ""
      return `<a:hlinkClick r:id="${add(rel("slide"), `slide${index + 1}.xml`)}" action="ppaction://hlinksldjump"/>`
    }
    const [base, ...over] = slide.background
    const plate = base?.kind === "solid" && base.opacity === 1 ? base.color : undefined
    const kit: SlideKit = {
      emu,
      points,
      link,
      view,
      lang: language,
      tileScale: scale / emuPerPixel,
      plate,
      picture,
      nextId: () => (shapeId += 1),
      morphName,
      part: "",
    }
    const fullSlide = { x: 0, y: 0, w: size.w, h: size.h, rotation: 0, flipH: false, flipV: false }
    const backFill = paintXml(base, 1, () => {
      if (base?.kind !== "image") return "<a:noFill/>"
      const embedded = picture(assetKey(base.asset))
      return embedded === undefined ? "<a:noFill/>" : blipXml(base, embedded, fullSlide, 1, kit, "a:blipFill")
    })
    const layers = over.map((paint, index) =>
      nodeXml(
        {
          id: `${slide.id}-background-${index}`,
          type: "shape",
          box: fullSlide,
          opacity: 1,
          fills: [paint],
          strokes: [],
          stroke: null,
          radius: [0, 0, 0, 0],
          effects: [],
          geometry: { kind: "rect" },
          text: null,
          clip: false,
          mask: false,
          children: [],
        },
        1,
        kit,
      ),
    )
    const shapes = slide.nodes.map((node) => nodeXml(node, 1, kit)).join("")
    const props = view.nodes.get(slide.id)
    const hidden = doom.propOf(props, "skipped") === true ? ` show="0"` : ""
    files[`ppt/slides/slide${at + 1}.xml`] =
      `${head}<p:sld ${roots}${hidden}><p:cSld><p:bg><p:bgPr>${backFill}<a:effectLst/></p:bgPr></p:bg>` +
      `<p:spTree>${emptyTree}${layers.join("")}${shapes}</p:spTree></p:cSld><p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>` +
      `${transitionXml(doom.propOf(props, "transition"))}</p:sld>`
    if (withNotes[at] !== "") {
      add(rel("notesSlide"), `../notesSlides/notesSlide${at + 1}.xml`)
      files[`ppt/notesSlides/notesSlide${at + 1}.xml`] = notesXml(withNotes[at] ?? "", language)
      files[`ppt/notesSlides/_rels/notesSlide${at + 1}.xml.rels`] = relsXml([
        { id: "rId1", type: rel("notesMaster"), target: "../notesMasters/notesMaster1.xml" },
        { id: "rId2", type: rel("slide"), target: `../slides/slide${at + 1}.xml` },
      ])
    }
    files[`ppt/slides/_rels/slide${at + 1}.xml.rels`] = relsXml(rels)
  })

  const presentation = relSet()
  presentation.add(rel("slideMaster"), "slideMasters/slideMaster1.xml")
  const slideRels = slides.map((_, at) => presentation.add(rel("slide"), `slides/slide${at + 1}.xml`))
  const notesRel = anyNotes ? presentation.add(rel("notesMaster"), "notesMasters/notesMaster1.xml") : undefined
  presentation.add(rel("theme"), "theme/theme1.xml")
  presentation.add(rel("presProps"), "presProps.xml")
  presentation.add(rel("viewProps"), "viewProps.xml")
  presentation.add(rel("tableStyles"), "tableStyles.xml")

  const cx = emu(size.w)
  const cy = emu(size.h)
  files["ppt/presentation.xml"] =
    `${head}<p:presentation ${roots} saveSubsetFonts="1"><p:sldMasterIdLst><p:sldMasterId id="${masterId}" r:id="rId1"/></p:sldMasterIdLst>` +
    (notesRel === undefined ? "" : `<p:notesMasterIdLst><p:notesMasterId r:id="${notesRel}"/></p:notesMasterIdLst>`) +
    `<p:sldIdLst>${slideRels.map((id, at) => `<p:sldId id="${firstSlideId + at}" r:id="${id}"/>`).join("")}</p:sldIdLst>` +
    `<p:sldSz cx="${cx}" cy="${cy}"/><p:notesSz cx="${notesSize.cx}" cy="${notesSize.cy}"/>${sectionsXml(view, slides)}</p:presentation>`
  files["ppt/_rels/presentation.xml.rels"] = relsXml(presentation.rels)
  files["ppt/slideMasters/slideMaster1.xml"] = masterXml
  files["ppt/slideMasters/_rels/slideMaster1.xml.rels"] = relsXml([
    { id: "rId1", type: rel("slideLayout"), target: "../slideLayouts/slideLayout1.xml" },
    { id: "rId2", type: rel("theme"), target: "../theme/theme1.xml" },
  ])
  files["ppt/slideLayouts/slideLayout1.xml"] = layoutXml
  files["ppt/slideLayouts/_rels/slideLayout1.xml.rels"] = relsXml([
    { id: "rId1", type: rel("slideMaster"), target: "../slideMasters/slideMaster1.xml" },
  ])
  files["ppt/theme/theme1.xml"] = themeXml(theme, name || "AirDesign")
  if (anyNotes) {
    files["ppt/notesMasters/notesMaster1.xml"] = notesMasterXml
    files["ppt/notesMasters/_rels/notesMaster1.xml.rels"] = relsXml([
      { id: "rId1", type: rel("theme"), target: "../theme/theme2.xml" },
    ])
    files["ppt/theme/theme2.xml"] = themeXml(theme, "Notes")
  }
  files["ppt/presProps.xml"] = `${head}<p:presentationPr ${roots}/>`
  files["ppt/viewProps.xml"] = `${head}<p:viewPr ${roots}/>`
  files["ppt/tableStyles.xml"] = `${head}<a:tblStyleLst xmlns:a="${ns.a}" def="${tableStyle}"/>`
  files["docProps/core.xml"] =
    `${head}<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" ` +
    `xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">` +
    `<dc:title>${esc(name)}</dc:title></cp:coreProperties>`
  files["docProps/app.xml"] =
    `${head}<Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"><Application>AirDesign</Application><Slides>${slides.length}</Slides></Properties>`
  files["_rels/.rels"] = relsXml([
    { id: "rId1", type: rel("officeDocument"), target: "ppt/presentation.xml" },
    {
      id: "rId2",
      type: "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties",
      target: "docProps/core.xml",
    },
    { id: "rId3", type: rel("extended-properties"), target: "docProps/app.xml" },
  ])

  const overrides: readonly (readonly [string, string])[] = [
    ["/ppt/presentation.xml", `${presentationml}.presentation.main+xml`],
    ...slides.map((_, at) => [`/ppt/slides/slide${at + 1}.xml`, `${presentationml}.slide+xml`] as const),
    ...withNotes.flatMap((chars, at) =>
      chars === "" ? [] : [[`/ppt/notesSlides/notesSlide${at + 1}.xml`, `${presentationml}.notesSlide+xml`] as const],
    ),
    ["/ppt/slideMasters/slideMaster1.xml", `${presentationml}.slideMaster+xml`],
    ["/ppt/slideLayouts/slideLayout1.xml", `${presentationml}.slideLayout+xml`],
    ["/ppt/theme/theme1.xml", `${office}.theme+xml`],
    ...(anyNotes
      ? ([
          ["/ppt/notesMasters/notesMaster1.xml", `${presentationml}.notesMaster+xml`],
          ["/ppt/theme/theme2.xml", `${office}.theme+xml`],
        ] as const)
      : []),
    ["/ppt/presProps.xml", `${presentationml}.presProps+xml`],
    ["/ppt/viewProps.xml", `${presentationml}.viewProps+xml`],
    ["/ppt/tableStyles.xml", `${presentationml}.tableStyles+xml`],
    ["/docProps/core.xml", "application/vnd.openxmlformats-package.core-properties+xml"],
    ["/docProps/app.xml", `${office}.extended-properties+xml`],
  ]
  const defaults: readonly (readonly [string, string])[] = [
    ["rels", "application/vnd.openxmlformats-package.relationships+xml"],
    ["xml", "application/xml"],
    ["png", "image/png"],
    ["jpeg", "image/jpeg"],
    ["gif", "image/gif"],
    ["svg", "image/svg+xml"],
  ]
  const types =
    `${head}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    defaults.map(([ext, type]) => `<Default Extension="${ext}" ContentType="${type}"/>`).join("") +
    overrides.map(([part, type]) => `<Override PartName="${part}" ContentType="${type}"/>`).join("") +
    `</Types>`
  const encoder = new TextEncoder()
  const ordered: Zippable = { "[Content_Types].xml": encoder.encode(types) }
  for (const [path, value] of Object.entries(files))
    ordered[path] = typeof value === "string" ? encoder.encode(value) : [value, { level: 0 }]
  return zipSync(ordered, { level: 6 })
}

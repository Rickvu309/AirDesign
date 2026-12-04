const placed = (piece: string, slide: string, y: string) => `
const v = variables({})
const [made] = copy({ from: "kit/${piece}", parent: "${slide}", box: { x: v["layout.margin.side"], y: ${y} } })
const slots = get({ target: made }).nodes.filter((node) => node.kind === "text")`

const filled = (brands: readonly string[], recolor: boolean) => `
const brands = ${JSON.stringify(brands)}
if (slots.length > brands.length) remove({ targets: slots.slice(brands.length).map((slot) => slot.parent) })
const logos = brands.map((brand, at) =>
  replace({ target: slots[at].id, kind: "picture", fill: { image: "brand:" + brand }${recolor ? ', recolor: "text2"' : ""} }),
)
balance({ targets: logos })`

const titled = (slide: string, text: string) => `
insert({ parent: "${slide}", kind: "text", textStyle: "title", text: ${JSON.stringify(text)}, box: { x: v["layout.margin.side"], y: v["layout.region.title.y"], w: v["layout.region.body.w"], h: 120 } })`

export const wallBrands = [
  "microsoft.com",
  "slack.com",
  "netflix.com",
  "ibm.com",
  "stripe.com",
  "salesforce.com",
  "github.com",
  "airbnb.com",
] as const

export const stripBrands = ["amazon.com", "nike.com", "intel.com", "dropbox.com", "spotify.com", "figma.com"] as const

export const logoScripts = {
  cover: (slide: string) =>
    `${placed("logo-cover", slide, 'v["layout.region.title.y"]')}
const logo = replace({ target: slots[0].id, kind: "picture", fill: { image: "brand:stripe.com" } })
balance({ targets: [logo] })`,
  header: (slide: string) =>
    `${placed("co-brand-header", slide, 'v["layout.region.title.y"]')}
${filled(["airbnb.com", "netflix.com"], false)}`,
  wall: (slide: string) =>
    `${placed("partner-wall", slide, 'v["layout.region.body.y"]')}
${filled(wallBrands, true)}
const { h } = get({ target: made }).box
move({ target: made, box: { y: v["layout.region.body.y"] + Math.round((v["layout.region.body.h"] - h) / 2) } })
${titled(slide, "Our partners")}`,
  strip: (slide: string) =>
    `${placed("logo-strip", slide, 'v["layout.region.source.y"] - v["gap.section"] - v["sizing.logoStrip.h"]')}
${filled(stripBrands, true)}
${titled(slide, "Our customers")}`,
} as const satisfies Record<string, (slide: string) => string>

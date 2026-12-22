import * as doom from "@airdesign/doom"
import { describe, expect, it } from "vitest"

import { block } from "./catalog/index.js"
import { lineProblems } from "./line-problems.js"
import { problemRules } from "./problem-rules.js"
import { styles } from "./variables/index.js"
import type { Sample } from "./testing/fixture.js"
import { hubAndSpokeNetworkPoster } from "./blocks/explain/hub-and-spoke-network/testing/poster-sample.js"
import { highAvailabilityPoster } from "./blocks/explain/high-availability/testing/poster-sample.js"
import { hybridConnectivityPoster } from "./blocks/explain/hybrid-connectivity/testing/poster-sample.js"
import { multiRegionFailoverPoster } from "./blocks/explain/multi-region-failover/testing/poster-sample.js"
import { formats, variablesOf } from "./variables/index.js"
import { notedDraw } from "./testing/noted-draw.js"

const [wide, standard] = formats
const measure = doom.measureWith({})
const names = ["hybrid-connectivity", "hub-and-spoke-network", "high-availability", "multi-region-failover"] as const
const samples: Readonly<Record<(typeof names)[number], Sample>> = {
  "hybrid-connectivity": hybridConnectivityPoster,
  "hub-and-spoke-network": hubAndSpokeNetworkPoster,
  "high-availability": highAvailabilityPoster,
  "multi-region-failover": multiRegionFailoverPoster,
}
const sample = (name: (typeof names)[number]): Sample => samples[name]
const stepped = names.filter((name) => name !== "multi-region-failover" && name !== "hub-and-spoke-network")
const auto = (name: (typeof names)[number]) => ({ ...sample(name), size: "auto" })

function laid(name: string, props: Sample, theme = styles[0]!.theme, size = wide!.size) {
  const deck = { theme, size }
  const grown = doom.doomFromTree({ ...deck, slides: [{ children: [block(name, props, deck)] }] })
  const slide = grown.slides[0]!
  return { grown, slide, layers: doom.resolveSlide(grown.doom, slide, measure) }
}

const formOf = ({ grown, slide }: ReturnType<typeof laid>) =>
  doom.propOf(doom.childrenOf(grown.doom, slide)[0]!, "origin")?.form

const textsNamed = ({ grown }: ReturnType<typeof laid>, pattern: RegExp) =>
  [...grown.doom.nodes.values()].flatMap((node) => {
    const name = doom.propOf(node, "name") ?? ""
    return pattern.test(name) ? [(doom.propOf(node, "text")?.chars ?? "").replaceAll(" ", " ")] : []
  })

const sizesOf = (layer: doom.Resolved): readonly number[] => [
  ...(layer.text?.lines.flatMap((line) => line.runs.map((run) => run.size)) ?? []),
  ...layer.children.flatMap(sizesOf),
]

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = Number.parseInt(hex.slice(at, at + 2), 16) / 255
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!
}
const contrast = (one: string, other: string) => {
  const [high, low] = [luminance(one), luminance(other)].toSorted((a, b) => b - a)
  return (high! + 0.05) / (low! + 0.05)
}

const crowding = (name: string, props: Sample) => {
  const { notes, refused } = notedDraw(name, props)
  expect(refused).toMatch(/px/)
  return notes.map(({ note }) => note).join("\n")
}

describe.each(names)("%s at poster size", (name) => {
  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "draws its sample with no layout or line problem and no text under 24 px in %s",
    (_, theme) => {
      const drawn = laid(name, sample(name), theme)
      expect(formOf(drawn)).toBe("poster")
      expect(doom.slideLayoutProblems(drawn.grown.doom, drawn.slide, drawn.layers, measure, problemRules)).toEqual([])
      expect(lineProblems(drawn.grown.doom, drawn.layers)).toEqual([])
      expect(Math.min(...drawn.layers.flatMap(sizesOf))).toBeGreaterThanOrEqual(24)
    },
  )

  it.each(styles.map(({ id, theme }) => [id, theme] as const))(
    "paints its step badges in the style's own ink so they hold 3:1 against the page in %s",
    (_, theme) => {
      const variables = variablesOf(theme, wide!.size)
      expect(variables["color.zonePoster.badge"]).toBe("text")
      expect(variables["color.zonePoster.badgeText"]).toBe("background")
      expect(contrast(theme.colors.text, theme.colors.background)).toBeGreaterThanOrEqual(3)
    },
  )

  it("needs a wide slide", () => {
    expect(() => laid(name, sample(name), styles[0]!.theme, standard!.size)).toThrow(/needs a wide slide/)
  })

  it("asks for a does line on every poster card", () => {
    const elements = (sample(name).elements as readonly Record<string, string>[]).map((part, at) =>
      at === 0 ? { ...part, does: "" } : part,
    )
    const { notes, refused } = notedDraw(name, { ...sample(name), elements })
    expect(refused).toBeUndefined()
    expect(notes).toEqual([{ field: "elements", code: "block-form", note: expect.stringContaining("no does line") }])
  })
})

describe.each(stepped)("%s poster steps", (name) => {
  it("draws no key, since every mark is labelled where it stands", () => {
    expect(textsNamed(laid(name, sample(name)), /^Key/)).toEqual([])
  })

  it("writes each lit hop's action and transport beside its own line, with no steps list", () => {
    const drawn = laid(name, sample(name))
    expect(textsNamed(drawn, /^Step \d+ description$/)).toEqual([])
    const path = sample(name).path as readonly string[]
    const links = sample(name).links as readonly { from: string; to: string; says?: string; over: string }[]
    path.slice(1).forEach((to, at) => {
      const link = links.find((each) => each.from === path[at] && each.to === to)!
      const words = (part: string) =>
        textsNamed(drawn, new RegExp(`^${link.from} to ${link.to} ${part}$`)).map((said) =>
          said.replaceAll("\u00a0", " ").replaceAll("\n", " "),
        )
      expect(words("action")).toEqual([link.says])
      expect(words("protocol")).toEqual([link.over])
    })
  })

  it("moves to the poster on auto only when the slide limits are passed, and keeps the slide by default", () => {
    expect(formOf(laid(name, auto(name)))).toBe("poster")
    expect(formOf(laid(name, {}))).toBeUndefined()
  })

  it("notes the poster for a slide past the slide limits", () => {
    const { notes, refused } = notedDraw(name, { ...sample(name), size: "slide" })
    expect(notes).toContainEqual(
      expect.objectContaining({ code: "block-count", note: expect.stringContaining("Use size auto or poster") }),
    )
    expect(refused).toBeDefined()
  })
})

describe("hybrid-connectivity poster limits", () => {
  const props = sample("hybrid-connectivity")
  const elements = props.elements as readonly Record<string, string>[]

  it("notes a cut when the poster's parts, links or frames are exceeded", () => {
    const more = [
      ...elements,
      ...elements.slice(0, 3).map((part, at) => ({ ...part, name: `Extra ${String(at + 1)}` })),
    ]
    expect(crowding("hybrid-connectivity", { ...props, elements: more })).toMatch(
      /more than the 10 a poster reads well with.*Split it at the provider location/,
    )
    const zones = [
      ...(props.zones as readonly object[]),
      ...Array.from({ length: 6 }, (_, at) => ({ name: `Frame ${String(at)}`, icon: "", within: "AWS Cloud" })),
    ]
    expect(notedDraw("hybrid-connectivity", { ...props, zones }).notes).toContainEqual(
      expect.objectContaining({ field: "zones", note: expect.stringMatching(/frames are more than the 10/) }),
    )
  })

  it("allows one provider location between the estates and no more", () => {
    const zones = [...(props.zones as readonly object[]), { name: "Colo B", icon: "" }]
    expect(() => laid("hybrid-connectivity", { ...props, zones })).toThrow(/at most one provider location/)
  })

  it("asks for the circuit's bandwidth and the backup condition", () => {
    const links = props.links as readonly Record<string, string>[]
    const noBandwidth = links.map((link) =>
      link.from === "Core router" ? { ...link, over: "Direct Connect circuit" } : link,
    )
    const quiet = notedDraw("hybrid-connectivity", { ...props, links: noBandwidth })
    expect(quiet).toMatchObject({
      notes: [{ field: "links", code: "block-form", note: expect.stringContaining("names no bandwidth") }],
      refused: undefined,
      problems: [],
    })
    const noSays = links.map((link) => (link.from === "VPN device" ? { ...link, says: "" } : link))
    expect(() => laid("hybrid-connectivity", { ...props, links: noSays })).toThrow(/say when traffic uses "VPN device"/)
  })

  it("draws the backup condition on the backup link", () => {
    const drawn = laid("hybrid-connectivity", props)
    expect(textsNamed(drawn, /^VPN device to VPN gateway action$/)).toEqual(["Takes over on failure"])
    expect(textsNamed(drawn, /^VPN device to VPN gateway protocol$/)).toEqual(["IPsec VPN, 1.25 Gbps"])
  })
})

describe("hub-and-spoke-network poster limits", () => {
  const props = sample("hub-and-spoke-network")
  const elements = props.elements as readonly Record<string, string>[]

  it("notes a cut past the poster's parts and spokes", () => {
    const extra = (names: readonly string[]) =>
      names.map((name, at) => ({ ...elements[0]!, name: `${name} app`, zone: `${name} 10.${String(20 + at)}.0.0/16` }))
    const linked = (more: readonly { readonly name: string }[]) =>
      (props.links as readonly object[]).concat(
        more.map(({ name }) => ({ from: name, to: "Azure Firewall", over: "VNet peering" })),
      )
    const spokes = extra(["Alpha", "Beta"])
    expect(
      crowding("hub-and-spoke-network", { ...props, elements: [...elements, ...spokes], links: linked(spokes) }),
    ).toMatch(/spokes are more than the 6/)
    const crowd = elements.slice(0, 3).map((part, at) => ({ ...part, name: `Extra ${String(at + 1)}` }))
    expect(
      crowding("hub-and-spoke-network", { ...props, elements: [...elements, ...crowd], links: linked(crowd) }),
    ).toMatch(/parts are more than the 10.*Split the spokes over two diagrams/)
  })

  it("labels every peering leg on its own line and keys nothing", () => {
    const drawn = laid("hub-and-spoke-network", props)
    expect(textsNamed(drawn, /^Key/)).toEqual([])
    const peered = (props.links as readonly { over: string }[]).filter(({ over }) => over === "VNet peering")
    expect(textsNamed(drawn, / protocol$/).filter((said) => said === "VNet peering")).toHaveLength(peered.length)
    expect(textsNamed(drawn, /^Web app to Azure Firewall action$/)).toEqual(["Sends shop requests"])
  })

  it("asks for a verb phrase on each step", () => {
    const links = (props.links as readonly Record<string, string>[]).map((link) =>
      link.from === "Web app" ? { ...link, says: "" } : link,
    )
    expect(() => laid("hub-and-spoke-network", { ...props, links })).toThrow(/use says to name what Web app/)
  })
})

describe("high-availability poster limits", () => {
  const props = sample("high-availability")
  const elements = props.elements as readonly Record<string, string>[]

  it("notes a cut past the poster's zones", () => {
    const fourth = elements
      .filter(({ zone }) => zone === "eu-west-1c")
      .map((part) => ({
        ...part,
        name: part.name!.replace("1c", "1d"),
        zone: "eu-west-1d",
      }))
    expect(
      crowding("high-availability", {
        ...props,
        zones: [...(props.zones as readonly string[]), "eu-west-1d"],
        elements: [...elements, ...fourth],
        links: [
          ...(props.links as readonly object[]),
          { from: "Checkout balancer", to: "Web 1d", says: "If alive", over: "HTTP" },
        ],
      }),
    ).toMatch(/4 zones are more than the 3.*repeat the load balancer in both/)
  })

  it("asks for a verb phrase on each hop of the surviving route", () => {
    const links = (props.links as readonly Record<string, string>[]).map((link) =>
      link.says === "Routes to the healthy zone" ? { ...link, says: "" } : link,
    )
    expect(() => laid("high-availability", { ...props, links })).toThrow(/use says to name what Checkout balancer/)
  })

  it("draws the health condition on a link off the route", () => {
    const drawn = laid("high-availability", props)
    expect(textsNamed(drawn, /^Checkout balancer to Web 1c action$/)).toEqual(["If alive"])
    expect(textsNamed(drawn, /^Checkout balancer to Web 1c protocol$/)).toEqual(["HTTP"])
  })
})

describe("multi-region-failover poster limits", () => {
  const props = sample("multi-region-failover")
  const elements = props.elements as readonly Record<string, string>[]

  it("notes a cut past the poster's layers", () => {
    const extra = ["East US 2", "West US 2"].map((zone, at) => ({
      ...elements[1]!,
      name: `Extra ${String(at)}`,
      layer: "Extra tier",
      zone,
    }))
    const { notes, refused } = notedDraw("multi-region-failover", { ...props, elements: [...elements, ...extra] })
    expect(notes).toContainEqual(
      expect.objectContaining({ note: expect.stringMatching(/5 layers are more than the 4/) }),
    )
    expect(refused).toBeUndefined()
  })

  it("asks for a verb phrase on each hop of the failover route", () => {
    const links = (props.links as readonly Record<string, string>[]).map((link) =>
      link.says === "Routes traffic west" ? { ...link, says: "" } : link,
    )
    expect(() => laid("multi-region-failover", { ...props, links })).toThrow(/use says to name what Front Door/)
  })

  it("states the recovery objectives under the finding and labels both regions in place, with no key", () => {
    const drawn = laid("multi-region-failover", props)
    expect(textsNamed(drawn, /^Objectives$/)).toEqual([
      "Recovery time objective (RTO) 5 min, recovery point objective (RPO) 5 s",
    ])
    expect(textsNamed(drawn, /^Key/)).toEqual([])
    const [lost, standby] = textsNamed(drawn, / heading$/)
    expect(lost).toBe("East US 2 primary offline after 3 failed probes")
    expect(standby).toMatch(/^West US 2 passive standby/u)
  })
})

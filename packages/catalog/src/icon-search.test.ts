import { describe, expect, it } from "vitest"
import { closestIcons, findIcons, iconsIn, isIconName } from "./icon-search.js"
import { iconNames } from "./icon-names.js"
import { corpusAliases, corpusIcons, corpusInvalid } from "./testing/icon-corpus.js"

const names = (query: string, pack?: Parameters<typeof findIcons>[1]) => findIcons(query, pack).map(({ name }) => name)

describe("icon names", () => {
  it("knows every corpus icon and every Lucide icon by its full name", () => {
    for (const name of corpusIcons) expect(isIconName(name), name).toBe(true)
    for (const name of iconNames) expect(isIconName(`lucide/${name}`), name).toBe(true)
  })

  it("knows no name a pack does not hold", () => {
    for (const name of Object.keys(corpusInvalid)) expect(isIconName(name), name).toBe(false)
    expect(isIconName("star")).toBe(false)
  })
})

describe("finding icons", () => {
  it.each(Object.entries(corpusAliases))("finds %s in the top three as %s", (query, expected) => {
    expect(names(query).slice(0, 3)).toContain(expected)
  })

  it("ranks the exact short name first", () => {
    expect(names("s3")[0]).toBe("aws/s3")
    expect(names("aws/api-gateway")[0]).toBe("aws/api-gateway")
    expect(names("api gateway")[0]).toBe("aws/api-gateway")
  })

  it("reads a pack named in the query as a filter", () => {
    expect(names("gcp load balancer")[0]).toBe("gcp/load-balancing")
    expect(names("azure queue")).toContain("azure/service-bus")
    expect(names("azure queue").every((name) => name.startsWith("azure/"))).toBe(true)
  })

  it("keeps to the pack it is given", () => {
    expect(names("database", "tech").every((name) => name.startsWith("tech/"))).toBe(true)
    expect(names("arrow right", "lucide")[0]).toBe("lucide/arrow-right")
  })

  it("forgives a typo", () => {
    expect(names("postgress").slice(0, 3)).toContain("tech/postgresql")
    expect(names("kubernets").slice(0, 3)).toContain("k8s/kubernetes")
  })

  it("finds nothing for an empty query", () => {
    expect(findIcons("  ")).toEqual([])
  })
})

describe("closest icons", () => {
  it.each(Object.entries(corpusInvalid))("suggests up to three real icons for %s", (name, expected) => {
    const found = closestIcons(name)
    expect(found.length).toBeGreaterThan(0)
    expect(found.length).toBeLessThanOrEqual(3)
    for (const each of found) expect(isIconName(each), each).toBe(true)
    if (expected !== null) expect(found).toContain(expected)
  })

  it("looks in the named pack first", () => {
    expect(closestIcons("aws/nope").every((name) => name.startsWith("aws/"))).toBe(true)
  })

  it("looks in every pack for a bare Lucide guess", () => {
    expect(closestIcons("lucide/s3")).toContain("aws/s3")
    expect(closestIcons("lucide/postgres")).toContain("tech/postgresql")
  })
})

const { performance } = globalThis as typeof globalThis & { readonly performance: { now: () => number } }

describe("search speed", () => {
  it("answers each corpus alias over every icon in under 50 ms at the 95th percentile", () => {
    isIconName("aws/s3")
    const times: number[] = []
    for (let round = 0; round < 20; round += 1)
      for (const query of Object.keys(corpusAliases)) {
        const start = performance.now()
        findIcons(query)
        times.push(performance.now() - start)
      }
    times.sort((left, right) => left - right)
    expect(times[Math.floor(times.length * 0.95)]!).toBeLessThan(50)
  })
})

describe("icons in a pack", () => {
  it("lists a pack's icons in its own order and nothing from another pack", () => {
    const aws = iconsIn("aws").map(({ name }) => name)
    expect(aws[0]).toBe("aws/ec2")
    expect(aws.every((name) => name.startsWith("aws/"))).toBe(true)
    expect(iconsIn("tech", 5)).toHaveLength(5)
    expect(iconsIn("lucide", 3).map(({ name }) => name)).toEqual(
      iconsIn("lucide")
        .slice(0, 3)
        .map(({ name }) => name),
    )
  })
})

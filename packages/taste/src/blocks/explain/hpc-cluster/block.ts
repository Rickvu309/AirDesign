import { BlockPropertyError, choice, counts, items, text, names } from "../../../tree/index.js"
import { type Child, columnFrame } from "../../../tree/index.js"
import type { Kit } from "../../../parts/index.js"
import { titleMeaning } from "../../../families/charts/index.js"
import { defineBlock } from "../../../families/kit/index.js"
import { bodyFrame, posterPage, stacked, trimmed, within } from "../../../families/services/index.js"
import {
  allocation,
  bus,
  clusterParts,
  computeZone,
  partitionsZone,
  storageZone,
  type Partition,
  type Role,
  schedules,
  tiers,
} from "./hpc-parts.js"
import { solidZone, zoneLayout } from "../../../families/zones/index.js"

const slide = counts({ access: 2, partitions: 3, storage: 1 })
const poster = counts({ access: 4, partitions: 6, storage: 3 })
const sizes = ["auto", "slide", "poster"] as const

function refuse(field: string, note: string): never {
  throw new BlockPropertyError(field, `hpc-cluster: ${note}`)
}

const split = (field: string, note: string): never =>
  refuse(field, `${note}. To fit it, split it into two diagrams, one per partition family`)

const role = (name: string, type: string, technology: string, does: string, icon: string): Role => ({
  name,
  type,
  technology,
  does,
  icon,
})

const partition = (name: string, nodes: string, technology: string, does: string, icon: string): Partition => ({
  name,
  nodes,
  technology,
  does,
  icon,
})

const access: readonly Role[] = [
  role("Login node", "Access", "", "Users submit jobs", "aws/ec2"),
  role("Slurm controller", "Scheduler", "Slurm", "Queues jobs", "aws/server-contents"),
]

const partitions: readonly Partition[] = [
  partition("cpu", "64", "hpc7a", "192 cores each", "aws/ec2"),
  partition("gpu", "16", "", "8 graphics cards", "aws/ec2"),
]

const storage: readonly Role[] = [role("Lustre scratch", "File system", "", "Parallel, shared", "aws/fsx")]

type Input = {
  readonly size: (typeof sizes)[number]
  readonly access: readonly Role[]
  readonly partitions: readonly Partition[]
  readonly storage: readonly Role[]
}

const fits = ({ access, partitions, storage }: Input, limits: typeof slide | typeof poster) =>
  access.length <= limits.access && partitions.length <= limits.partitions && storage.length <= limits.storage

function formOf(input: Input) {
  if (input.size === "poster") return "poster"
  return input.size === "auto" && !fits(input, slide) ? "poster" : undefined
}

const sampleRoute = ["Login node", "Slurm controller"]

export const hpcCluster = defineBlock({
  name: "hpc-cluster",
  evidence: ["Components and the calls between them"],
  family: "architecture-diagrams",
  checkLines: true,
  purpose: "Show a parallel compute cluster: scheduler, partitions, fabric and storage.",
  guidance: [
    "Use `kubernetes-cluster` for orchestrated Pods and a control plane, and `rack` for equipment in slots.",
    `List the login node and the scheduler in \`access\`, each with its type, such as Login node and Scheduler. Give each scheduler partition its name, its node count in \`nodes\` (a number, or a range such as 0–64), its technology and what its nodes hold in \`does\`. Name the interconnect in \`fabric\` with its speed, and the shared parallel file system in \`storage\`; every partition reads and writes it. Spell out a short form once, such as Elastic Fabric Adapter (EFA). A slide takes ${String(slide.access)} access parts, ${String(slide.partitions)} partitions and ${String(slide.storage)} file system. Size auto moves a larger cluster to the poster: up to ${String(poster.access)} access parts, ${String(poster.partitions)} partitions and ${String(poster.storage)} storage parts. Name the parts of the route to light in \`path\`, in calling order; without it the block lights the longest route from an entry part, and \`path: []\` lights none.`,
  ].join("\n\n"),
  layout: "graph",
  formOf,
  minimum: { w: "{sizing.hpcCluster.minimum.w}", h: "{sizing.hpcCluster.minimum.h}" },
  props: {
    path: names(sampleRoute, { min: 0, max: 8 }),
    size: choice(sizes, "auto"),
    title: text("Only the 16 gpu nodes carry graphics cards", titleMeaning),
    access: items(["name", "type", "technology", "does"], access, { min: 2, max: poster.access, deferMax: true }, [
      "icon",
    ]),
    partitions: items(
      ["name", "nodes", "technology", "does"],
      partitions,
      {
        min: 1,
        max: poster.partitions,
        deferMax: true,
      },
      ["icon"],
    ),
    fabric: text("Elastic Fabric Adapter (EFA), 3,200 Gb/s"),
    storage: items(["name", "type", "technology", "does"], storage, { min: 1, max: poster.storage, deferMax: true }, [
      "icon",
    ]),
  },
  variants: [],
  fitNotes: ['With 2 access parts and 3 partitions, set `title` to "" and let the slide title state the finding.'],
  advice: "Use shorter names, fewer partitions, or split the cluster by partition family.",
  build: (input, kit) => {
    const { title, access, partitions, fabric, storage } = input
    const onPoster = formOf(input) === "poster"
    if (!onPoster && !fits(input, slide)) refuse("size", "use auto or poster for a larger cluster")
    if (onPoster && !fits(input, poster))
      split(
        "size",
        `the poster fits up to ${String(poster.access)} access parts, ${String(poster.partitions)} partitions and ${String(poster.storage)} storage parts`,
      )
    const drawn = clusterParts({ access, partitions, fabric, storage }, onPoster ? split : refuse, onPoster)
    const roleWidth = kit.number("{sizing.hpcCluster.role}")
    const lay = (page: Kit, form: "slide" | "poster") =>
      zoneLayout(
        {
          anatomy: true,
          ...(form === "poster" ? {} : { route: { given: input.path, sample: sampleRoute } }),
          parts: drawn.parts,
          zones: drawn.zones,
          links: drawn.links,
          limits:
            form === "poster" ? { most: 2, across: poster.partitions } : { most: slide.partitions + 1, across: 1 },
          growth: form === "poster" ? 1 : kit.number("{sizing.hpcCluster.growth}"),
          neighboursOnly: true,
          ...(form === "poster" ? { form } : { routing: "lanes" as const }),
          refuse: form === "poster" ? split : refuse,
        },
        page,
      ).child
    const body = (page: Kit, grid: Child) =>
      stacked(page, [
        columnFrame("Allocated grid", { sizing: { w: "hug", h: "hug" }, gap: page.number("{space.100}") }, [
          onPoster ? tiers(page, access, roleWidth) : solidZone(tiers(page, access, roleWidth)),
          allocation(
            page,
            (access.find(schedules) ?? access[1]!).name.trim(),
            page.number("{sizing.hpcCluster.allocationInset}"),
          ),
          onPoster
            ? bus(
                page,
                grid,
                fabric,
                [
                  { zone: partitionsZone, departure: "last-third", landing: "first-third" },
                  { zone: storageZone, departure: "middle", landing: "last-third" },
                ],
                "{space.200}",
              )
            : bus(page, grid, fabric, [
                { zone: computeZone, departure: "middle", landing: "first-third" },
                { zone: storageZone, departure: "first-third", landing: "last-third" },
              ]),
        ]),
      ])
    if (onPoster)
      return posterPage(kit, "Cluster poster", [{ text: title, size: "heading" }], (page) =>
        body(
          page,
          trimmed(
            lay(
              within(page, {
                w: 2 * page.number("{part.boundary.zone.inset}"),
                h: kit.number("{sizing.hpcCluster.posterRows}"),
              }),
              "poster",
            ),
          ),
        ),
      )
    return bodyFrame("Compute cluster", [
      ...(title.trim() === "" ? [] : [kit.part("header", { name: "Title", text: title, size: "small" })]),
      body(kit, lay(kit, "slide")),
    ])
  },
})

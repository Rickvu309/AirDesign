import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const role = (name: string, type: string, technology: string, does: string) => ({ name, type, technology, does })
const partition = (name: string, nodes: string, technology: string, does: string) => ({
  name,
  nodes,
  technology,
  does,
})

const cluster = {
  title: "Only the 16 gpu nodes carry graphics cards",
  access: [
    role("Login node", "Access", "", "Users submit jobs"),
    role("Slurm controller", "Scheduler", "Slurm", "Queues jobs"),
  ],
  partitions: [
    partition("cpu", "64", "hpc7a", "192 cores each"),
    partition("gpu", "16", "", "8 graphics cards each"),
    partition("highmem", "8", "x2iedn", "Largest memory"),
  ],
  fabric: "Elastic Fabric Adapter (EFA), 3,200 Gb/s",
  storage: [role("Lustre scratch", "Parallel file system", "", "Shared /scratch")],
}

const clusterScript = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "hpc-cluster", parent: "${slide}", ...${JSON.stringify(props)} })`

const hpcCluster: Scenario = {
  id: "hpc-cluster-research",
  prompt:
    "Draw our research compute cluster on AWS ParallelCluster: users submit jobs on a login node to the Slurm controller, which allocates nodes in three partitions: cpu with 64 hpc7a nodes, gpu with 16 p5 nodes and highmem with 8 x2iedn nodes. Elastic Fabric Adapter at 3,200 Gb/s joins them, and every partition shares /scratch on FSx for Lustre.",
  theme: "consulting",
  script: (slide) => clusterScript(slide, cluster),
  landed: (end) =>
    ["gpu partition · 16 nodes", "Interconnect", "Lustre scratch"].every((words) =>
      looksOf(end).some(({ text }) => text.includes(words)),
    ),
  wrong: (slide) => clusterScript(slide, { ...cluster, fabric: "" }),
  reason: "tool",
}

export const hpcClusterRow = diagramRow(hpcCluster)

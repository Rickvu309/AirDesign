import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const workload = (name: string, kind: string, pool: string, replicas: string) => ({
  name,
  kind,
  namespace: "payments",
  pool,
  replicas,
  label: `app=${name}`,
})

const cluster = {
  title: "Only the ledger's Pods run on the memory nodes",
  cluster: "Amazon Elastic Kubernetes Service (EKS) cluster shop-prod",
  services: [{ name: "payments", namespace: "payments", selector: "app=payments" }],
  workloads: [
    workload("payments", "Deployment", "General nodes", "3"),
    workload("ledger", "StatefulSet", "Memory nodes", "3"),
  ],
  links: [{ from: "payments Pods", to: "ledger Pods", over: "SQL" }],
}

const clusterScript = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "kubernetes-cluster", parent: "${slide}", ...${JSON.stringify(props)} })`

const kubernetesCluster: Scenario = {
  id: "kubernetes-cluster-payments",
  prompt:
    "Draw our Amazon EKS cluster shop-prod: its control plane, the general and memory-optimised node groups, and the payments namespace. The payments Deployment runs 3 replicas on the general nodes and the ledger StatefulSet runs 3 replicas on the memory nodes. The payments Service selects app=payments, and the payments Pods call the ledger over SQL.",
  theme: "consulting",
  script: (slide) => clusterScript(slide, cluster),
  landed: (end) =>
    ["3 desired replicas", "app=payments", "API server"].every((words) =>
      looksOf(end).some(({ text }) => text.includes(words)),
    ),
  wrong: (slide) =>
    clusterScript(slide, { ...cluster, workloads: cluster.workloads.map((each) => ({ ...each, replicas: "" })) }),
  reason: "tool",
}

export const kubernetesClusterRow = diagramRow(kubernetesCluster)

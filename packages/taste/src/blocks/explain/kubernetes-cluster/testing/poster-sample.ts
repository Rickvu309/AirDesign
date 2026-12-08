import type { Sample } from "../../../../testing/fixture.js"

const workload = (name: string, kind: string, namespace: string, pool: string, replicas: string, label: string) => ({
  name,
  kind,
  namespace,
  pool,
  replicas,
  label,
})

export const kubernetesClusterPoster: Sample = {
  size: "poster",
  title: "The payments Pods reach their ledger only on the memory-optimised nodes",
  services: [
    { name: "checkout", namespace: "shop", selector: "app=checkout" },
    { name: "payments", namespace: "payments", selector: "app=payments" },
  ],
  workloads: [
    workload("checkout", "Deployment", "shop", "General-purpose node group", "3", "app=checkout"),
    workload("cart", "StatefulSet", "shop", "Memory-optimised node group", "3", "app=cart"),
    workload("payments", "Deployment", "payments", "General-purpose node group", "2", "app=payments"),
    workload("ledger", "StatefulSet", "payments", "Memory-optimised node group", "3", "app=ledger"),
  ],
  links: [
    { from: "payments Pods", to: "ledger Pods", over: "SQL" },
    { from: "checkout Pods", to: "cart Pods", over: "Redis" },
  ],
}

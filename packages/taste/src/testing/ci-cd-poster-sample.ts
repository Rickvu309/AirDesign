import type { Sample } from "./fixture-variants.js"

const part = (
  name: string,
  layer: string,
  lane: string,
  type: string,
  technology: string,
  does: string,
  icon: string,
) => ({
  name,
  layer,
  lane,
  type,
  technology,
  does,
  icon,
})

export const ciCdPoster: Sample = {
  size: "poster",
  title: "cart:2.4 reaches every user only after its 5% canary keeps errors under 0.1%",
  elements: [
    part("cart", "Source", "Staging", "Source", "GitLab", "Commit 3f9c2a1", "tech/gitlab"),
    part("Image build", "Build", "Staging", "Build", "Jenkins", "Tags cart:2.4", "tech/jenkins"),
    part("Unit tests", "Test gates", "Staging", "Test gate", "Jenkins", "All 1,240 pass", "tech/jenkins"),
    part("Image scan", "Test gates", "Staging", "Test gate", "Docker", "Finds 0 flaws", "tech/docker"),
    part("Staging", "Deploy", "Staging", "", "Kubernetes", "Runs cart:2.4", "k8s/kubernetes"),
    part("Argo canary", "Deploy", "Canary", "Test gate", "Argo Rollouts", "Errors under 0.1%", "k8s/argo"),
    part("Production", "Deploy", "Production", "", "Kubernetes", "Runs cart:2.4", "k8s/kubernetes"),
  ],
  links: [
    { from: "cart", to: "Image build", says: "Starts on push", over: "webhook" },
    { from: "Image build", to: "Unit tests", says: "Tests cart:2.4", over: "Jenkins" },
    { from: "Image build", to: "Image scan", says: "Scans cart:2.4", over: "Docker" },
    { from: "Unit tests", to: "Staging", says: "Deploys cart:2.4", over: "Argo CD" },
    { from: "Staging", to: "Argo canary", says: "Sends 5% to cart:2.4", over: "Argo Rollouts" },
    { from: "Image scan", to: "Staging", says: "Clears cart:2.4", over: "Docker" },
    { from: "Argo canary", to: "Production", says: "Promotes cart:2.4", over: "Argo CD" },
  ],
}

import type { Sample } from "./fixture.js"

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
  path: ["Staging", "Argo canary", "Production"],
  elements: [
    part("cart", "Source", "Staging", "Source", "GitLab", "Commit 3f9c2a1", "lucide/git-commit-horizontal"),
    part("Image build", "Build", "Staging", "Build", "Jenkins", "Tags cart:2.4", "lucide/container"),
    part("Unit tests", "Test gates", "Staging", "Test gate", "Jenkins", "All 1,240 pass", "lucide/list-checks"),
    part("Image scan", "Test gates", "Staging", "Test gate", "Docker", "Finds 0 flaws", "lucide/scan-line"),
    part("Staging", "Deploy", "Staging", "", "Kubernetes", "Runs cart:2.4", "lucide/server"),
    part("Argo canary", "Deploy", "Production", "", "Argo Rollouts", "Errors under 0.1%", "lucide/split"),
    part("Production", "Release", "Production", "", "Kubernetes", "Runs cart:2.4", "lucide/server"),
  ],
  links: [
    { from: "cart", to: "Image build", says: "Starts on push", over: "webhook" },
    { from: "Image build", to: "Unit tests", says: "Tests cart:2.4", over: "Jenkins" },
    { from: "Image build", to: "Image scan", says: "Scans image", over: "Docker" },
    { from: "Unit tests", to: "Staging", says: "Deploys image", over: "Argo CD" },
    { from: "Image scan", to: "Staging", says: "Clears image", over: "Docker" },
    { from: "Staging", to: "Argo canary", says: "5% to cart:2.4", over: "Rollouts" },
    { from: "Argo canary", to: "Production", says: "Promotes cart:2.4", over: "Argo CD" },
  ],
}

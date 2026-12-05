import { blockInsert, lineLabels, sampleOf, texts } from "./ai-example-checks.js"
import type { Scenario } from "./suite-architecture.js"

const oneWay = () => sampleOf("mlops-lifecycle", "links").filter(({ from }) => from !== "Drift monitor")

export const mlopsLifecycleScenario: Scenario = {
  id: "architecture-mlops-lifecycle",
  prompt:
    "Draw the churn model's lifecycle in our churn-prod Azure Machine Learning workspace. In development, the frozen dataset churn data v12 feeds a training job that builds model v8 and uploads it to the model registry. In production, the registry deploys model v8 to the churn endpoint, which logs live inputs to a drift monitor that compares them with v12. When drift passes 0.2, the monitor sends an alert over Event Grid that starts the training job again. Label every link with what moves and how.",
  theme: "technical",
  script: (slide) => blockInsert("mlops-lifecycle", slide),
  wrong: (slide) => blockInsert("mlops-lifecycle", slide, { links: oneWay() }),
  landed: (end) =>
    ["Churn data v12", "Training job", "Model registry", "Churn endpoint", "Drift monitor"].every((name) =>
      texts(end).some((text) => text.startsWith(name)),
    ) &&
    ["Development", "Production"].every((lane) => texts(end).includes(lane)) &&
    lineLabels(end).length === 5 &&
    lineLabels(end).some((label) => label.replaceAll("\n", " ") === "Drift > 0.2 alert [Event Grid]"),
  reason: "tool",
}

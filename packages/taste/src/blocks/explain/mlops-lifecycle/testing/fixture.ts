import type { Fixture } from "../../../../testing/fixture.js"

export const mlopsLifecycle = {
  handEdit: {
    links: [
      { from: "Churn data v12", to: "Training job", says: "Snapshot v12", over: "mount" },
      { from: "Training job", to: "Model registry", says: "Model v8 weights", over: "upload" },
      { from: "Model registry", to: "Churn endpoint", says: "Approved v8", over: "deployment" },
      { from: "Churn endpoint", to: "Drift monitor", says: "Request inputs", over: "logs" },
      { from: "Drift monitor", to: "Training job", says: "Drift > 0.3 alert", over: "Event Grid" },
    ],
  },
} satisfies Fixture

import { blockInsert, lineLabels, sampleOf, texts } from "./ai-example-checks.js"
import type { Scenario } from "./suite-architecture.js"

const noCorpus = () => sampleOf("rag-pipeline", "elements").filter((part) => part.type !== "Corpus")

export const ragPipelineScenario: Scenario = {
  id: "architecture-rag-pipeline",
  prompt:
    "Draw the AWS retrieval-augmented HR assistant. In an indexing lane, HR policy documents in Amazon S3 feed a Bedrock indexing job that chunks and embeds them into one Aurora policy index. In a query lane, the HR chat app sends a question to a Lambda query service that reads the nearest chunks from the same index and sends them with the question to a Claude answer model, which returns a cited answer. Label every link with what moves and how.",
  theme: "technical",
  script: (slide) => blockInsert("rag-pipeline", slide),
  wrong: (slide) =>
    blockInsert("rag-pipeline", slide, {
      elements: noCorpus(),
      links: sampleOf("rag-pipeline", "links").filter(({ from }) => from !== "HR policies"),
    }),
  landed: (end) =>
    ["HR policies", "Indexing job", "Policy index", "Query service", "Answer model"].every((name) =>
      texts(end).some((text) => text.startsWith(name)),
    ) &&
    ["Index", "Query"].every((lane) => texts(end).includes(lane)) &&
    lineLabels(end).length === 6 &&
    lineLabels(end).some((label) => label.replaceAll("\n", " ") === "Query and chunks [prompt]"),
  reason: "tool",
}

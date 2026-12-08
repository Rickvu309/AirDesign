import type { Sample } from "../../../../testing/fixture.js"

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

export const ragPipelinePoster: Sample = {
  size: "poster",
  title: "Every checked answer is built from chunks of indexed policies",
  elements: [
    part("Policies", "Sources", "Index", "Corpus", "Amazon S3", "Policy files", "aws/s3"),
    part("Chat app", "Sources", "Query", "App", "Amplify", "Asks questions", "aws/amplify"),
    part("Extractor", "Extraction", "Index", "Job", "Textract", "Reads scans", "aws/lambda"),
    part("Input check", "Extraction", "Query", "Guardrail", "Bedrock", "Screens input", "aws/bedrock"),
    part("Indexer", "Indexing", "Index", "Job", "Bedrock", "Chunks, embeds", "aws/bedrock"),
    part("Retriever", "Indexing", "Query", "Service", "Lambda", "Builds prompt", "aws/lambda"),
    part("Policy index", "Grounding", "Index", "Store", "Aurora", "Policy vectors", "aws/aurora"),
    part("Generator", "Grounding", "Query", "Model", "Claude", "Cites sources", "aws/bedrock"),
    part("Final check", "Answer", "Query", "Guardrail", "Bedrock", "Screens output", "aws/bedrock"),
  ],
  links: [
    { from: "Policies", to: "Extractor", says: "Sends files", over: "S3" },
    { from: "Extractor", to: "Indexer", says: "Passes page text", over: "S3" },
    { from: "Indexer", to: "Policy index", says: "Stores vectors", over: "Aurora" },
    { from: "Chat app", to: "Input check", says: "Sends a question", over: "web" },
    { from: "Input check", to: "Retriever", says: "Forwards question", over: "Lambda" },
    { from: "Retriever", to: "Policy index", says: "Sends a query vector", over: "Aurora" },
    { from: "Policy index", to: "Retriever", says: "Returns top chunks", over: "Aurora" },
    { from: "Retriever", to: "Generator", says: "Sends the prompt", over: "prompt" },
    { from: "Generator", to: "Final check", says: "Passes the answer", over: "Bedrock" },
    { from: "Final check", to: "Chat app", says: "Returns the answer", over: "web" },
  ],
}

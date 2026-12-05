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

export const ragPipelinePoster: Sample = {
  size: "poster",
  title: "Every HR answer is grounded in indexed HR policies after a question check",
  elements: [
    part("HR policies", "Sources", "Index", "Corpus", "Amazon S3", "Policy files", "aws/s3"),
    part("HR chat app", "Sources", "Query", "App", "Amplify", "Asks questions", "aws/amplify"),
    part("Extractor", "Extraction", "Index", "Job", "Textract", "Reads scans", "aws/lambda"),
    part("Input check", "Extraction", "Query", "Guardrail", "Bedrock", "Screens input", "aws/bedrock"),
    part("Indexer", "Indexing", "Index", "Job", "Bedrock", "Chunks, embeds", "aws/bedrock"),
    part("Retriever", "Indexing", "Query", "Service", "Lambda", "Builds prompt", "aws/lambda"),
    part("HR index", "Search and rank", "Index", "Store", "Aurora", "Policy vectors", "aws/aurora"),
    part("Reranker", "Search and rank", "Query", "Model", "Bedrock", "Orders chunks", "aws/bedrock"),
    part("Answer model", "Answer", "Query", "Model", "Claude", "Cites sources", "aws/bedrock"),
  ],
  links: [
    { from: "HR policies", to: "Extractor", says: "Sends files", over: "S3" },
    { from: "Extractor", to: "Indexer", says: "Passes page text", over: "S3" },
    { from: "Indexer", to: "HR index", says: "Stores vectors", over: "Aurora" },
    { from: "HR chat app", to: "Input check", says: "Sends a question", over: "web" },
    { from: "Input check", to: "Retriever", says: "Forwards question", over: "Lambda" },
    { from: "Retriever", to: "HR index", says: "Sends a query vector", over: "Aurora" },
    { from: "Retriever", to: "Reranker", says: "Asks for ranking", over: "Bedrock" },
    { from: "Reranker", to: "Answer model", says: "Passes top chunks", over: "prompt" },
    { from: "Answer model", to: "HR chat app", says: "Returns the answer", over: "web" },
  ],
}

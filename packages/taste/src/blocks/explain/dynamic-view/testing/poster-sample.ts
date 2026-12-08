import type { Sample } from "../../../../testing/fixture.js"

const part = (name: string, layer: string, type: string, does: string, icon: string) => ({
  name,
  layer,
  type,
  technology: "",
  does,
  icon,
})

export const dynamicViewPoster: Sample = {
  size: "poster",
  title: "Cognito signs users in, then CloudFront serves the app from S3 and the API",
  scenario: "Open the web app",
  view: "Serverless web application",
  scope: "container",
  parts: [
    part("Client", "Browser", "Person", "Opens the app", "lucide/user"),
    part("Amazon Cognito", "Edge", "Container", "Signs users in", "aws/cognito"),
    part("Amazon CloudFront", "Edge", "Container", "Serves the app", "aws/cloudfront"),
    part("Amazon S3", "Origins", "Container", "Stores static files", "aws/s3"),
    part("Amazon API Gateway", "Origins", "Container", "Routes API calls", "aws/api-gateway"),
    part("AWS Lambda", "Compute", "Container", "Runs app logic", "aws/lambda"),
    part("Amazon DynamoDB", "Data", "Container", "Stores app data", "aws/dynamodb"),
  ],
  zones: [],
  links: [
    { from: "Client", to: "Amazon Cognito", over: "HTTPS" },
    { from: "Client", to: "Amazon CloudFront", over: "HTTPS" },
    { from: "Amazon CloudFront", to: "Amazon S3", over: "HTTPS" },
    { from: "Amazon CloudFront", to: "Amazon API Gateway", over: "HTTPS" },
    { from: "Amazon API Gateway", to: "AWS Lambda", over: "Invoke" },
    { from: "AWS Lambda", to: "Amazon DynamoDB", over: "SDK" },
  ],
  steps: [
    { from: "Client", to: "Amazon Cognito", does: "Sign in" },
    { from: "Client", to: "Amazon CloudFront", does: "Request the app" },
    { from: "Amazon CloudFront", to: "Amazon S3", does: "Fetch static files" },
    { from: "Amazon CloudFront", to: "Amazon API Gateway", does: "Forward API calls" },
    { from: "Amazon API Gateway", to: "AWS Lambda", does: "Invoke the handler" },
    { from: "AWS Lambda", to: "Amazon DynamoDB", does: "Read and write data" },
  ],
}

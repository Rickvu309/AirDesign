import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const host = (name: string, icon: string, count: string, within: string) => ({ name, icon, count, within })

const instance = (name: string, at: string, technology: string, does = "") => ({
  name,
  host: at,
  type: "Container",
  technology,
  each: "1",
  ...(does === "" ? {} : { does }),
})

const deployment = {
  title: "Two web servers call three API tasks, which share one Aurora database",
  system: "Internet banking system",
  environment: "Production",
  hosts: [
    { name: "AWS region eu-west-1", icon: "aws/region", count: "" },
    host("Virtual private cloud (VPC)", "aws/vpc-group", "", "AWS region eu-west-1"),
    host("Linux servers", "aws/ec2", "2", "Virtual private cloud (VPC)"),
    host("AWS Fargate", "aws/fargate", "3", "Virtual private cloud (VPC)"),
    host("Amazon Aurora", "aws/aurora", "2", "Virtual private cloud (VPC)"),
  ],
  instances: [
    instance("Web application (Java)", "Linux servers", "Java", "Serves pages"),
    instance("API application (Java)", "AWS Fargate", "Java", "Runs the API"),
    instance("PostgreSQL database", "Amazon Aurora", "PostgreSQL", "Stores accounts"),
  ],
  links: [
    { from: "Web application (Java)", to: "API application (Java)", over: "HTTPS" },
    { from: "API application (Java)", to: "PostgreSQL database", over: "SQL" },
  ],
}

const deploymentScript = (slide: string, props: Readonly<Record<string, unknown>>) =>
  `insert({ kind: "block", block: "deployment-view", parent: "${slide}", ...${JSON.stringify(props)} })`

const deploymentView: Scenario = {
  id: "deployment-view-banking-production",
  prompt:
    "Draw the Production deployment of our internet banking system in AWS eu-west-1: inside the VPC, 2 web servers run the Java web application, 3 API tasks run the Java API application, and 2 Aurora hosts run the PostgreSQL database. The web application calls the API over HTTPS, and the API reads the database over SQL.",
  theme: "consulting",
  script: (slide) => deploymentScript(slide, deployment),
  landed: (end) =>
    ["Linux servers ×2", "AWS Fargate ×3", "Production"].every((words) =>
      looksOf(end).some(({ text }) => text.includes(words)),
    ),
  wrong: (slide) =>
    deploymentScript(slide, { ...deployment, hosts: deployment.hosts.map((each) => ({ ...each, count: "" })) }),
  reason: "tool",
}

export const deploymentViewRow = diagramRow(deploymentView)

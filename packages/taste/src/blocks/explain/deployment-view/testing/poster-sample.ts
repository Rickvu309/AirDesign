import type { Sample } from "../../../../testing/fixture.js"

const host = (name: string, icon: string, count: string, within: string) => ({ name, icon, count, within })

const instance = (name: string, at: string, technology: string, icon: string) => ({
  name,
  host: at,
  type: "Container",
  technology,
  each: "1",
  icon,
})

export const deploymentViewPoster: Sample = {
  size: "poster",
  title: "Two Linux servers and three AWS Fargate tasks, each with a proxy, share one Amazon Aurora Primary",
  hosts: [
    { name: "AWS region eu-west-1", icon: "aws/region", count: "" },
    host("Virtual private cloud (VPC)", "aws/vpc-group", "", "AWS region eu-west-1"),
    host("Linux servers", "aws/ec2", "2", "Virtual private cloud (VPC)"),
    host("AWS Fargate", "aws/fargate", "3", "Virtual private cloud (VPC)"),
    host("Amazon Aurora cluster", "aws/aurora", "", "Virtual private cloud (VPC)"),
    host("Primary", "aws/rds", "1", "Amazon Aurora cluster"),
    host("Replica", "aws/rds", "1", "Amazon Aurora cluster"),
  ],
  instances: [
    instance("NGINX proxy", "Linux servers", "NGINX", "tech/nginx"),
    instance("Web application (Java)", "Linux servers", "Java", "tech/java"),
    instance("Envoy proxy", "AWS Fargate", "Envoy", "tech/envoy"),
    instance("API application (Java)", "AWS Fargate", "Java", "tech/java"),
    instance("PostgreSQL primary", "Primary", "PostgreSQL", "tech/postgresql"),
    instance("PostgreSQL replica", "Replica", "PostgreSQL", "tech/postgresql"),
  ],
  links: [
    { from: "Web application (Java)", to: "API application (Java)", says: "Calls the API", over: "HTTPS" },
    { from: "API application (Java)", to: "PostgreSQL primary", says: "Reads and writes data", over: "SQL" },
    { from: "PostgreSQL primary", to: "PostgreSQL replica", says: "Copies each write", over: "Aurora storage" },
  ],
}

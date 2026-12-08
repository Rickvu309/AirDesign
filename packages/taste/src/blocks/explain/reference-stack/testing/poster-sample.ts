import type { Sample } from "../../../../testing/fixture.js"

const chip = (name: string, icon: string) => ({ name, icon })

export const referenceStackPoster: Sample = {
  size: "poster",
  title: "Security, governance and operations span all eight levels of the insurance platform",
  bands: [
    {
      name: "Channels",
      chips: [chip("Web portal", "tech/react"), chip("Mobile app", "aws/amplify"), chip("Email", "aws/ses")],
    },
    {
      name: "Processes",
      chips: [chip("Quotes", "azure/logic-apps"), chip("Claims", "aws/sqs"), chip("Billing", "k8s/job")],
    },
    {
      name: "Services",
      chips: [
        chip("Customers", "aws/dynamodb"),
        chip("Pricing", "k8s/deployment"),
        chip("Documents", "aws/documentdb"),
      ],
    },
    {
      name: "Integration",
      chips: [
        chip("Event bus", "aws/eventbridge"),
        chip("Workflows", "aws/step-functions"),
        chip("Adapters", "azure/api-management"),
      ],
    },
    {
      name: "Information",
      chips: [chip("Policies", "aws/aurora"), chip("Ledger", "tech/postgresql"), chip("Warehouse", "aws/redshift")],
    },
    {
      name: "Applications",
      chips: [chip("Containers", "aws/ecs"), chip("Functions", "aws/lambda"), chip("Scheduler", "k8s/cronjob")],
    },
    {
      name: "Data platform",
      chips: [chip("Databases", "aws/rds"), chip("Search", "aws/opensearch"), chip("Archive", "aws/s3-glacier")],
    },
    {
      name: "Infrastructure",
      chips: [chip("Servers", "aws/ec2"), chip("Networks", "aws/vpc"), chip("Backups", "aws/backup")],
    },
  ],
  rails: [
    { name: "Security", icon: "aws/security-hub" },
    { name: "Governance", icon: "aws/organizations" },
    { name: "Operations", icon: "aws/cloudwatch" },
  ],
}

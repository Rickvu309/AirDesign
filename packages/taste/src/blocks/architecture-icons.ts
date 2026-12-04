const jobs: readonly (readonly [string, readonly string[]])[] = [
  [
    "Compute",
    [
      "aws/ec2",
      "aws/lambda",
      "aws/ecs",
      "aws/eks",
      "gcp/compute-engine",
      "gcp/cloud-run",
      "gcp/gke",
      "azure/virtual-machines",
      "azure/functions",
      "azure/aks",
    ],
  ],
  ["Storage", ["aws/s3", "gcp/cloud-storage", "azure/blob-storage"]],
  [
    "Databases",
    [
      "aws/rds",
      "aws/aurora",
      "aws/dynamodb",
      "aws/elasticache",
      "gcp/cloud-sql",
      "gcp/spanner",
      "azure/sql-database",
      "azure/cosmos-db",
      "tech/postgresql",
      "tech/mysql",
      "tech/redis",
      "tech/mongodb",
    ],
  ],
  [
    "Network",
    [
      "aws/vpc",
      "aws/elb",
      "aws/cloudfront",
      "aws/route-53",
      "aws/api-gateway",
      "gcp/load-balancing",
      "gcp/cloud-cdn",
      "azure/front-door",
      "azure/application-gateway",
      "tech/nginx",
    ],
  ],
  [
    "Messaging",
    [
      "aws/sqs",
      "aws/sns",
      "aws/eventbridge",
      "gcp/pubsub",
      "azure/service-bus",
      "azure/event-hubs",
      "tech/kafka",
      "tech/rabbitmq",
    ],
  ],
  [
    "Security and operations",
    ["aws/iam", "aws/cognito", "aws/cloudwatch", "azure/key-vault", "tech/prometheus", "tech/grafana"],
  ],
  ["Kubernetes", ["k8s/pod", "k8s/deployment", "k8s/service", "k8s/ingress", "k8s/namespace"]],
]

export const architectureIcons = [
  "Icons for the parts. Find others with `icons({ query, pack? })` and put its exact `name` in `icon`.",
  ...jobs.map(([job, names]) => `- ${job}: ${names.map((name) => `\`${name}\``).join(", ")}.`),
  'Pack icons paint in their vendor colours. `stroke` paints one in a single colour, and `stroke: "none"` returns its own colours. Black marks such as `tech/kafka`, `tech/github` and `tech/websocket` need a light `stroke` on a dark style.',
].join("\n")

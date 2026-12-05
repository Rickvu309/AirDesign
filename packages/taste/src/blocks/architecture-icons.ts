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

export const architectureZones = [
  "For a cloud or cluster, list `zones`, each with a `name`, a zone `icon` and the zone it sits `within`, left empty on the outermost. A layer named after a zone sits inside it, such as AWS Cloud, then VPC, then Public subnet. With zones, up to 4 layers run left to right and links show `says` followed by `over` in brackets. You can also give only `over`, such as HTTPS, gRPC or SQL.",
  "- Zone icons: `aws/cloud`, `aws/vpc-group`, `aws/public-subnet`, `aws/private-subnet`; `k8s/control-plane` for a cluster, `k8s/namespace`.",
  "- Give each part one `icon`: its service's own, in its vendor colours.",
  '- On `technical`, show one path in `accent1`, or `accent5` for a failure, and give every other icon `stroke: "text2"`.',
  '- To compose your own, place zones with `copy({ from: "kit/cloud-zone" })` and cards with `copy({ from: "kit/service-card" })`. Keep each connector\'s ends inside the zones it crosses, never run one behind a card it does not join, and centre the drawing in the body.',
].join("\n")

import { cellArchitecturePoster } from "./cell-architecture-poster-sample.js"
import { ciCdPoster } from "./ci-cd-poster-sample.js"
import { dataPipelinePoster } from "./data-pipeline-poster-sample.js"
import { deploymentViewPoster } from "./deployment-view-poster-sample.js"
import { dynamicViewPoster } from "./dynamic-view-poster-sample.js"
import { hpcClusterPoster } from "./hpc-cluster-poster-sample.js"
import { eventDrivenPoster } from "./event-driven-poster-sample.js"
import { highAvailabilityPoster } from "./high-availability-poster-sample.js"
import { hubAndSpokeNetworkPoster } from "./hub-and-spoke-network-poster-sample.js"
import { hybridConnectivityPoster } from "./hybrid-connectivity-poster-sample.js"
import { iotEdgePoster } from "./iot-edge-poster-sample.js"
import { kubernetesClusterPoster } from "./kubernetes-cluster-poster-sample.js"
import { migrationCurrentTargetPoster } from "./migration-current-target-poster-sample.js"
import { migrationFlowPoster } from "./migration-flow-poster-sample.js"
import { multiAgentSystemPoster } from "./multi-agent-system-poster-sample.js"
import { multiRegionFailoverPoster } from "./multi-region-failover-poster-sample.js"
import { observabilityPoster } from "./observability-poster-sample.js"
import { ragPipelinePoster } from "./rag-pipeline-poster-sample.js"
import { referenceStackPoster } from "./reference-stack-poster-sample.js"

export type Sample = Readonly<Record<string, unknown>>

export const fixtureVariants: Readonly<Record<string, Readonly<Record<string, Sample>>>> = {
  architecture: {
    zoned: {
      elements: [
        {
          name: "Front end",
          layer: "Public subnet",
          type: "Web app",
          technology: "React",
          does: "Shows orders by ID",
          icon: "globe",
        },
        {
          name: "Orders API",
          layer: "Private subnet",
          type: "API",
          technology: "Go",
          does: "Returns order IDs",
          icon: "aws/ecs",
        },
      ],
      zones: [
        { name: "Order network", icon: "aws/vpc-group" },
        { name: "Public subnet", icon: "aws/public-subnet", within: "Order network" },
        { name: "Private subnet", icon: "aws/private-subnet", within: "Order network" },
      ],
      links: [{ from: "Front end", to: "Orders API", says: "Gets ID", over: "TLS" }],
      path: ["Front end", "Orders API"],
    },
  },
  "ci-cd-pipeline": { poster: ciCdPoster },
  "data-pipeline": { poster: dataPipelinePoster },
  "cell-architecture": { poster: cellArchitecturePoster },
  "deployment-view": { poster: deploymentViewPoster },
  "dynamic-view": { poster: dynamicViewPoster },
  "high-availability": { poster: highAvailabilityPoster },
  "hpc-cluster": { poster: hpcClusterPoster },
  "hub-and-spoke-network": { poster: hubAndSpokeNetworkPoster },
  "hybrid-connectivity": { poster: hybridConnectivityPoster },
  "iot-edge": { poster: iotEdgePoster },
  "kubernetes-cluster": { poster: kubernetesClusterPoster },
  "migration-current-target": { poster: migrationCurrentTargetPoster },
  "migration-flow": { poster: migrationFlowPoster },
  "multi-region-failover": { poster: multiRegionFailoverPoster },
  "multi-agent-system": { poster: multiAgentSystemPoster },
  "reference-stack": { poster: referenceStackPoster },
  "event-driven": { poster: eventDrivenPoster },
  "observability-pipeline": { poster: observabilityPoster },
  radar: {
    legend: {
      title: "North and South scored within four points on every measure",
      profiles: [
        ["North", [80, 85, 78, 94, 88, 82]],
        ["South", [76, 81, 74, 90, 84, 78]],
      ],
    },
  },
  "rag-pipeline": { poster: ragPipelinePoster },
}

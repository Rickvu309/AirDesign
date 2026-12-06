import { deploymentViewRow } from "./deployment-view-scenarios.js"
import { kubernetesClusterRow } from "./kubernetes-cluster-scenarios.js"
import { zoneClusterRows } from "./zone-cluster-scenarios.js"

export const deploymentBlockRows = [kubernetesClusterRow, deploymentViewRow, ...zoneClusterRows]

import { inNeed } from "../define-block.js"
import { agentArchitecture } from "../explain/agent-architecture/block.js"
import { architecture } from "../explain/architecture/block.js"
import { authFlow } from "../explain/auth-flow/block.js"
import { bpmnProcess } from "../explain/bpmn-process/block.js"
import { businessModelCanvas } from "../explain/business-model-canvas/block.js"
import { cachePattern } from "../explain/cache-pattern/block.js"
import { capabilityMap } from "../explain/capability-map/block.js"
import { causalLoop } from "../explain/causal-loop/block.js"
import { causeAndEffect } from "../explain/cause-and-effect/block.js"
import { cellArchitecture } from "../explain/cell-architecture/block.js"
import { ciCdPipeline } from "../explain/ci-cd-pipeline/block.js"
import { classDiagram } from "../explain/class-diagram/block.js"
import { componentView } from "../explain/component-view/block.js"
import { concentricCircles } from "../explain/concentric-circles/block.js"
import { conceptMap } from "../explain/concept-map/block.js"
import { containerView } from "../explain/container-view/block.js"
import { contextMap } from "../explain/context-map/block.js"
import { controlDataPlane } from "../explain/control-data-plane/block.js"
import { cycle } from "../explain/cycle/block.js"
import { dataFlow } from "../explain/data-flow/block.js"
import { dataMesh } from "../explain/data-mesh/block.js"
import { dataPartitioning } from "../explain/data-partitioning/block.js"
import { dataPipeline } from "../explain/data-pipeline/block.js"
import { decisionTree } from "../explain/decision-tree/block.js"
import { dependencyMap } from "../explain/dependency-map/block.js"
import { deploymentView } from "../explain/deployment-view/block.js"
import { driverEquation } from "../explain/driver-equation/block.js"
import { dynamicView } from "../explain/dynamic-view/block.js"
import { edgeNetwork } from "../explain/edge-network/block.js"
import { entityRelationship } from "../explain/entity-relationship/block.js"
import { eventDriven } from "../explain/event-driven/block.js"
import { fishbone } from "../explain/fishbone/block.js"
import { fiveForces } from "../explain/five-forces/block.js"
import { flowchart } from "../explain/flowchart/block.js"
import { formulaBreakdown } from "../explain/formula-breakdown/block.js"
import { framework } from "../explain/framework/block.js"
import { funnel } from "../explain/funnel/block.js"
import { gitGraph } from "../explain/git-graph/block.js"
import { goalTree } from "../explain/goal-tree/block.js"
import { highAvailability } from "../explain/high-availability/block.js"
import { historyTimeline } from "../explain/history-timeline/block.js"
import { howItWorks } from "../explain/how-it-works/block.js"
import { hpcCluster } from "../explain/hpc-cluster/block.js"
import { hubAndSpoke } from "../explain/hub-and-spoke/block.js"
import { hubAndSpokeNetwork } from "../explain/hub-and-spoke-network/block.js"
import { hybridConnectivity } from "../explain/hybrid-connectivity/block.js"
import { iotEdge } from "../explain/iot-edge/block.js"
import { issueTree } from "../explain/issue-tree/block.js"
import { journeyMap } from "../explain/journey-map/block.js"
import { keyboardShortcuts } from "../explain/keyboard-shortcuts/block.js"
import { kubernetesCluster } from "../explain/kubernetes-cluster/block.js"
import { landingZone } from "../explain/landing-zone/block.js"
import { layers } from "../explain/layers/block.js"
import { logicModel } from "../explain/logic-model/block.js"
import { maturityLadder } from "../explain/maturity-ladder/block.js"
import { microservicesMap } from "../explain/microservices-map/block.js"
import { migrationFlow } from "../explain/migration-flow/block.js"
import { mlopsLifecycle } from "../explain/mlops-lifecycle/block.js"
import { multiAgentSystem } from "../explain/multi-agent-system/block.js"
import { multiRegionFailover } from "../explain/multi-region-failover/block.js"
import { observabilityPipeline } from "../explain/observability-pipeline/block.js"
import { orgChart } from "../explain/org-chart/block.js"
import { participantFlow } from "../explain/participant-flow/block.js"
import { pipeline } from "../explain/pipeline/block.js"
import { processFlow } from "../explain/process-flow/block.js"
import { pyramid } from "../explain/pyramid/block.js"
import { queueWorkers } from "../explain/queue-workers/block.js"
import { rack } from "../explain/rack/block.js"
import { ragPipeline } from "../explain/rag-pipeline/block.js"
import { referenceStack } from "../explain/reference-stack/block.js"
import { requestPath } from "../explain/request-path/block.js"
import { sequenceDiagram } from "../explain/sequence-diagram/block.js"
import { serviceMesh } from "../explain/service-mesh/block.js"
import { sharedResponsibility } from "../explain/shared-responsibility/block.js"
import { stageGate } from "../explain/stage-gate/block.js"
import { stakeholderMap } from "../explain/stakeholder-map/block.js"
import { stateMachine } from "../explain/state-machine/block.js"
import { streamingPipeline } from "../explain/streaming-pipeline/block.js"
import { subnetPlan } from "../explain/subnet-plan/block.js"
import { swimlaneFlow } from "../explain/swimlane-flow/block.js"
import { swot } from "../explain/swot/block.js"
import { systemContext } from "../explain/system-context/block.js"
import { systemLandscape } from "../explain/system-landscape/block.js"
import { threatModel } from "../explain/threat-model/block.js"
import { trustZones } from "../explain/trust-zones/block.js"
import { useCase } from "../explain/use-case/block.js"
import { valueChain } from "../explain/value-chain/block.js"
import { venn } from "../explain/venn/block.js"
import { workedExample } from "../explain/worked-example/block.js"

export const explain = inNeed("explain", [
  agentArchitecture,
  architecture,
  authFlow,
  bpmnProcess,
  businessModelCanvas,
  cachePattern,
  capabilityMap,
  causalLoop,
  causeAndEffect,
  cellArchitecture,
  ciCdPipeline,
  classDiagram,
  componentView,
  concentricCircles,
  conceptMap,
  containerView,
  contextMap,
  controlDataPlane,
  cycle,
  dataFlow,
  dataMesh,
  dataPartitioning,
  dataPipeline,
  decisionTree,
  dependencyMap,
  deploymentView,
  driverEquation,
  dynamicView,
  edgeNetwork,
  entityRelationship,
  eventDriven,
  fishbone,
  fiveForces,
  flowchart,
  formulaBreakdown,
  framework,
  funnel,
  gitGraph,
  goalTree,
  highAvailability,
  historyTimeline,
  howItWorks,
  hpcCluster,
  hubAndSpoke,
  hubAndSpokeNetwork,
  hybridConnectivity,
  iotEdge,
  issueTree,
  journeyMap,
  keyboardShortcuts,
  kubernetesCluster,
  landingZone,
  layers,
  logicModel,
  maturityLadder,
  microservicesMap,
  migrationFlow,
  mlopsLifecycle,
  multiAgentSystem,
  multiRegionFailover,
  observabilityPipeline,
  orgChart,
  participantFlow,
  pipeline,
  processFlow,
  pyramid,
  queueWorkers,
  rack,
  ragPipeline,
  referenceStack,
  requestPath,
  sequenceDiagram,
  serviceMesh,
  sharedResponsibility,
  stageGate,
  stakeholderMap,
  stateMachine,
  streamingPipeline,
  subnetPlan,
  swimlaneFlow,
  swot,
  systemContext,
  systemLandscape,
  threatModel,
  trustZones,
  useCase,
  valueChain,
  venn,
  workedExample,
])

import { inNeed } from "../../families/kit/index.js"
import { agentArchitecture } from "../../blocks/explain/agent-architecture/block.js"
import { architecture } from "../../blocks/explain/architecture/block.js"
import { authFlow } from "../../blocks/explain/auth-flow/block.js"
import { bpmnProcess } from "../../blocks/explain/bpmn-process/block.js"
import { businessModelCanvas } from "../../blocks/explain/business-model-canvas/block.js"
import { cachePattern } from "../../blocks/explain/cache-pattern/block.js"
import { capabilityMap } from "../../blocks/explain/capability-map/block.js"
import { causalLoop } from "../../blocks/explain/causal-loop/block.js"
import { causeAndEffect } from "../../blocks/explain/cause-and-effect/block.js"
import { cellArchitecture } from "../../blocks/explain/cell-architecture/block.js"
import { ciCdPipeline } from "../../blocks/explain/ci-cd-pipeline/block.js"
import { classDiagram } from "../../blocks/explain/class-diagram/block.js"
import { componentView } from "../../blocks/explain/component-view/block.js"
import { concentricCircles } from "../../blocks/explain/concentric-circles/block.js"
import { conceptMap } from "../../blocks/explain/concept-map/block.js"
import { containerView } from "../../blocks/explain/container-view/block.js"
import { contextMap } from "../../blocks/explain/context-map/block.js"
import { controlDataPlane } from "../../blocks/explain/control-data-plane/block.js"
import { cycle } from "../../blocks/explain/cycle/block.js"
import { dataFlow } from "../../blocks/explain/data-flow/block.js"
import { dataMesh } from "../../blocks/explain/data-mesh/block.js"
import { dataPartitioning } from "../../blocks/explain/data-partitioning/block.js"
import { dataPipeline } from "../../blocks/explain/data-pipeline/block.js"
import { decisionTree } from "../../blocks/explain/decision-tree/block.js"
import { dependencyMap } from "../../blocks/explain/dependency-map/block.js"
import { deploymentView } from "../../blocks/explain/deployment-view/block.js"
import { driverEquation } from "../../blocks/explain/driver-equation/block.js"
import { dynamicView } from "../../blocks/explain/dynamic-view/block.js"
import { edgeNetwork } from "../../blocks/explain/edge-network/block.js"
import { empathyMap } from "../../blocks/explain/empathy-map/block.js"
import { entityRelationship } from "../../blocks/explain/entity-relationship/block.js"
import { eventDriven } from "../../blocks/explain/event-driven/block.js"
import { figure } from "../../blocks/explain/figure/block.js"
import { fishbone } from "../../blocks/explain/fishbone/block.js"
import { fiveForces } from "../../blocks/explain/five-forces/block.js"
import { flowchart } from "../../blocks/explain/flowchart/block.js"
import { formulaBreakdown } from "../../blocks/explain/formula-breakdown/block.js"
import { framework } from "../../blocks/explain/framework/block.js"
import { funnel } from "../../blocks/explain/funnel/block.js"
import { gitGraph } from "../../blocks/explain/git-graph/block.js"
import { goalTree } from "../../blocks/explain/goal-tree/block.js"
import { highAvailability } from "../../blocks/explain/high-availability/block.js"
import { historyTimeline } from "../../blocks/explain/history-timeline/block.js"
import { howItWorks } from "../../blocks/explain/how-it-works/block.js"
import { hpcCluster } from "../../blocks/explain/hpc-cluster/block.js"
import { hubAndSpoke } from "../../blocks/explain/hub-and-spoke/block.js"
import { hubAndSpokeNetwork } from "../../blocks/explain/hub-and-spoke-network/block.js"
import { hybridConnectivity } from "../../blocks/explain/hybrid-connectivity/block.js"
import { iotEdge } from "../../blocks/explain/iot-edge/block.js"
import { issueTree } from "../../blocks/explain/issue-tree/block.js"
import { journeyMap } from "../../blocks/explain/journey-map/block.js"
import { keyboardShortcuts } from "../../blocks/explain/keyboard-shortcuts/block.js"
import { kubernetesCluster } from "../../blocks/explain/kubernetes-cluster/block.js"
import { landingZone } from "../../blocks/explain/landing-zone/block.js"
import { layers } from "../../blocks/explain/layers/block.js"
import { logicModel } from "../../blocks/explain/logic-model/block.js"
import { maturityLadder } from "../../blocks/explain/maturity-ladder/block.js"
import { microservicesMap } from "../../blocks/explain/microservices-map/block.js"
import { migrationFlow } from "../../blocks/explain/migration-flow/block.js"
import { mlopsLifecycle } from "../../blocks/explain/mlops-lifecycle/block.js"
import { multiAgentSystem } from "../../blocks/explain/multi-agent-system/block.js"
import { multiRegionFailover } from "../../blocks/explain/multi-region-failover/block.js"
import { observabilityPipeline } from "../../blocks/explain/observability-pipeline/block.js"
import { orgChart } from "../../blocks/explain/org-chart/block.js"
import { participantFlow } from "../../blocks/explain/participant-flow/block.js"
import { pipeline } from "../../blocks/explain/pipeline/block.js"
import { processFlow } from "../../blocks/explain/process-flow/block.js"
import { pyramid } from "../../blocks/explain/pyramid/block.js"
import { queueWorkers } from "../../blocks/explain/queue-workers/block.js"
import { rack } from "../../blocks/explain/rack/block.js"
import { ragPipeline } from "../../blocks/explain/rag-pipeline/block.js"
import { referenceStack } from "../../blocks/explain/reference-stack/block.js"
import { requestPath } from "../../blocks/explain/request-path/block.js"
import { sequenceDiagram } from "../../blocks/explain/sequence-diagram/block.js"
import { serviceBlueprint } from "../../blocks/explain/service-blueprint/block.js"
import { serviceMesh } from "../../blocks/explain/service-mesh/block.js"
import { sharedResponsibility } from "../../blocks/explain/shared-responsibility/block.js"
import { stageGate } from "../../blocks/explain/stage-gate/block.js"
import { stakeholderMap } from "../../blocks/explain/stakeholder-map/block.js"
import { stateMachine } from "../../blocks/explain/state-machine/block.js"
import { streamingPipeline } from "../../blocks/explain/streaming-pipeline/block.js"
import { subnetPlan } from "../../blocks/explain/subnet-plan/block.js"
import { swimlaneFlow } from "../../blocks/explain/swimlane-flow/block.js"
import { swot } from "../../blocks/explain/swot/block.js"
import { systemContext } from "../../blocks/explain/system-context/block.js"
import { systemLandscape } from "../../blocks/explain/system-landscape/block.js"
import { threatModel } from "../../blocks/explain/threat-model/block.js"
import { trustZones } from "../../blocks/explain/trust-zones/block.js"
import { useCase } from "../../blocks/explain/use-case/block.js"
import { valueChain } from "../../blocks/explain/value-chain/block.js"
import { venn } from "../../blocks/explain/venn/block.js"
import { workedExample } from "../../blocks/explain/worked-example/block.js"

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
  empathyMap,
  entityRelationship,
  eventDriven,
  figure,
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
  serviceBlueprint,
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

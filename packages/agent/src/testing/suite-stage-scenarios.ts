import { agentArchitectureScenario } from "./agent-architecture-example.js"
import { ciCdScenario } from "./ci-cd-example.js"
import { eventDrivenScenario } from "./event-driven-example.js"
import { iotEdgeScenario } from "./iot-edge-example.js"
import { migrationFlowScenario } from "./migration-flow-example.js"
import { mlopsLifecycleScenario } from "./mlops-lifecycle-example.js"
import { multiAgentSystemScenario } from "./multi-agent-system-example.js"
import { observabilityScenario } from "./observability-example.js"
import { queueWorkersScenario } from "./queue-workers-example.js"
import { ragPipelineScenario } from "./rag-pipeline-example.js"
import { streamingPipelineScenario } from "./streaming-pipeline-example.js"
import type { Scenario } from "./suite-architecture.js"

export const stageScenarios: readonly Scenario[] = [
  agentArchitectureScenario,
  multiAgentSystemScenario,
  ragPipelineScenario,
  streamingPipelineScenario,
  queueWorkersScenario,
  mlopsLifecycleScenario,
  iotEdgeScenario,
  ciCdScenario,
  migrationFlowScenario,
  eventDrivenScenario,
  observabilityScenario,
]

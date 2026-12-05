import { blockInsert, lineLabels, sampleOf, texts } from "./ai-example-checks.js"
import type { Scenario } from "./suite-architecture.js"

const noGateway = () => ({
  elements: sampleOf("iot-edge", "elements").filter(({ type }) => type !== "Gateway"),
  links: [
    { from: "Vibration sensors", to: "AWS IoT Core", says: "Vibration readings", over: "MQTT" },
    { from: "Temperature sensors", to: "AWS IoT Core", says: "Temperature readings", over: "MQTT" },
  ],
})

export const iotEdgeScenario: Scenario = {
  id: "architecture-iot-edge",
  prompt:
    "Draw how plant sensor readings reach AWS. Vibration sensors on 12 pumps and temperature sensors on 8 motors both send readings over Modbus to the Line 3 gateway, which runs Greengrass and buffers 24 hours of readings at the plant edge. The gateway uploads reading batches over MQTT to AWS IoT Core in the AWS Cloud, which routes them to Timestream. Label every link with what moves and how.",
  theme: "technical",
  script: (slide) => blockInsert("iot-edge", slide),
  wrong: (slide) => blockInsert("iot-edge", slide, noGateway()),
  landed: (end) =>
    ["Vibration sensors", "Temperature sensors", "Line 3 gateway", "AWS IoT Core"].every((name) =>
      texts(end).some((text) => text.startsWith(name)),
    ) &&
    ["Devices", "Plant edge", "AWS Cloud"].every((stage) => texts(end).includes(stage)) &&
    lineLabels(end).length === 3 &&
    lineLabels(end).some((label) => label.replaceAll("\n", " ") === "Reading batches [MQTT]"),
  reason: "tool",
}

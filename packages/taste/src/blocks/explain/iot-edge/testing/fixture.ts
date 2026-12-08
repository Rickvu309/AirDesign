import type { Fixture } from "../../../../testing/fixture.js"
import { iotEdgePoster } from "./poster-sample.js"

export const iotEdge = {
  fixtureVariants: { poster: iotEdgePoster },
  handEdit: {
    links: [
      { from: "Vibration sensors", to: "Line 3 gateway", says: "Pump vibration", over: "Modbus" },
      { from: "Temperature sensors", to: "Line 3 gateway", says: "Motor heat", over: "Modbus" },
      { from: "Line 3 gateway", to: "AWS IoT Core", says: "Stored batches", over: "MQTT" },
    ],
  },
} satisfies Fixture

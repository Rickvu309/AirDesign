import type { Sample } from "../../../../testing/fixture.js"

const part = (name: string, layer: string, type: string, technology: string, does: string, icon = "") => ({
  name,
  layer,
  type,
  technology,
  does,
  icon,
})

export const iotEdgePoster: Sample = {
  size: "poster",
  title: "Line 3 gateway holds 24 hours of readings before AWS IoT Core routes them to three destinations",
  elements: [
    part("Vibration sensors", "Devices", "Device group", "", "On 12 pumps", "lucide/activity"),
    part("Temperature sensors", "Devices", "Device group", "", "On 8 motors", "lucide/thermometer"),
    part("Pressure sensors", "Devices", "Device group", "", "On 6 valves", "lucide/gauge"),
    part("Line 3 gateway", "Plant edge", "Gateway", "Greengrass", "24-hour reading buffer", "lucide/router"),
    part("AWS IoT Core", "Cloud ingestion", "Ingestion", "", "Routes readings", "aws/iot-core"),
    part("Amazon Timestream", "Cloud destinations", "Store", "", "Last 30 days", "lucide/database"),
    part("Amazon Redshift", "Cloud destinations", "Warehouse", "", "Shift reports", "aws/redshift"),
    part("Spike alarm", "Cloud destinations", "Function", "Lambda", "Flags hot motors", "aws/lambda"),
  ],
  links: [
    { from: "Vibration sensors", to: "Line 3 gateway", says: "Sends vibration readings over Modbus", over: "Modbus" },
    { from: "Temperature sensors", to: "Line 3 gateway", says: "Sends temperatures over Modbus", over: "Modbus" },
    { from: "Pressure sensors", to: "Line 3 gateway", says: "Sends pressure readings over Modbus", over: "Modbus" },
    {
      from: "Line 3 gateway",
      to: "AWS IoT Core",
      says: "Uploads batches over MQTT (publish and subscribe)",
      over: "MQTT",
    },
    { from: "AWS IoT Core", to: "Amazon Timestream", says: "Writes recent readings", over: "rule" },
    { from: "AWS IoT Core", to: "Amazon Redshift", says: "Loads shift totals", over: "rule" },
    { from: "AWS IoT Core", to: "Spike alarm", says: "Passes motor readings", over: "rule" },
  ],
}

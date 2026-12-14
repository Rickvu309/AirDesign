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
  title: "Line 3 buffers a day of readings for three destinations",
  subtitle: "MQTT is a publish-and-subscribe protocol",
  elements: [
    part("Vibration sensors", "Devices", "Device group", "", "On 12 pumps", "lucide/activity"),
    part("Temperature sensors", "Devices", "Device group", "", "On 8 motors", "lucide/thermometer"),
    part("Pressure sensors", "Devices", "Device group", "", "On 6 valves", "lucide/gauge"),
    part("Line 3 gateway", "Plant edge", "Gateway", "Greengrass", "Buffers 24 hours", "lucide/router"),
    part("AWS IoT Core", "Cloud ingestion", "Ingestion", "", "Routes readings", "aws/iot-core"),
    part("Amazon Timestream", "Cloud destinations", "", "", "Keeps 30 days of readings", "lucide/database"),
    part("Amazon Redshift", "Cloud destinations", "Warehouse", "", "Shift reports", "aws/redshift"),
    part("Spike alarm", "Cloud destinations", "Function", "Lambda", "Flags hot motors", "aws/lambda"),
  ],
  links: [
    { from: "Vibration sensors", to: "Line 3 gateway", says: "Sensor readings", over: "Readings, Modbus" },
    { from: "Temperature sensors", to: "Line 3 gateway", says: "Sensor readings", over: "Readings, Modbus" },
    { from: "Pressure sensors", to: "Line 3 gateway", says: "Sensor readings", over: "Readings, Modbus" },
    { from: "Line 3 gateway", to: "AWS IoT Core", says: "Uploads batches", over: "Batches, MQTT" },
    { from: "AWS IoT Core", to: "Amazon Timestream", says: "Routed readings", over: "Readings by rule" },
    { from: "AWS IoT Core", to: "Amazon Redshift", says: "Routed readings", over: "Readings by rule" },
    { from: "AWS IoT Core", to: "Spike alarm", says: "Routed readings", over: "Readings by rule" },
  ],
}

import type { Sample } from "../../../../testing/fixture.js"

const part = (name: string, layer: string, zone: string, type: string, does: string, icon: string) => ({
  name,
  layer,
  ...(zone === "" ? {} : { zone }),
  type,
  technology: "",
  does,
  icon,
})

export const multiRegionFailoverPoster: Sample = {
  size: "poster",
  title: "Shop traffic moves to West US 2 when East US 2 fails",
  primary: "East US 2",
  standby: "West US 2",
  trigger: "3 failed probes",
  rto: "5 min",
  rpo: "5 s",
  elements: [
    part("Front Door", "Global routing", "", "Balancer", "Routes traffic", "azure/front-door"),
    part("Shop East", "Web tier", "East US 2", "Kubernetes", "Normally serves shoppers", "azure/aks"),
    part("Shop West", "Web tier", "West US 2", "Kubernetes", "Serves after failover", "azure/aks"),
    part("Orders East", "Data tier", "East US 2", "Database", "Normally takes writes", "azure/sql-database"),
    part("Orders West", "Data tier", "West US 2", "Database", "Promoted replica", "azure/sql-database"),
    part("Backups East", "Backup tier", "East US 2", "Storage", "Keeps copies", "azure/blob-storage"),
    part("Backups West", "Backup tier", "West US 2", "Storage", "Keeps copies", "azure/blob-storage"),
  ],
  links: [
    { from: "Front Door", to: "Shop East", says: "Shop traffic", over: "HTTPS" },
    { from: "Front Door", to: "Shop West", says: "Routes traffic west", over: "HTTPS" },
    { from: "Shop East", to: "Orders East", over: "SQL" },
    { from: "Shop West", to: "Orders West", says: "Promotes the copy", over: "SQL" },
    { from: "Orders East", to: "Backups East", over: "nightly" },
    { from: "Orders West", to: "Backups West", over: "nightly" },
    { from: "Orders East", to: "Orders West", says: "Copies writes with a delay", over: "Before failover" },
  ],
  path: ["Front Door", "Shop West", "Orders West"],
}

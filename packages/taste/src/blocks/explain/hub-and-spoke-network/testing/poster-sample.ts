import type { Sample } from "../../../../testing/fixture.js"

const part = (name: string, layer: string, zone: string, type: string, does: string, icon: string) => ({
  name,
  layer,
  zone,
  type,
  technology: "",
  does,
  icon,
})

export const hubAndSpokeNetworkPoster: Sample = {
  size: "poster",
  title: "Web reaches Shop only through Azure Firewall",
  elements: [
    part("Web app", "Front end", "Web 10.1.0.0/16", "App service", "Shop front", "azure/app-service"),
    part("Admin portal", "Front end", "Ops 10.3.0.0/16", "App service", "Staff tools", "azure/app-service"),
    part("Build agent", "Front end", "Dev 10.5.0.0/16", "Server", "Builds releases", "azure/virtual-machines"),
    part("Azure Firewall", "Hub", "Hub 10.0.0.0/16", "Firewall", "Checks traffic", "azure/firewall"),
    part("Azure Monitor", "Hub", "Hub 10.0.0.0/16", "Shared service", "Flow logs", "azure/monitor"),
    part("Shop API", "Back end", "Shop 10.2.0.0/16", "Kubernetes", "Runs orders", "azure/aks"),
    part("Azure SQL", "Back end", "Data 10.4.0.0/16", "Database", "Stores orders", "azure/sql-database"),
    part("Catalogue", "Back end", "Find 10.6.0.0/16", "Search", "Finds products", "azure/ai-search"),
  ],
  links: [
    { from: "Web app", to: "Azure Firewall", says: "Sends shop requests", over: "VNet peering" },
    { from: "Admin portal", to: "Azure Firewall", over: "VNet peering" },
    { from: "Build agent", to: "Azure Firewall", over: "VNet peering" },
    { from: "Azure Firewall", to: "Shop API", says: "Forwards to Shop", over: "VNet peering" },
    { from: "Azure Firewall", to: "Azure SQL", over: "VNet peering" },
    { from: "Azure Firewall", to: "Catalogue", over: "VNet peering" },
    { from: "Azure Firewall", to: "Azure Monitor", over: "Flow logs" },
  ],
  path: ["Web app", "Azure Firewall", "Shop API"],
  route: "10.2.0.0/16 via Azure Firewall",
}

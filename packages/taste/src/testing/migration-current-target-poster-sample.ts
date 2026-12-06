import type { Sample } from "./fixture-variants.js"

const part = (
  id: string,
  zone: string,
  name: string,
  type: string,
  technology: string,
  status: string,
  icon: string,
) => ({
  id,
  zone,
  name,
  type,
  technology,
  status,
  icon,
})

export const migrationCurrentTargetPoster: Sample = {
  size: "poster",
  title: "The shop moves to Azure, replacing its web, report and monitoring tiers and keeping its orders database",
  zones: ["Web", "Services", "Data", "Reports", "Operations"],
  current: [
    part("1", "Web", "Storefront", "Web server", "Nginx", "Replaced", "tech/nginx"),
    part("2", "Services", "Export job", "Batch job", "Python", "Removed", "tech/python"),
    part("3", "Data", "Orders", "Database", "PostgreSQL", "Kept", "tech/postgresql"),
    part("4", "Reports", "Reports", "Report", "JasperReports", "Replaced", "tech/java"),
    part("5", "Operations", "Monitoring", "Metrics", "Prometheus", "Replaced", "tech/prometheus"),
  ],
  target: [
    part("1", "Web", "Storefront", "Web app", "App Service", "Replaced", "azure/app-service"),
    part("6", "Services", "Events", "Queue", "Service Bus", "Added", "azure/service-bus"),
    part("3", "Data", "Orders", "Database", "PostgreSQL", "Kept", "tech/postgresql"),
    part("4", "Reports", "Reports", "Report", "Power BI", "Replaced", "azure/databricks"),
    part("5", "Operations", "Monitoring", "Metrics", "Azure Monitor", "Replaced", "azure/monitor"),
  ],
}

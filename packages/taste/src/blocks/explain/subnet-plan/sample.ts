export type Subnet = {
  readonly name: string
  readonly zone: string
  readonly tier: string
  readonly cidr: string
  readonly routeTable: string
}
export type RouteTable = { readonly name: string; readonly routes: readonly string[]; readonly main?: boolean }

export const vpcTitle = "Only the public tier routes straight to the internet gateway"
export const vpcSubtitle = "Private tables use a network address translation (NAT) gateway per zone"
export const vpcName = "prod-vpc"
export const vpcRange = "10.0.0.0/16"
export const vpcZones = ["eu-west-1a", "eu-west-1b", "eu-west-1c"]
export const vpcTiers = ["Public", "App", "Data"]

export const vpcSubnets: readonly Subnet[] = [
  { name: "public-1a", zone: "eu-west-1a", tier: "Public", cidr: "10.0.0.0/24", routeTable: "public" },
  { name: "app-1a", zone: "eu-west-1a", tier: "App", cidr: "10.0.16.0/20", routeTable: "private-1a" },
  { name: "data-1a", zone: "eu-west-1a", tier: "Data", cidr: "10.0.64.0/22", routeTable: "private-1a" },
  { name: "public-1b", zone: "eu-west-1b", tier: "Public", cidr: "10.0.1.0/24", routeTable: "public" },
  { name: "app-1b", zone: "eu-west-1b", tier: "App", cidr: "10.0.32.0/20", routeTable: "private-1b" },
  { name: "data-1b", zone: "eu-west-1b", tier: "Data", cidr: "10.0.68.0/22", routeTable: "private-1b" },
  { name: "public-1c", zone: "eu-west-1c", tier: "Public", cidr: "10.0.2.0/24", routeTable: "public" },
  { name: "app-1c", zone: "eu-west-1c", tier: "App", cidr: "10.0.48.0/20", routeTable: "private-1c" },
  { name: "data-1c", zone: "eu-west-1c", tier: "Data", cidr: "10.0.72.0/22", routeTable: "private-1c" },
]

export const vpcRouteTables: readonly RouteTable[] = [
  { name: "public", routes: ["0.0.0.0/0 to internet gateway"] },
  { name: "private-1a", routes: ["0.0.0.0/0 to NAT gateway"] },
  { name: "private-1b", routes: ["0.0.0.0/0 to NAT gateway"] },
  { name: "private-1c", routes: ["0.0.0.0/0 to NAT gateway"] },
]

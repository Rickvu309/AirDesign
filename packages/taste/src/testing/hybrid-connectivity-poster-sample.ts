import type { Sample } from "./fixture-variants.js"

const part = (name: string, layer: string, type: string, technology: string, does: string, icon: string) => ({
  name,
  layer,
  type,
  technology,
  does,
  icon,
})

export const hybridConnectivityPoster: Sample = {
  size: "poster",
  title: "Direct Connect carries 10 Gbps; the virtual private network (VPN) is the backup",
  elements: [
    part("Application servers", "On-premises", "Servers", "VMware", "Run the shop", "server"),
    part("Core router", "On-premises", "Router", "Cisco ASR", "Primary edge", "router"),
    part("VPN device", "On-premises", "Gateway", "FortiGate", "Backup edge", "shield"),
    part("Direct Connect router", "Equinix DC2", "Router", "Equinix", "Hands off to AWS", "router"),
    part("Direct Connect gateway", "Transit hub", "Gateway", "AWS", "Ends the circuit", "aws/direct-connect"),
    part("Transit gateway", "Transit hub", "Gateway", "AWS", "Routes networks", "aws/transit-gateway"),
    part("VPN gateway", "Transit hub", "Gateway", "AWS", "Ends the tunnels", "aws/site-to-site-vpn"),
    part("Production network", "Workloads", "Virtual private cloud", "AWS", "Runs the shop", "aws/vpc"),
    part("Shared network", "Workloads", "Virtual private cloud", "AWS", "Holds DNS and logs", "aws/vpc"),
  ],
  zones: [
    { name: "On-premises", icon: "aws/corporate-data-center" },
    { name: "Equinix DC2", icon: "" },
    { name: "AWS Cloud", icon: "aws/cloud" },
    { name: "Transit hub", icon: "", within: "AWS Cloud" },
    { name: "Workloads", icon: "", within: "AWS Cloud" },
  ],
  links: [
    { from: "Application servers", to: "Core router", says: "Send traffic to the cloud", over: "Campus network" },
    {
      from: "Core router",
      to: "Direct Connect router",
      says: "Carries normal traffic",
      over: "Direct Connect circuit, 10 Gbps",
    },
    {
      from: "Direct Connect router",
      to: "Direct Connect gateway",
      says: "Hands traffic to AWS",
      over: "Private virtual interface, 10 Gbps",
    },
    { from: "Direct Connect gateway", to: "Transit gateway", says: "Reaches the hub", over: "Gateway association" },
    { from: "Transit gateway", to: "Production network", says: "Reaches workloads", over: "Network attachment" },
    { from: "Transit gateway", to: "Shared network", says: "Reaches workloads", over: "Network attachment" },
    { from: "VPN device", to: "VPN gateway", says: "Takes over on failure", over: "IPsec VPN, 1.25 Gbps/tunnel" },
    { from: "VPN gateway", to: "Transit gateway", says: "Reaches the hub", over: "Tunnel attachment" },
  ],
  path: ["Core router", "Direct Connect router", "Direct Connect gateway", "Transit gateway"],
}

import { expect, it } from "vitest"

import { allowedHosts, readCapture, strayRequests } from "./outbound.mjs"

const capture = [
  "12:00:00.1 eth0 Out IP 172.18.0.3.40111 > 168.63.129.16.53: 4242+ A? raw.githubusercontent.com. (43)",
  "12:00:00.2 eth0 In  IP 168.63.129.16.53 > 172.18.0.3.40111: 4242 4/0/0 A 185.199.108.133, A 185.199.109.133 (107)",
  "12:00:00.3 br-1 In  IP 172.18.0.3.51234 > 185.199.108.133.443: Flags [S], seq 1, win 64240, length 0",
  "12:00:00.4 br-1 In  IP 172.18.0.3.51235 > 172.18.0.2.5432: Flags [S], seq 1, win 64240, length 0",
  "12:00:00.5 docker0 In IP 172.17.0.2.40000 > 104.16.0.1.443: Flags [S], seq 1, win 64240, length 0",
].join("\n")

it("passes a container that reached only the font library and its own neighbours", () => {
  expect(strayRequests(readCapture(capture), ["172.18.0.2", "172.18.0.3"], allowedHosts)).toEqual([])
})

it("names a lookup of another host and a connection to an address no allowed name gave", () => {
  const stray = [
    capture,
    "12:00:01.0 eth0 Out IP 172.18.0.3.40112 > 168.63.129.16.53: 4243+ A? us.i.posthog.com. (34)",
    "12:00:01.1 br-1 In  IP 172.18.0.3.51236 > 34.120.1.1.443: Flags [S], seq 1, win 64240, length 0",
  ].join("\n")
  expect(strayRequests(readCapture(stray), ["172.18.0.2", "172.18.0.3"], allowedHosts)).toEqual([
    "asked for us.i.posthog.com",
    "opened 34.120.1.1:443",
  ])
})

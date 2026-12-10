import { expect, it } from "vitest"

import { allowedHosts, contactedHosts, outboundVerdict, readCapture } from "./outbound.mjs"

const containers = ["172.18.0.2", "172.18.0.3"]
const capture = [
  "12:00:00.1 eth0 Out IP 127.0.0.1.40111 > 127.0.0.53.53: 4242+ [1au] A? raw.githubusercontent.com. (43)",
  "12:00:00.2 eth0 In  IP 127.0.0.53.53 > 127.0.0.1.40111: 4242 4/0/0 A 185.199.108.133, A 185.199.109.133 (107)",
  "12:00:00.3 br-1 In  IP 172.18.0.3.51234 > 185.199.108.133.443: Flags [S], seq 1, win 64240, length 0",
  "12:00:00.4 br-1 In  IP 172.18.0.3.51235 > 172.18.0.2.5432: Flags [S], seq 1, win 64240, length 0",
  "12:00:00.5 docker0 In IP 172.17.0.2.40000 > 104.16.0.1.443: Flags [S], seq 1, win 64240, length 0",
].join("\n")

it("names the font library as the one outside host a container reached, and passes it", () => {
  const hosts = contactedHosts(readCapture(capture), containers)
  expect(hosts).toEqual(["raw.githubusercontent.com"])
  expect(outboundVerdict(hosts)).toEqual({
    ok: true,
    line: "outbound: the running containers reached exactly these outside hosts: raw.githubusercontent.com",
  })
})

it("fails a second outside host, named from its lookup, and an address no lookup gave", () => {
  const stray = [
    capture,
    "12:00:01.0 eth0 Out IP 127.0.0.1.40112 > 127.0.0.53.53: 4243+ A? api.anthropic.com. (34)",
    "12:00:01.0 eth0 In  IP 127.0.0.53.53 > 127.0.0.1.40112: 4243 1/0/0 A 160.79.104.10 (50)",
    "12:00:01.1 br-1 In  IP 172.18.0.3.51236 > 160.79.104.10.443: Flags [S], seq 1, win 64240, length 0",
    "12:00:01.2 br-1 In  IP 172.18.0.3.51237 > 34.120.1.1.443: Flags [S], seq 1, win 64240, length 0",
  ].join("\n")
  const hosts = contactedHosts(readCapture(stray), containers)
  expect(hosts).toEqual(["34.120.1.1", "api.anthropic.com", "raw.githubusercontent.com"])
  expect(outboundVerdict(hosts)).toEqual({
    ok: false,
    line: "outbound: the running containers reached 34.120.1.1, api.anthropic.com, raw.githubusercontent.com, but a default start may reach exactly raw.githubusercontent.com",
  })
})

it("counts an IPv6 connection, a UDP packet and a lookup sent straight to an outside resolver, none of which a lookup named", () => {
  const around = [
    capture,
    "12:00:02.0 br-1 In  IP6 fd00::3.51240 > 2606:50c0:8000::154.443: Flags [S], seq 1, win 64800, length 0",
    "12:00:02.1 br-1 In  IP 172.18.0.3.40000 > 142.250.1.1.443: UDP, length 1200",
    "12:00:02.2 br-1 In  IP 172.18.0.3.40001 > 8.8.8.8.53: 777+ A? example.org. (29)",
  ].join("\n")
  expect(contactedHosts(readCapture(around), [...containers, "fd00::3"])).toEqual([
    "142.250.1.1",
    "2606:50c0:8000::154",
    "example.org",
    "raw.githubusercontent.com",
  ])
})

it("fails a walk that never reached the font library, since the list must be exactly the allowed one", () => {
  expect(outboundVerdict([], allowedHosts).ok).toBe(false)
})

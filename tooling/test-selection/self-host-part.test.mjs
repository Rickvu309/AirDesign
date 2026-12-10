import { changeMap } from "./change-map.mjs"
import { same } from "../shared/same.mjs"

const graph = {
  packages: [{ name: "@airdesign/api", dir: "apps/api", deps: [] }],
  imports: {},
  journeyNames: [],
}
const walks = (file) => changeMap([file], graph).parts["self-host"]

same(
  "the container, the front server, settings, start scripts and the walk itself run the self-host walk",
  [
    "self-host.Dockerfile",
    "self-host.Dockerfile.dockerignore",
    "compose.yaml",
    "apps/api/src/front.ts",
    "apps/api/src/start-api.ts",
    "apps/api/src/platform/settings-table.ts",
    "apps/api/src/platform/start-settings.ts",
    "tests/self-host/walk.sh",
  ].map(walks),
  [true, true, true, true, true, true, true, true],
)
same("other api code does not walk the self-host image", walks("apps/api/src/aira/aira.ts"), false)
same(
  "the container files run only the source checks beside the walk",
  Object.entries(changeMap(["self-host.Dockerfile", "compose.yaml"], graph).parts)
    .filter(([, on]) => on)
    .map(([part]) => part),
  ["source", "self-host"],
)
console.log("self-host-part: all assertions passed")

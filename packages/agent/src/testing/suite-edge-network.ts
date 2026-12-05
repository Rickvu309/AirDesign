import * as doom from "@airdesign/doom"

import { diagramRow, looksOf, type Scenario } from "./suite-architecture.js"

const edgeParts = [
  { name: "Seattle", type: "viewer", technology: "Browser", does: "Requests an object", layer: "" },
  {
    name: "Portland",
    type: "pop",
    technology: "CloudFront",
    does: "Serves viewers",
    layer: "",
    icon: "aws/cloudfront",
  },
  { name: "San Francisco", type: "regional-cache", technology: "CloudFront", does: "Caches objects", layer: "" },
  { name: "Boardman", type: "origin", technology: "Amazon S3", does: "Stores objects", layer: "", icon: "aws/s3" },
]
const edgeCoordinates = {
  Seattle: [-122.33, 47.61],
  Portland: [-122.67, 45.52],
  "San Francisco": [-122.42, 37.77],
  Boardman: [-119.7, 45.84],
}
const edgeLinks = [
  { from: "Seattle", to: "Portland", over: "HTTPS" },
  { from: "Portland", to: "San Francisco", over: "HTTPS" },
  { from: "San Francisco", to: "Boardman", over: "HTTPS" },
]

const edgeScript = (slide: string, links: readonly (typeof edgeLinks)[number][]) =>
  `insert({ kind: "block", block: "edge-network", parent: "${slide}", ...${JSON.stringify({
    title: "A Portland cache miss reaches Boardman via San Francisco",
    subtitle: "Illustrative CloudFront request from Seattle",
    parts: edgeParts,
    coordinates: edgeCoordinates,
    links,
  })} })`

const edgeNetwork: Scenario = {
  id: "edge-network-cloudfront-cache-miss",
  prompt:
    "Map an illustrative CloudFront request from a browser in Seattle to the Portland point of presence. On a miss, Portland checks a regional edge cache in San Francisco before fetching from Amazon S3 in Boardman. Show the direction of each HTTPS hop and make the cache-miss fetch distinguishable from the viewer request.",
  theme: "technical",
  script: (slide) => edgeScript(slide, edgeLinks),
  landed: (end) => {
    const drawn = looksOf(end)
    const marks = drawn.filter(({ node }) => doom.propOf(node, "name")?.startsWith("Mark: ") === true)
    const legs = drawn.filter(({ node }) => doom.propOf(node, "name")?.startsWith("Leg: ") === true)
    return (
      new Set(marks.map(({ node }) => doom.propOf(node, "name")?.replace(/ marker$/, ""))).size === 4 &&
      drawn.some(({ node }) => doom.propOf(node, "name")?.startsWith("Region: ") === true) &&
      legs.length === 3 &&
      drawn.filter(({ node, text }) => doom.propOf(node, "name")?.startsWith("Protocol: ") && text === "HTTPS")
        .length === 3 &&
      legs.filter(({ node }) => doom.propOf(node, "stroke")?.dash === "dash").length === 2
    )
  },
  wrong: (slide) => edgeScript(slide, []),
  reason: "tool",
}

export const edgeNetworkRow = diagramRow(edgeNetwork)

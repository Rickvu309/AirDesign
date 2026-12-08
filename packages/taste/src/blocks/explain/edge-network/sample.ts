import type { ZonePart } from "../../../families/zones/zone-layout.js"
import type { ZoneLink } from "../../../families/zones/zone-links.js"

export const sampleParts: readonly ZonePart[] = [
  { name: "Lisbon", layer: "", type: "viewer", technology: "Browser", does: "Requests an object" },
  {
    name: "Madrid",
    layer: "",
    type: "pop",
    technology: "Amazon CloudFront",
    does: "Serves viewers",
    icon: "aws/cloudfront",
  },
  { name: "Warsaw", layer: "", type: "viewer", technology: "Browser", does: "Requests an object" },
  {
    name: "Berlin",
    layer: "",
    type: "pop",
    technology: "Amazon CloudFront",
    does: "Serves viewers",
    icon: "aws/cloudfront",
  },
  { name: "Frankfurt", layer: "", type: "regional-cache", technology: "CloudFront", does: "Caches objects" },
  { name: "Dublin", layer: "", type: "origin", technology: "Amazon S3", does: "Stores objects", icon: "aws/s3" },
]
export const sampleLinks: readonly ZoneLink[] = [
  { from: "Lisbon", to: "Madrid", over: "HTTPS" },
  { from: "Warsaw", to: "Berlin", over: "HTTPS" },
  { from: "Madrid", to: "Frankfurt", over: "HTTPS" },
  { from: "Berlin", to: "Frankfurt", over: "HTTPS" },
  { from: "Frankfurt", to: "Dublin", over: "HTTPS" },
]

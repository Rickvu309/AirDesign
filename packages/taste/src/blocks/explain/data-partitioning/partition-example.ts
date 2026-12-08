const shardNames = ["Shard 1", "Shard 2", "Shard 3"]
const exampleHosts = ["A", "B", "C"]
const shards = shardNames.map((name) => ({
  name,
  type: "shard",
  layer: "Orders",
  technology: "Cosmos DB",
  does: "",
  icon: "azure/cosmos-db",
}))
const replicas = shardNames.flatMap((shard, index) =>
  exampleHosts.map((layer, host) => ({
    name: `${shard} copy ${String(host + 1)}`,
    layer,
    type: "replica",
    role: host === index ? "Leader" : "Follower",
    technology: "",
    does: "",
    icon: "azure/cosmos-db",
  })),
)
const links = replicas.map(({ name }, index) => ({
  from: shardNames[Math.floor(index / exampleHosts.length)]!,
  to: name,
  over: "Replica group",
}))

export const partitionExample = {
  parts: [...shards, ...replicas],
  zones: exampleHosts.map((name) => ({ name, icon: "" })),
  links,
}

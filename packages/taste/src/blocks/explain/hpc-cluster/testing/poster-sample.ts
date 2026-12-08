import type { Sample } from "../../../../testing/fixture.js"

const role = (name: string, type: string, technology: string, does: string, icon: string) => ({
  name,
  type,
  technology,
  does,
  icon,
})

const partition = (name: string, nodes: string, technology: string, does: string) => ({
  name,
  nodes,
  technology,
  does,
  icon: "aws/ec2",
})

export const hpcClusterPoster: Sample = {
  size: "poster",
  title: "Only the gpu partitions hold graphics processing units (GPUs)",
  access: [
    role("Login node", "Access", "", "Users submit jobs", "aws/ec2"),
    role("Slurm controller", "Scheduler", "Slurm", "Queues jobs", "aws/server-contents"),
    role("Slurm accounting", "Database", "Aurora", "Records job usage", "aws/aurora"),
  ],
  partitions: [
    partition("compute", "128", "hpc7a", "192 cores"),
    partition("spot", "0–256", "hpc6a", "Spot capacity"),
    partition("gpu", "16", "p5", "8 GPUs each"),
    partition("gpu-dev", "2", "g6", "4 GPUs each"),
    partition("highmem", "8", "x2iedn", "Most memory"),
    partition("debug", "4", "c7i", "16 cores"),
  ],
  fabric: "Elastic Fabric Adapter (EFA), 3,200 Gb/s",
  storage: [
    role("Lustre", "Scratch", "", "Parallel file system", "aws/fsx"),
    role("Home volume", "Home", "", "Shared /home", "aws/efs"),
  ],
}

export type Shares = {
  readonly perLane: number
  readonly anonymous: number
  readonly total: number
  readonly ceiling: number
}

export const anonymousLane = ""

export class FairQueue<Job> {
  private readonly lanes = new Map<string, Job[]>()
  private held = 0
  private readonly shares: Shares

  constructor(shares: Shares) {
    this.shares = shares
  }

  add(lane: string, job: Job): boolean {
    const jobs = this.lanes.get(lane) ?? []
    const share = lane === anonymousLane ? this.shares.anonymous : this.shares.perLane
    const full = this.held >= this.shares.ceiling || (jobs.length > 0 && this.held >= this.shares.total)
    if (jobs.length >= share || full) return false
    jobs.push(job)
    this.lanes.set(lane, jobs)
    this.held += 1
    return true
  }

  next(): Job | undefined {
    const first = this.lanes.entries().next()
    if (first.done === true) return undefined
    const [lane, jobs] = first.value
    const job = jobs.shift()
    this.lanes.delete(lane)
    if (jobs.length > 0) this.lanes.set(lane, jobs)
    this.held -= 1
    return job
  }

  get waiting(): number {
    return this.held
  }
}

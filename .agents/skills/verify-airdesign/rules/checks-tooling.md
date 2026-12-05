# Checks on the machine's check lane

## machine-lock

One check at a time holds a lane, a check takes the lane only when no live ticket with a lower number waits, a check leaves the line only for a newer ticket of its own job and worktree so the newest stays, and every check that queues ends: it holds and finishes, leaves, or dies, even when a waiter or the holder dies. Leaves out more than one slot, the load gate on extra slots, a ticket number taken but not yet written, and the lane-protocol refusal.

---- MODULE MachineLock ----
\* Three checks queue for one check lane (takeMachineLock in tooling/check/machine-lock.mjs). a and b are the same job
\* from one worktree, c another. Each takes a number (nextTicket) and writes its ticket file, then polls: it drops the
\* tickets of dead processes (liveTickets), leaves the line if a newer ticket of its own job and worktree waits
\* behind it, and takes the lane's flock when fewer live tickets than slots sit ahead of it. The kernel frees the
\* flock of a process that dies, and check's hang limit stops a holder that never finishes.
EXTENDS Integers, FiniteSets

Procs == {"a", "b", "c"}
Mine == [p \in Procs |-> IF p = "c" THEN "other" ELSE "check here"]
Slots == 1

VARIABLES pc, num, next, file, holder

vars == <<pc, num, next, file, holder>>

TypeOK ==
  /\ pc \in [Procs -> {"idle", "waiting", "holding", "done", "left", "dead"}]
  /\ num \in [Procs -> 0..3]
  /\ next \in 0..3
  /\ file \in [Procs -> BOOLEAN]
  /\ holder \in Procs \cup {"none"}

Init ==
  /\ pc = [p \in Procs |-> "idle"]
  /\ num = [p \in Procs |-> 0]
  /\ next = 0
  /\ file = [p \in Procs |-> FALSE]
  /\ holder = "none"

Queue(p) ==
  /\ pc[p] = "idle"
  /\ next' = next + 1
  /\ num' = [num EXCEPT ![p] = next + 1]
  /\ file' = [file EXCEPT ![p] = TRUE]
  /\ pc' = [pc EXCEPT ![p] = "waiting"]
  /\ UNCHANGED holder

Live == {q \in Procs : file[q] /\ pc[q] /= "dead"}
Newer(p) == {q \in Live : q /= p /\ Mine[q] = Mine[p] /\ num[q] > num[p]}
Ahead(p) == Cardinality({q \in Live : num[q] < num[p]})
Cleaned == [q \in Procs |-> file[q] /\ pc[q] /= "dead"]

Look(p) ==
  /\ pc[p] = "waiting"
  /\ IF Newer(p) /= {}
       THEN /\ pc' = [pc EXCEPT ![p] = "left"]
            /\ file' = [Cleaned EXCEPT ![p] = FALSE]
            /\ UNCHANGED holder
       ELSE IF Ahead(p) < Slots /\ holder = "none"
         THEN /\ holder' = p
              /\ pc' = [pc EXCEPT ![p] = "holding"]
              /\ file' = [Cleaned EXCEPT ![p] = FALSE]
         ELSE /\ file' = Cleaned
              /\ UNCHANGED <<pc, holder>>
  /\ UNCHANGED <<num, next>>

Release(p) ==
  /\ pc[p] = "holding"
  /\ holder' = "none"
  /\ pc' = [pc EXCEPT ![p] = "done"]
  /\ UNCHANGED <<num, next, file>>

Die(p) ==
  /\ pc[p] \in {"waiting", "holding"}
  /\ pc' = [pc EXCEPT ![p] = "dead"]
  /\ holder' = IF holder = p THEN "none" ELSE holder
  /\ UNCHANGED <<num, next, file>>

Done ==
  /\ \A p \in Procs : pc[p] \in {"done", "left", "dead"}
  /\ UNCHANGED vars

Next == \E p \in Procs : Queue(p) \/ Look(p) \/ Release(p) \/ (p /= "b" /\ Die(p))

Fairness == \A p \in Procs : WF_vars(Queue(p)) /\ WF_vars(Look(p)) /\ WF_vars(Release(p))

Spec == Init /\ [][Next \/ Done]_vars /\ Fairness

HolderHoldsAlone ==
  /\ holder /= "none" => pc[holder] = "holding"
  /\ \A p \in Procs : pc[p] = "holding" => holder = p

NewestOfAWorktreeStays == ~(pc["a"] = "left" /\ pc["b"] = "left")

LeavesOnlyForANewerTwin ==
  \A p \in Procs : pc[p] = "left" => \E q \in Procs : q /= p /\ Mine[q] = Mine[p] /\ num[q] > num[p]

TakesTheLaneInTurn ==
  [][\A p \in Procs : (holder = "none" /\ holder' = p) =>
       \A q \in Procs : (file[q] /\ pc[q] = "waiting" /\ q /= p) => num[q] > num[p]]_vars

EveryCheckEnds == \A p \in Procs : pc[p] /= "idle" ~> pc[p] \in {"done", "left", "dead"}
PlantedNever == FALSE

====

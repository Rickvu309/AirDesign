---- MODULE Agents ----
\* Two agents of one account, a and b, edit one element x of one Doom deck. An agent is one
\* connected agent, named by its OAuth grant, or Aira, named by the account; the server
\* names it from the credential, never from the call, and writes that name as the author of
\* every edit the agent sends. Each tool call is one step here.
\* A run is one agent's: a1 and a2 are a's, b1 and b2 are b's, minted in that order. pa1,
\* pa2, pb1 and pb2 are each run's phase on the deck: idle before its start edit landed, then
\* running, then stopped. One agent may hold several running runs at once, the way subagents
\* that share one grant each start their own: a start stops no run. A run ends only by its
\* agent's stop, by the server's idle sweep or by a person's undo of that run, which RunUndoRework
\* checks. ver is x's version, which MaxVer bounds. Each agent remembers whether it has read
\* the latest person's edit. A read-only Execute call reads x without starting a run.
\* last is who wrote x last. A run's write is refused when another run wrote x after that run
\* started, the same agent's other runs included. RunRace checks calls
\* that overlap.
\* The person types once in the gap after a read and before the first run starts.
\* The model tracks writes to x. Active-run protection is checked by DoomRuns.
\* out is the answer to the last call, or swept after the idle sweep. overwrote, replaced, mixed
\* and stoppedOther mark violations.
EXTENDS Integers

CONSTANT MaxVer

VARIABLES pa1, pa2, pb1, pb2, ver, readA, readB, person, last, out, overwrote, replaced, mixed, stoppedOther

vars == <<pa1, pa2, pb1, pb2, ver, readA, readB, person, last, out, overwrote, replaced, mixed, stoppedOther>>

Agents == {"a", "b"}
Runs == {"a1", "a2", "b1", "b2"}
Phases == {"idle", "running", "stopped"}

OwnerOf(r) == IF r \in {"a1", "a2"} THEN "a" ELSE "b"
Phase(r) == CASE r = "a1" -> pa1 [] r = "a2" -> pa2 [] r = "b1" -> pb1 [] OTHER -> pb2
phase == [r \in Runs |-> Phase(r)]
SetPhases(f) == pa1' = f["a1"] /\ pa2' = f["a2"] /\ pb1' = f["b1"] /\ pb2' = f["b2"]
Fresh(g) == IF g = "a" THEN IF phase["a1"] = "idle" THEN "a1" ELSE "a2"
            ELSE IF phase["b1"] = "idle" THEN "b1" ELSE "b2"
Read(g) == IF g = "a" THEN readA ELSE readB
SetRead(g, v) ==
  IF g = "a" THEN readA' = v /\ UNCHANGED readB ELSE readB' = v /\ UNCHANGED readA

Unseen(g) == person /\ Read(g) # -1 /\ Read(g) < ver

Named == {r \in Runs : phase[r] # "idle"}

TypeOK ==
  /\ phase \in [Runs -> Phases]
  /\ ver \in 0..MaxVer
  /\ readA \in (-1)..MaxVer /\ readB \in (-1)..MaxVer
  /\ last \in Runs \cup {"none", "person"}
  /\ replaced \in BOOLEAN
  /\ out \in {"none", "read", "typed", "landed", "stale", "run-fenced", "stopped", "already", "swept"}
  /\ person \in BOOLEAN /\ overwrote \in BOOLEAN /\ mixed \in BOOLEAN /\ stoppedOther \in BOOLEAN

Init ==
  /\ pa1 = "idle" /\ pa2 = "idle" /\ pb1 = "idle" /\ pb2 = "idle"
  /\ ver = 0
  /\ readA = -1 /\ readB = -1 /\ person = FALSE
  /\ last = "none" /\ replaced = FALSE
  /\ out = "none"
  /\ overwrote = FALSE /\ mixed = FALSE /\ stoppedOther = FALSE

Answer(o) == out' = o

Refused(o) ==
  /\ Answer(o)
  /\ UNCHANGED <<pa1, pa2, pb1, pb2, ver, readA, readB, person, last, overwrote, replaced, mixed, stoppedOther>>

\* The write of x lands in run r: x's version moves on. knew is the version of x the writing run
\* stands on: anything below ver means another run's change is lost.
Lands(g, r, phases, knew) ==
  /\ ver < MaxVer
  /\ SetPhases(phases)
  /\ ver' = ver + 1
  /\ person' = FALSE
  /\ SetRead(g, IF Read(g) = -1 THEN ver ELSE Read(g))
  /\ last' = r
  /\ overwrote' = (overwrote \/ Unseen(g))
  /\ replaced' = (replaced \/ knew < ver)
  /\ mixed' = (mixed \/ OwnerOf(r) # g)
  /\ Answer("landed")
  /\ UNCHANGED stoppedOther

AgentReads(g) ==
  /\ ver = 0 \/ person
  /\ SetRead(g, ver)
  /\ Answer("read")
  /\ UNCHANGED <<pa1, pa2, pb1, pb2, ver, person, last, overwrote, replaced, mixed, stoppedOther>>

PersonTypes ==
  /\ ver = 0
  /\ readA = 0 \/ readB = 0
  /\ ver' = 1 /\ person' = TRUE /\ last' = "person"
  /\ Answer("typed")
  /\ UNCHANGED <<pa1, pa2, pb1, pb2, readA, readB, overwrote, replaced, mixed, stoppedOther>>

\* execute without runId: one call starts a fresh run and writes x. Every other run, the
\* same agent's included, keeps its phase (guardRun in packages/doom/src/history/run-guard.ts).
AgentStarts(g) ==
  LET r == Fresh(g) IN
  /\ phase[r] = "idle"
  /\ IF Unseen(g) THEN Refused("stale")
     ELSE Lands(g, r, [phase EXCEPT ![r] = "running"], ver)

\* execute with runId r, any run the deck has held, the agent's own or the other's. Only
\* the agent's own running run takes it.
AgentWrites(g, r) ==
  /\ r \in Named
  /\ CASE phase[r] # "running" \/ OwnerOf(r) # g -> Refused("run-fenced")
       [] Unseen(g) \/ last # r -> Refused("stale")
       [] OTHER -> /\ Lands(g, r, phase, IF last = r THEN ver ELSE ver - 1)
                  

\* stop_run with run r. Another agent's run is refused and keeps running; the agent's own
\* running run stops; its own stopped run is answered as already stopped.
AgentStops(g, r) ==
  /\ r \in Named
  /\ CASE OwnerOf(r) # g -> Refused("run-fenced")
       [] phase[r] = "stopped" -> Refused("already")
       [] OTHER -> /\ SetPhases([phase EXCEPT ![r] = "stopped"])
                   /\ stoppedOther' = (stoppedOther \/ OwnerOf(r) # g)
                   /\ Answer("stopped")
                   /\ UNCHANGED <<ver, readA, readB, person, last, overwrote, replaced, mixed>>

\* The server's idle sweep stops a running run that wrote nothing for ten minutes, with a stop
\* edit in the run's own name (endIdleRuns in apps/api/src/doom/idle-runs.ts). Time is left out:
\* any running run may be swept.
Sweep(r) ==
  /\ phase[r] = "running"
  /\ SetPhases([phase EXCEPT ![r] = "stopped"])
  /\ Answer("swept")
  /\ UNCHANGED <<ver, readA, readB, person, last, overwrote, replaced, mixed, stoppedOther>>

Done ==
  /\ ver = MaxVer
  /\ UNCHANGED vars

Next ==
  \/ \E g \in Agents :
       \/ AgentReads(g)
       \/ AgentStarts(g)
       \/ \E r \in Runs : AgentWrites(g, r) \/ AgentStops(g, r)
  \/ PersonTypes
  \/ \E r \in Runs : Sweep(r)
  \/ Done

Spec == Init /\ [][Next]_vars /\ \A r \in Runs : WF_vars(Sweep(r))

\* An agent's write cannot replace the person's words since its last read.
NoSilentOverwrite == ~overwrote

\* A run's write never replaces what another run wrote after that run started. Harm: one agent's work vanishes and nobody is told.
NoRunOverwrite == ~replaced

\* A run holds the writes of one agent only, so a person's Undo of that run takes back only
\* that agent's work. Harm: Undo removes another agent's edits.
RunsAreOwn == ~mixed

\* An agent's Stop never ends another agent's run. Harm: one agent stops another's work.
StopsOnlyOwn == ~stoppedOther

\* A run an agent never stops still ends: the idle sweep stops it. Harm: runs nobody stops stay
\* running for good.
RunsEnd == \A r \in Runs : phase[r] = "running" ~> phase[r] = "stopped"

\* A refused call changes no run: a stale write, a fenced run or a stop of a run that is not the
\* agent's own leaves every run where it was. Harm: a refusal ends the agent's turn.
RefusalKeepsRuns ==
  [][out' \in {"stale", "run-fenced", "already"} => UNCHANGED <<pa1, pa2, pb1, pb2>>]_vars

\* Here only a stop ends a run, the agent's stop of that run or the idle sweep, and it ends that run
\* alone. A start or a write never stops a running run, the agent's own included. Harm: one
\* subagent's call ends the run its sibling is still writing in.
CallsKeepTheirRun ==
  [][\A r \in Runs : (phase[r] = "running" /\ phase'[r] # "running") =>
       /\ out' \in {"stopped", "swept"}
       /\ \A s \in Runs \ {r} : phase'[s] = phase[s]]_vars

====

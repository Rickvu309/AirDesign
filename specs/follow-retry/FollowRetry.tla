---- MODULE FollowRetry ----
\* A tab keeps a person's edit on the device until the server takes it. Nothing on the device keeps a timer of its
\* own: the follow loop (followDoom in packages/live/src/doom-follow.ts) is the clock that sends a kept edit again.
\* The person pushes one edit (Push), which starts a send (sync in packages/live/src/doom-deck.ts). A send that
\* fails wakes the follow loop (following.wake), and a read the follow loop answers calls the send again (send).
\* f is the follow loop: "asking" while a read the server answers at once is on its way, "held" while a read the
\* server holds until the deck changes is on its way, and "paused" while it waits out a refusal or a lost read
\* (backoff). Its first read is never held; each read after an answer is held.
\* s is the send: "idle" or "sending", and again says the follow loop asked for another send while one ran (wanted).
\* q says the edit is kept on the device and not yet taken. took says the server has the edit, whether or not the
\* tab heard: the next read the tab hears brings the edit back (settled), and a second send of it lands nothing.
\* A connection can die with no word (Die): each request on it, readQuiet and sendQuiet, is never answered. The
\* server may have taken the edit first. The tab gives each request up after a while (answerLimits in
\* packages/live/src/answer-limit.ts), GiveUpRead and GiveUpSend, which are fair. A later request reaches the server.
\* The server ends a held read that finds nothing after a while (Over, editorHold in
\* apps/api/src/doom/doom-route.ts). An older server never does, so Over is not fair.
\* faults, fails, others and deaths count the faults the world may make: a refused or lost read, a lost send,
\* another tab's edit that answers a held read, and a dead connection. None of them is fair, so the edit must be
\* taken without them.
\* Out of scope: a refusal that halts the send, a cursor refusal's resync, a fold the tab cannot apply, the
\* selection a held read carries, how long a wait lasts, the browser's online and visible events, which only end a
\* pause or a read early, and more than one edit, which the queue sends in order (read-base).
EXTENDS Integers

VARIABLES q, pushed, s, again, f, readQuiet, sendQuiet, took, faults, fails, others, deaths

vars == <<q, pushed, s, again, f, readQuiet, sendQuiet, took, faults, fails, others, deaths>>
counts == <<faults, fails, others, deaths>>

TypeOK ==
  /\ q \in 0..1 /\ pushed \in BOOLEAN
  /\ s \in {"idle", "sending"} /\ again \in BOOLEAN
  /\ f \in {"asking", "held", "paused"}
  /\ readQuiet \in BOOLEAN /\ sendQuiet \in BOOLEAN /\ took \in BOOLEAN
  /\ (readQuiet => f # "paused") /\ (sendQuiet => s = "sending")
  /\ faults \in 0..1 /\ fails \in 0..1 /\ others \in 0..1 /\ deaths \in 0..1

Init ==
  /\ q = 0 /\ pushed = FALSE
  /\ s = "idle" /\ again = FALSE
  /\ f = "asking"
  /\ readQuiet = FALSE /\ sendQuiet = FALSE /\ took = FALSE
  /\ faults = 0 /\ fails = 0 /\ others = 0 /\ deaths = 0

Hear ==
  /\ q' = IF took THEN 0 ELSE q
  /\ IF q' = 1
     THEN IF s = "idle" THEN s' = "sending" /\ UNCHANGED again ELSE again' = TRUE /\ UNCHANGED s
     ELSE UNCHANGED <<s, again>>

Pause ==
  /\ f' = "paused"
  /\ readQuiet' = FALSE

LoseSend ==
  /\ sendQuiet' = FALSE
  /\ IF again
     THEN again' = FALSE /\ s' = (IF q = 1 THEN "sending" ELSE "idle") /\ UNCHANGED <<f, readQuiet>>
     ELSE s' = "idle" /\ Pause /\ UNCHANGED again

Push ==
  /\ ~pushed
  /\ pushed' = TRUE /\ q' = 1 /\ s' = "sending"
  /\ UNCHANGED <<again, f, readQuiet, sendQuiet, took, counts>>

Answer ==
  /\ f = "asking" /\ ~readQuiet
  /\ f' = "held"
  /\ Hear
  /\ UNCHANGED <<pushed, readQuiet, sendQuiet, took, counts>>

Over ==
  /\ f = "held" /\ ~readQuiet
  /\ Hear
  /\ UNCHANGED <<pushed, f, readQuiet, sendQuiet, took, counts>>

Other ==
  /\ others = 0
  /\ others' = 1
  /\ IF f = "held" /\ ~readQuiet THEN Hear ELSE UNCHANGED <<q, s, again>>
  /\ UNCHANGED <<pushed, f, readQuiet, sendQuiet, took, faults, fails, deaths>>

Refuse ==
  /\ faults = 0 /\ f \in {"asking", "held"} /\ ~readQuiet
  /\ faults' = 1 /\ Pause
  /\ UNCHANGED <<q, pushed, s, again, sendQuiet, took, fails, others, deaths>>

Lose ==
  /\ faults = 0 /\ f \in {"asking", "held"} /\ ~readQuiet
  /\ faults' = 1 /\ Pause
  /\ UNCHANGED <<q, pushed, s, again, sendQuiet, took, fails, others, deaths>>

Resume ==
  /\ f = "paused"
  /\ f' = "asking"
  /\ UNCHANGED <<q, pushed, s, again, readQuiet, sendQuiet, took, counts>>

Taken ==
  /\ s = "sending" /\ ~sendQuiet
  /\ q' = 0 /\ s' = "idle" /\ again' = FALSE /\ took' = TRUE
  /\ UNCHANGED <<pushed, f, readQuiet, sendQuiet, counts>>

Failed ==
  /\ s = "sending" /\ ~sendQuiet /\ fails = 0
  /\ fails' = 1
  /\ LoseSend
  /\ UNCHANGED <<q, pushed, took, faults, others, deaths>>

Die ==
  /\ deaths = 0 /\ (f # "paused" \/ s = "sending")
  /\ deaths' = 1
  /\ readQuiet' = (f # "paused") /\ sendQuiet' = (s = "sending")
  /\ UNCHANGED <<q, pushed, s, again, f, faults, fails, others>>

DieUnheard == Die /\ UNCHANGED took

DieTaken == Die /\ s = "sending" /\ ~took /\ took' = TRUE

GiveUpRead ==
  /\ readQuiet
  /\ Pause
  /\ UNCHANGED <<q, pushed, s, again, sendQuiet, took, counts>>

GiveUpSend ==
  /\ sendQuiet
  /\ LoseSend
  /\ UNCHANGED <<q, pushed, took, counts>>

Next ==
  \/ Push \/ Answer \/ Over \/ Other \/ Refuse \/ Lose \/ Resume \/ Taken \/ Failed
  \/ DieUnheard \/ DieTaken \/ GiveUpRead \/ GiveUpSend

Spec ==
  /\ Init /\ [][Next]_vars
  /\ WF_vars(Answer) /\ WF_vars(Resume) /\ WF_vars(Taken) /\ WF_vars(GiveUpRead) /\ WF_vars(GiveUpSend)

KeptEditIsTaken == (q = 1) ~> (q = 0)

QuietReadEnds == readQuiet ~> ~readQuiet
====

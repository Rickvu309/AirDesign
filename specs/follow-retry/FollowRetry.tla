---- MODULE FollowRetry ----
\* A tab keeps a person's edit on the device until the server takes it. Nothing on the device keeps a timer of its
\* own: the follow loop (followDoom in packages/live/src/doom-follow.ts) is the clock that sends a kept edit again.
\* The person pushes one edit (Push), which starts a send (sync in packages/live/src/doom-deck.ts). A send that
\* fails wakes the follow loop (following.wake), and a read the follow loop answers calls the send again (send).
\* f is the follow loop: "asking" while a read the server answers at once is on its way, "held" while a read the
\* server holds until the deck changes is on its way, and "paused" while it waits out a refusal or a lost read
\* (backoff). Its first read is never held; each read after an answer is held.
\* s is the send: "idle" or "sending", and again says the follow loop asked for another send while one ran (wanted).
\* q says the edit is kept on the device and not yet taken.
\* faults, fails and others count the faults the world may make: a refused or lost read, a lost send, and another
\* tab's edit that answers a held read. None of them is fair, so the edit must be taken without them.
\* Out of scope: a refusal that halts the send, a cursor refusal's resync, a fold the tab cannot apply, the
\* selection a held read carries, and more than one edit, which the queue sends in order (read-base).
EXTENDS Integers

VARIABLES q, pushed, s, again, f, faults, fails, others

vars == <<q, pushed, s, again, f, faults, fails, others>>

TypeOK ==
  /\ q \in 0..1 /\ pushed \in BOOLEAN
  /\ s \in {"idle", "sending"} /\ again \in BOOLEAN
  /\ f \in {"asking", "held", "paused"}
  /\ faults \in 0..1 /\ fails \in 0..1 /\ others \in 0..1

Init ==
  /\ q = 0 /\ pushed = FALSE
  /\ s = "idle" /\ again = FALSE
  /\ f = "asking"
  /\ faults = 0 /\ fails = 0 /\ others = 0

Send ==
  IF q = 1
  THEN IF s = "idle" THEN s' = "sending" /\ UNCHANGED again ELSE again' = TRUE /\ UNCHANGED s
  ELSE UNCHANGED <<s, again>>

Push ==
  /\ ~pushed
  /\ pushed' = TRUE /\ q' = 1 /\ s' = "sending"
  /\ UNCHANGED <<again, f, faults, fails, others>>

Answer ==
  /\ f = "asking"
  /\ f' = "held"
  /\ Send
  /\ UNCHANGED <<q, pushed, faults, fails, others>>

Other ==
  /\ others = 0
  /\ others' = 1
  /\ IF f = "held" THEN Send ELSE UNCHANGED <<s, again>>
  /\ UNCHANGED <<q, pushed, f, faults, fails>>

Refuse ==
  /\ faults = 0 /\ f \in {"asking", "held"}
  /\ faults' = 1 /\ f' = "paused"
  /\ UNCHANGED <<q, pushed, s, again, fails, others>>

Lose ==
  /\ faults = 0 /\ f \in {"asking", "held"}
  /\ faults' = 1 /\ f' = "paused"
  /\ UNCHANGED <<q, pushed, s, again, fails, others>>

Resume ==
  /\ f = "paused"
  /\ f' = "asking"
  /\ UNCHANGED <<q, pushed, s, again, faults, fails, others>>

Taken ==
  /\ s = "sending"
  /\ q' = 0 /\ s' = "idle" /\ again' = FALSE
  /\ UNCHANGED <<pushed, f, faults, fails, others>>

Failed ==
  /\ s = "sending" /\ fails = 0
  /\ fails' = 1
  /\ IF again
     THEN again' = FALSE /\ UNCHANGED <<s, f>>
     ELSE /\ s' = "idle" /\ UNCHANGED again
          /\ f' = IF f \in {"asking", "held"} THEN "paused" ELSE f
  /\ UNCHANGED <<q, pushed, faults, others>>

Next == Push \/ Answer \/ Other \/ Refuse \/ Lose \/ Resume \/ Taken \/ Failed

Spec == Init /\ [][Next]_vars /\ WF_vars(Answer) /\ WF_vars(Resume) /\ WF_vars(Taken)

KeptEditIsTaken == (q = 1) ~> (q = 0)
====

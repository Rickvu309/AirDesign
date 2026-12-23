Show why a lock with a time limit does not stop two programs from writing over each other, and the small change that does. Show both cases.

- There are four parts: client 1, client 2, the lock service and the storage.
- Client 1 gets the lock for a limited time. Then a long garbage collection pause stops the whole program, and the lock runs out while it is paused.
- Client 2 asks for the lock, gets it, and writes to the storage. That write is fine.
- Client 1 wakes up. It does not know that its time is over, so it writes too, and the data is corrupted.
- The change: with every lock the lock service also hands out a number, and the number always goes up. Client 1 gets 33 and client 2 gets 34. Each write carries its number.
- The storage remembers that it has already seen 34, so it rejects the late write that carries 33.

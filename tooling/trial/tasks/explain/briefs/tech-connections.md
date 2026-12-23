Compare three ways for a browser to make the same three requests to a server, and make it clear why each way is quicker than the one before.

- Short-lived connections: open a connection, send one request, get the answer, close the connection. Do all of that again for the second request, and again for the third.
- One lasting connection: open once, then send a request, wait for its answer, send the next one, and so on. Close after the third answer. It saves opening and closing two more times.
- Pipelining: open once, then send all three requests right after each other without waiting. The server works through them in order and the three answers come back one after another. It saves the waiting between requests too.

The server needs the same amount of work for each request in all three cases. Only the opening, the closing and the waiting change.

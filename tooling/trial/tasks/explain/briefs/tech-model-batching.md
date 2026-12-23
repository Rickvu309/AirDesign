Show why a language model server wastes its chip when it waits for a whole batch to finish, and what changes when it does not wait.

The server has four places and handles four requests at once, one token for each request at every step. Requests have different lengths. Over eight steps:

- Request 1 has a prompt of three tokens, then writes two tokens and ends at step 6.
- Request 2 has a prompt of two tokens, then writes five tokens and ends at step 8.
- Request 3 has a prompt of three tokens, then writes one token and ends at step 5.
- Request 4 has a prompt of four tokens, then writes two tokens and ends at step 7.

The old way: a place that has finished stays empty until request 2, the longest one, ends at step 8. Only then can the next batch start.

The new way: a waiting request takes the place at the very next step. Request 5 takes over from request 3 at step 6, request 6 from request 1 at step 7, and request 7 from request 4 at step 8, so no place stands empty.

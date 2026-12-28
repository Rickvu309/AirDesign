# A film keeps a sound or a video only after the server has read the stored bytes

`uploadFilmFile` in `apps/api/src/doom/film-media.ts` signs an address and lists the object's key in `deck.original_delete`, marked `arriving`, 90 minutes ahead, which is longer than the slowest upload a server allows. The key has a random part, new each time somebody asks, so no two uploads share an object: one that turns out wrong takes no other with it, and bytes sent later never stand under a name that was checked before. One person holds at most `filmRoom.tries` keys for one file, which count as one file on the way; the next ask is refused as `waiting`, because an address that was handed out can still be used and no upload under way may be let go. `keepFilmFile` looks for the person's keys before it looks for the kept file, so when another tab keeps the file in between, this tab finds it kept, and it looks once more before it says that the file is missing. It tries the keys from the newest and passes over one with no bytes yet. Once the file is kept, by anyone, it lets go of the rest of the person's keys for it, and leaves their time alone, so the sweep still finds an upload that ends later. It reads the stored object in parts, asks `readFilmFile` (`packages/doom/src/media/film-file.ts`) what it is, checks that its hash is its name, then takes the key off that list and adds the `deck.media` row in one statement, holding the film's row so a film deleted meanwhile keeps nothing. A file that fails, or that nobody asks to keep, has no row, counts toward no account, and the sweep removes it.

`drainOriginals` leaves an `arriving` key alone until it expires and looks again once it holds the row. A key that failed keeps its time too, because its address can still take bytes. Deleting an account clears the mark, so its files go at once. A kept file whose bytes are gone is signed for again.

What a film takes, and why nothing else:

- Sound: MP3, WAV, Ogg (Opus or Vorbis) and M4A (AAC), up to 25 MB and ten minutes. ALAC, FLAC and compressed WAV do not play in every browser.
- Video: MP4 or QuickTime holding H.264, up to 200 MB, one minute and 3840 by 2160. HEVC, the default of many phones, does not play in every browser. A file recorded in pieces (`mvex`) says no length, so it is refused as `type`, and so is one with more than 100 boxes side by side, which would hold the server's one thread.
- One film holds 1 GB of sound and video, apart from the 70 MB its pictures have. A person has at most 20 files on the way at once.

`deck.media.film` holds what the file is. Code that paints pictures never loads such a row (`heldPicture` in `apps/api/src/doom/media.ts`), so a 200 MB video is not read into memory as a picture. A viewer reads a film's file only while a value of the film names it (`viewer-pictures.rule.md`).

`apps/api/src/film-media.test.ts`, `apps/api/src/film-uploads.test.ts` and `packages/doom/src/tests/film-file.test.ts` hold it.

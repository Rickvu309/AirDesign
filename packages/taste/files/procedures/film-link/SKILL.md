---
name: film-link
description: "Run when the person gives a link to their app or its site, or has no screenshots yet: reading the site's words and look, and getting its real screens."
---

# From a link to real screens

**The link tells you what the app is, in its maker's own words, and how it looks. The film still needs its real screens.** Get both before you think about ideas.

## Read the page

```js
photos({ page: "https://example.com", count: 12 })
```

- `site.words` is what the page says, in order. The headline and the button are the maker's own line: a film that uses them sounds like the app. Copy words exactly or leave them out.
- `site.fonts` and `site.colors` are the app's look. Use `font` where AirDesign has the typeface. For another, `fonts({ query })` finds one like it.
- `site.logo` is an image address for the name at the end.
- `site.twoLooks` means the site may have a light and a dark look, and you got one. Look at the page or its pictures, and keep to one look for the whole film.
- `photos` often holds real screens of the app. Look at the sheet for them first.

What the site says about its customers and its numbers is the maker's to say. Use it only as it is written, and only when the person's message is about it.

## Get the screens

Take the first of these that works:

1. **The page shows them.** Place the picture and take it apart with `split`.
2. **You can open a browser yourself.** Open the page the person gave you, wait until it stands still, and close what covers it, such as a cookie notice. Take sharp pictures at double size: a wide one, 1440 by 900, and one as a phone, 390 by 844. Take the part that shows the app also alone, and once more after it has done its thing, when you can press it on the open page. Send the files with `uploadLink()`, place them, and `split` them. Copy the words out of the page itself and give them to `split` in `words`: then every word is right.
3. **You have no browser.** Ask once, in one line, and name the screens that would help, in the app's own words: "Can you send me two screenshots, the order list just before you press Pack, and the slip that comes out? A ten second screen recording works too." Don't wait for them: make the film from the person's words in the same reply, with no app screen in it, and put the real ones in when they come.

**The link doesn't open:** say so in your first line, "I couldn't open your link, so I'm starting from your words.", ask as in 3, and go on in the same reply.

Open only the pages the person asked for. Never sign in, sign up, pay or send anything there. When the app stands behind a sign-in, ask as in 3, or use a window that the person has opened for you.

**No real screen, no film of one.** Never draw a screen that you have not seen.

A real page can show real people. Hide their details first, as step 2 of `film-quick` says.

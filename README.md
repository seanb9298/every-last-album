# Every Last Album

A one-page website that turns Exportify files into a list of someone's Spotify library that they can sort, filter, rank and export. It runs entirely in the visitor's browser.

## Putting it online

1. Make this repository public: **Settings**, then **General**. Under **Danger Zone**, choose **Change visibility**. GitHub's free plan only hosts sites from public repositories.
2. Turn on hosting: **Settings**, then **Pages**. Under **Build and deployment**, set **Source** to **Deploy from a branch**, the branch to **main** and the folder to **/docs**, then **Save**.
3. Wait for the address to appear at the top of the **Pages** screen.

Everything in this repository becomes visible to everyone once it's public, including its history.

## What's here

- `docs/` is what goes online: `index.html` (the whole site) and the font's license.
- `src/` holds the parts. After a change, run `node build.js` to remake `docs/index.html`.
- `node tests/engine.js` checks the ranking parts that need no page, and `node tests/artists.js` checks how top artists are worked out.
- In `src/`, `types.js` reads the list of types, `look.js` is the lookup on MusicBrainz and Deezer and adding music by name, `move.js` is moving something in the ranking by hand, `sort.js` does the sorting behind the ranking and knows nothing about the page, `rank.js` is the ranking itself, `artists.js` works out the top artists from it (`commas.txt` holds artist names with a comma in them, from MusicBrainz's CC0 data), `extras.js` is the chart, the pick and comparing with a friend, and `boot.js` is the sealed Deezer frame.
- `tests/` checks the built page in Chromium with made-up files:

      npm i playwright @sparticuz/chromium jszip
      mkdir -p fake/unzipped shots
      NODE_PATH=node_modules node tests/make-made-up-files.js fake
      unzip -q fake/all.zip -d fake/unzipped
      node tests/test.js fake shots

  `ONLY=duplicates` in front runs one test.

## How ranking sorts

Each item first gets a feeling, then items are compared only within it, up to six at a time. Every answer counts as all the pairs in it. The next question is the group of items that look most alike and whose order can't be worked out yet, so nothing is asked twice. With made-up tastes it finds the exact order of 50 items in about 165 taps, 200 in about 950 and 500 in about 2,900, feelings included.

A later group is ordered on its own, then its middle, upper and lower items are placed in the main list by halving, and the rest go in between by estimate.

## Hidden from search for now

The page asks search engines not to list it, with one marked line near the top of `src/index.html`. To let people find it, delete that line, run `node build.js` and push.

## The list of types

Exportify gives a type (album, EP, single) only for saved albums. `docs/types/` fills in many of the others within seconds. It's made from MusicBrainz's core database, which is free for anyone to use (CC0), as exported on **December 16, 2026**. It's about 24 MB and holds no titles, only a number for each "title and artist" and for each Spotify album address MusicBrainz knows, with the type.

To make a newer one, follow the three steps at the top of `tools/make-types.js`. It needs about 8 GB for the download, 6 GB for the tables and 6 GB of memory. Pages that are already open keep working, and each visitor's page uses the new list the next time it's opened.

## Privacy

The page's security policy blocks it from sending data anywhere. Everything it keeps stays in the browser's own storage, under the name `every-last-album`. The only outside requests are:

- cover images from i.scdn.co (Spotify), and from the Cover Art Archive (coverartarchive.org, which sends the browser on to archive.org) for music added by name. A visitor can turn covers off. Charts are drawn from the same images in the browser.
- the list of types in `docs/types/`, from the site's own address. The browser always gets the whole list and looks things up in it by itself, so the request says nothing about a library.
- questions to musicbrainz.org, only when the visitor presses **Find missing types** for what the list doesn't have, or searches in **Add music**. At most one a second, shared between tabs, and later again when it's busy. Titles, types and dates there are free for anyone to keep (CC0), so what it finds is saved.
- searches on api.deezer.com, only when the visitor presses **Ask Deezer**, and only about what MusicBrainz didn't know. Deezer's terms allow showing its data without charge, with its logo, so the logo stands beside the button and the results, and nothing from Deezer goes into storage, the backup or the CSV. Deezer answers with a script, so that runs in a sealed frame that can't reach the page or its storage (`src/boot.js`).

The font is Archivo, under the SIL Open Font License. Every Last Album isn't made by or connected to Spotify, Exportify, MusicBrainz or Deezer.

# Speed tests

How fast the app is with three years of photos (SPEC-007 NFR-701, AT-720; plan §9). Run by hand on the development
computer, not in CI. Home was measured in T7-206, and is measured again in T7-404 (comments and reactions). The timeline
is measured after the first release (T7-601 … T7-603).

## Needs

- Docker, Git Bash, Node 24, the frontend's packages (`npm ci` in `src/frontend`) and its Chromium
  (`npx playwright install chromium`).
- At least 5 GB of free disk, which the script checks.

## Run

```sh
tests/speed/run.sh up                       # the production image of the current commit, with invented data
tests/speed/run.sh measure check            # sampled photos open; the network limit is what it says
tests/speed/run.sh measure open             # five openings of Home, about half a minute
tests/speed/run.sh measure scroll           # five times 500 posts, several minutes
tests/speed/run.sh measure open --page timeline     # five openings of the timeline
tests/speed/run.sh measure scroll --page timeline   # five times three years, about 40 minutes
tests/speed/run.sh app                      # the same data, with the image of the current commit
tests/speed/run.sh down                     # removes its containers, volumes and image, and nothing else
```

The first `up` can take a quarter of an hour, mostly to build the image.

To compare two versions, tag the first image, for example `docker tag family-memories:speed family-memories:before`,
and go back to it with `run.sh app family-memories:before`. Remove your own tag afterwards. `app` does not migrate the
database.

**Before a result that counts:** commit the app, plug the computer in, close heavy programs and stop every other
container. Otherwise the measurement says `NOT A FINAL RESULT` and why.

For a quick trial while changing the scripts: `measure open --runs 1`, `measure scroll --runs 1 --posts 50`.

## The data

50 people (two without access), 5,000 posts over three years and 30,000 photos, all invented. `make-photos.mjs` draws
24 pictures and uploads them, so the app renders them itself; `data.sql` and `link-photos.pl` then give 30,000 photos
those files. The newest post is always from yesterday at 21:00 in Vietnam and has 3 photos, so the first screens are the
same whenever `up` runs.

| Rendition | Size | Drawn |
|---|---|---|
| large | about 500 kB | the same |
| middle | 200 kB | about 72 kB, filled up with bytes that no browser reads |
| small | 30 kB | about 12 kB, filled up in the same way |

These sizes are assumptions, not measurements of real photos: `check-photo` in the image prints them for a photo of
yours. Keep real photos out of this folder.

## Conditions

A phone of 360 × 740 px at scale 3, an empty cache, 10 Mbit/s and a processor four times slower. The app has the memory
limit of the home server.

## Numbers

| Name | Meaning | Limit |
|---|---|---|
| first paint | Something is on the screen | |
| script, posts | The JavaScript, and the list of posts, have arrived | |
| first card | The first post is on the page, its photos maybe not | |
| **its photos** | The whole first post, with its photos decoded | **2,000 ms** |
| **photos on the screen** | Timeline: every photo on the first screen, decoded | **2,000 ms** |
| **longest gap** | The longest time between two frames while scrolling through 500 posts, or through all three years of the timeline | **200 ms** |
| waited at the end | The finger was at the end of the list, before the next posts came | |

Only the posts near the screen are in the page (DEC-712), so `measure scroll` counts the places of the posts. It fails if
an empty place is seen on the screen: a page that shows nothing would look fast. In the timeline, that is any part of the
list without a row. A grey tile whose photo is still loading is not empty.

For the timeline, `measure scroll` also reports, without a limit: how many of the tiles seen were still grey, how long the
photos take after the scrolling stops, the longest gap in leaps of 20,000 px, and the memory of the page process after
each year. Scrolling passes about 80 photos a second, twice what 10 Mbit/s can carry, so many tiles stay grey.

The slowest of five runs counts. The first post's photos start just below a phone's first screen, because the composer
fills it; waiting only for what is visible would not wait for any photo.

## Is the measurement right?

- `measure check` times the download of a photo against 10 Mbit/s.
- `measure open --delay-photos 1000` must be about a second slower.
- `measure scroll --block 300` must report a gap of at least 300 ms.

## What it does not show

- The home server has another computer, and Cloudflare is in front of it: HTTP/2 and distance are missing.
  Here the browser loads over HTTP/1.1, so the next posts wait behind photos.
- `--latency 40` adds the delay of a mobile network, and `--mbit 100` a faster connection, for information only.
- **The pauses are partly the tool's own.** Limiting the connection uses the part of DevTools that watches the network,
  which makes it costly for the browser to clean up photos. In trials, the longest gap was about twice as long with it.
  T7-601 changes that.
- The photos share 96 files, which the computer keeps in memory.
- Scrolling is done by a wheel, because a touch gesture does not move a headless page.

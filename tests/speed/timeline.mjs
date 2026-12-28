// The timeline: the photos of the first screen, and scrolling through three years (SPEC-007 T7-303).
import { execFile } from 'node:child_process';
import process from 'node:process';
import { promisify } from 'node:util';

import {
  base,
  blockPage,
  expectNoProblems,
  openPhone,
  readArrivals,
  recordFrames,
  scrollBy,
  sleep,
  summarize,
} from './phone.mjs';

const run = promisify(execFile);
// Fewer would mean that the page was looked at too early: three rows of three are the least a phone shows
const LEAST_FIRST_PHOTOS = 9;
const MEMORY_EVERY_MS = 20_000;
// Far enough that no row that was in the page stays in it
const LEAP_PX = 20_000;
const LEAPS = 10;

/** Every post of data.sql: three years. */
export const posts = 5000;
export const openTarget = 'first screen of photos';

/** Runs in the page before its scripts. Complete means every photo that can be seen, not only one of them. */
function watchFirstScreen() {
  const marks = (window.speedMarks = { photos: null, photoCount: 0 });
  const look = () => {
    const tiles = [...document.querySelectorAll('[data-row-key] li')].filter(
      (tile) => {
        const { top, bottom } = tile.getBoundingClientRect();
        return bottom > 0 && top < innerHeight;
      },
    );
    const images = tiles.map((tile) => tile.querySelector('img'));
    const isLoaded = images.every(
      (image) => image !== null && image.complete && image.naturalWidth > 0,
    );
    if (images.length > 0 && isLoaded) {
      marks.photoCount = images.length;
      Promise.all(images.map((image) => image.decode())).then(() =>
        // Two frames later, what was ready is on the screen
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            marks.photos = performance.now();
          }),
        ),
      );
      return;
    }

    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/** Runs in the page. The rows near the screen lie one below the other; anything else on the screen is empty. */
function describePage() {
  const rows = document.querySelector('[data-row-key]').parentElement;
  window.speedLoadedPosts ??= 0;
  window.speedPage = {
    countPosts: () => window.speedLoadedPosts,
    isAnyPlaceEmpty: () => {
      const list = rows.getBoundingClientRect();
      let covered = Math.max(0, list.top);
      const end = Math.min(innerHeight, list.bottom);
      const places = [...rows.querySelectorAll('[data-row-key]')]
        .map((row) => row.getBoundingClientRect())
        .filter(({ top, bottom }) => bottom > 0 && top < innerHeight)
        .sort((one, other) => one.top - other.top);
      for (const { top, bottom } of places) {
        if (top > covered + 2) {
          return true;
        }

        covered = Math.max(covered, bottom);
      }
      return covered < end - 2;
    },
    countPhotos: () => {
      const tiles = [...rows.querySelectorAll('li')].filter((tile) => {
        const { top, bottom } = tile.getBoundingClientRect();
        return bottom > 0 && top < innerHeight;
      });
      return {
        all: tiles.length,
        loaded: tiles.filter((tile) => {
          const image = tile.querySelector('img');
          return image !== null && image.complete && image.naturalWidth > 0;
        }).length,
      };
    },
  };
}

export async function open(browser, conditions) {
  // A photo that left the page before it had loaded is not loaded any more
  const phone = await openPhone(browser, {
    ...conditions,
    mayCancelPhotos: true,
  });
  phone.list = { posts: 0, isComplete: false };
  phone.page.on('response', async (response) => {
    if (new URL(response.url()).pathname === '/api/timeline') {
      const part = await response.json().catch(() => null);
      if (part !== null) {
        phone.list.posts += part.posts.length;
        phone.list.isComplete = part.next === null;
      }
    }
  });
  await phone.page.addInitScript(watchFirstScreen);
  await phone.page.goto(`${base}/timeline`);
  await phone.page.waitForFunction(
    () => window.speedMarks.photos !== null,
    null,
    { timeout: 60_000 },
  );
  return phone;
}

export async function measureOpening(browser, conditions) {
  const phone = await open(browser, conditions);
  const { photoRequests } = phone.counts;
  const arrivals = await readArrivals(phone.page);
  expectNoProblems(phone);
  await phone.context.close();
  if (arrivals.photoCount < LEAST_FIRST_PHOTOS) {
    throw new Error(`The first screen shows ${arrivals.photoCount} photos`);
  }

  return { ...arrivals, photoRequests };
}

export function describeOpening(result) {
  return (
    `first paint ${result.firstPaint} ms, script ${result.arrived.script} ms, ` +
    `posts ${result.arrived['/api/timeline']} ms, ` +
    `${result.photoCount} photos on the screen ${result.photos} ms ` +
    `(${result.photoRequests} asked for)`
  );
}

/** The memory of the largest page process and of the graphics process, in MB. */
async function readMemory(browserCdp) {
  const { processInfo } = await browserCdp.send('SystemInfo.getProcessInfo');
  const sizeOf = async (id) => {
    if (process.platform !== 'win32') {
      const { stdout } = await run('ps', ['-o', 'rss=', '-p', String(id)]);
      return Number(stdout) / 1024;
    }

    const { stdout } = await run('tasklist', [
      ...['/FI', `PID eq ${id}`],
      ...['/FO', 'CSV', '/NH'],
    ]);
    // "chrome.exe","1234","Console","1","123,456 K", with the separators of the computer's language
    const last = stdout.trim().split('","').at(-1) ?? '';
    return Number(last.replace(/\D/g, '')) / 1024;
  };
  const largest = async (type) => {
    const sizes = await Promise.all(
      processInfo
        .filter((each) => each.type === type)
        .map((each) => sizeOf(each.id)),
    );
    return Math.round(Math.max(0, ...sizes));
  };
  return { page: await largest('renderer'), graphics: await largest('GPU') };
}

async function waitForPhotosOnScreen(page) {
  const from = Date.now();
  await page.waitForFunction(
    () => {
      const { all, loaded } = window.speedPage.countPhotos();
      return all > 0 && loaded === all;
    },
    null,
    { timeout: 60_000, polling: 50 },
  );
  return Date.now() - from;
}

export async function measureScrolling(
  browser,
  conditions,
  { wantedPosts, speed, block, limit },
) {
  const phone = await open(browser, conditions);
  const { page } = phone;
  const browserCdp = await browser.newBrowserCDPSession();
  await page.evaluate(describePage);
  await recordFrames(page, 500);
  const startedAt = Date.now();
  const memory = [{ posts: 0, ...(await readMemory(browserCdp)) }];
  let isOver = false;
  // Beside the scrolling, and not after each part of it, which would give the page a rest
  const watchMemory = (async () => {
    let next = Date.now() + MEMORY_EVERY_MS;
    while (isOver === false) {
      if (Date.now() >= next) {
        next += MEMORY_EVERY_MS;
        const loadedPosts = phone.list.posts;
        memory.push({ posts: loadedPosts, ...(await readMemory(browserCdp)) });
      }

      await sleep(250);
    }
  })();

  let waitingMs = 0;
  let gestures = 0;
  let place;
  for (;;) {
    const before = place;
    place = await page.evaluate((loadedPosts) => {
      window.speedLoadedPosts = loadedPosts;
      return {
        y: Math.round(scrollY),
        height: document.documentElement.scrollHeight,
        isAtEnd:
          scrollY + innerHeight >= document.documentElement.scrollHeight - 2,
      };
    }, phone.list.posts);
    const isAllLoaded =
      phone.list.isComplete || phone.list.posts >= wantedPosts;
    if (isAllLoaded && place.isAtEnd) {
      break;
    }

    if (place.isAtEnd) {
      const waitFrom = Date.now();
      await page.waitForFunction(
        (height) => document.documentElement.scrollHeight > height,
        place.height,
        { timeout: 120_000, polling: 100 },
      );
      waitingMs += Date.now() - waitFrom;
      place = undefined;
      continue;
    }

    if (before !== undefined && before.y === place.y) {
      throw new Error(`The page does not scroll at ${place.y} px`);
    }

    await scrollBy(phone, 2000, speed);
    gestures += 1;
    if (block > 0 && gestures === 3) {
      await blockPage(page, block);
    }

    // For a short trial, the end of the loaded posts keeps moving away
    if (
      wantedPosts < posts &&
      phone.list.posts >= wantedPosts &&
      phone.list.isComplete === false
    ) {
      break;
    }
  }

  const seconds = Math.round((Date.now() - startedAt) / 1000);
  const photosAfterStopMs = await waitForPhotosOnScreen(page);
  isOver = true;
  await watchMemory;
  memory.push({ posts: phone.list.posts, ...(await readMemory(browserCdp)) });
  const record = await page.evaluate(() => window.speedNextRecord());

  // Back up in leaps, as with a scroll bar: every row in the page is replaced at once
  for (let leap = 0; leap < LEAPS; leap += 1) {
    await page.evaluate((distance) => window.scrollBy(0, -distance), LEAP_PX);
    await waitForPhotosOnScreen(page);
  }
  const leaps = await page.evaluate(() => window.speedNextRecord());

  expectNoProblems(phone);
  await phone.context.close();
  return {
    posts: phone.list.posts,
    pixels: place.height,
    seconds,
    waitingSeconds: Math.round(waitingMs / 100) / 10,
    ...summarize(record, limit),
    photosAfterStopMs,
    leapWorstGap: Math.round(leaps.worst),
    leapEmptyLooks: leaps.emptyLooks,
    memory,
    photoRequests: phone.counts.photoRequests,
    cancelledPhotos: phone.counts.cancelledPhotos,
  };
}

export function describeScrolling(result) {
  const at = (loadedPosts) =>
    result.memory.find((each) => each.posts >= loadedPosts) ??
    result.memory.at(-1);
  const years = [1, 2, 3].map(
    (year) => `${at(Math.round((posts * year) / 3)).page}`,
  );
  return (
    `\n       ${result.greyShare} % of the tiles seen were still grey, photos ${result.photosAfterStopMs} ms after the ` +
    `stop, longest gap in leaps ${result.leapWorstGap} ms, page memory ${result.memory[0].page} MB at first and ` +
    `${years.join(', ')} MB after each year, ${result.cancelledPhotos} of ${result.photoRequests} photos cancelled`
  );
}

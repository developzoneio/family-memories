// Home: the first post with its photos, and scrolling through 500 posts (SPEC-007 T7-206).
import {
  base,
  blockPage,
  expectNoProblems,
  openPhone,
  readArrivals,
  recordFrames,
  scrollBy,
  summarize,
} from './phone.mjs';

// The newest post of data.sql has three photos
const FIRST_POST_PHOTOS = 3;

export const posts = 500;
export const openTarget = 'first post with its photos';

/** Runs in the page before its scripts. Times are from the opening of the address. */
function watchFirstPost() {
  const marks = (window.speedMarks = {
    card: null,
    photos: null,
    photoCount: 0,
  });
  // Two frames later, what was ready is on the screen
  const painted = (name) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        marks[name] = performance.now();
      }),
    );
  let isCardSeen = false;
  const look = () => {
    const article = document.querySelector('article');
    if (article !== null && isCardSeen === false) {
      isCardSeen = true;
      painted('card');
    }

    const images = [...(article?.querySelectorAll('img') ?? [])];
    const isLoaded = images.every(
      (image) => image.complete && image.naturalWidth > 0,
    );
    if (images.length > 0 && isLoaded) {
      marks.photoCount = images.length;
      Promise.all(images.map((image) => image.decode())).then(() =>
        painted('photos'),
      );
      return;
    }

    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}

/** Runs in the page. Every loaded post has a place in the list, but its content is there only near the screen. */
function describePage() {
  const places = document.querySelector('ul:has(> li > article)').children;
  const isOnScreen = (element) => {
    const { top, bottom } = element.getBoundingClientRect();
    return bottom > 0 && top < innerHeight;
  };
  window.speedPlaces = places;
  window.speedPage = {
    countPosts: () => places.length,
    isAnyPlaceEmpty: () =>
      [...places].some(
        (place) => place.firstElementChild === null && isOnScreen(place),
      ),
    countPhotos: () => {
      const images = [...document.querySelectorAll('article img')].filter(
        isOnScreen,
      );
      return {
        all: images.length,
        loaded: images.filter(({ complete }) => complete).length,
      };
    },
  };
}

export async function open(browser, conditions) {
  const phone = await openPhone(browser, conditions);
  await phone.page.addInitScript(watchFirstPost);
  await phone.page.goto(`${base}/`);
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
  const more = await phone.page.evaluate(() => ({
    card: Math.round(window.speedMarks.card),
    photoPixelsOnScreen: Math.round(
      Math.max(
        0,
        innerHeight -
          document.querySelector('article img').getBoundingClientRect().top,
      ),
    ),
  }));
  expectNoProblems(phone);
  await phone.context.close();
  if (arrivals.photoCount !== FIRST_POST_PHOTOS) {
    throw new Error(`The first post shows ${arrivals.photoCount} photos`);
  }

  return { ...arrivals, ...more, photoRequests };
}

export function describeOpening(result) {
  return (
    `first paint ${result.firstPaint} ms, script ${result.arrived.script} ms, ` +
    `posts ${result.arrived['/api/posts']} ms, first card ${result.card} ms, ` +
    `its photos ${result.photos} ms`
  );
}

export async function measureScrolling(
  browser,
  conditions,
  { wantedPosts, speed, block, limit },
) {
  const phone = await open(browser, conditions);
  const { page } = phone;
  await page.evaluate(describePage);
  await recordFrames(page, 100);
  const startedAt = Date.now();
  let waitingMs = 0;
  let gestures = 0;
  let place;
  for (;;) {
    const before = place;
    place = await page.evaluate((wanted) => {
      const places = window.speedPlaces;
      const lastWanted = places[wanted - 1];
      return {
        count: places.length,
        y: Math.round(scrollY),
        isPassed:
          lastWanted !== undefined &&
          lastWanted.getBoundingClientRect().top < innerHeight,
        isAtEnd:
          scrollY + innerHeight >= document.documentElement.scrollHeight - 2,
      };
    }, wantedPosts);
    if (place.isPassed) {
      break;
    }

    // The next part has not arrived: no frame is held up, so this is not a pause, but it is reported
    if (place.isAtEnd) {
      const waitFrom = Date.now();
      await page.waitForFunction(
        (count) => window.speedPlaces.length > count,
        place.count,
        { timeout: 120_000, polling: 100 },
      );
      waitingMs += Date.now() - waitFrom;
      // The same place as before is expected after a wait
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
  }

  const record = await page.evaluate(() => window.speedFrames);
  expectNoProblems(phone);
  await phone.context.close();
  return {
    posts: place.count,
    seconds: Math.round((Date.now() - startedAt) / 1000),
    waitingSeconds: Math.round(waitingMs / 100) / 10,
    ...summarize(record, limit),
    photoRequests: phone.counts.photoRequests,
  };
}

export function describeScrolling() {
  return '';
}

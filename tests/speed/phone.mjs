// The phone of the speed tests, with the limits of plan §9, and what it records in the page.
import { COOKIE, setting } from './shared.mjs';

// 10 Mbit/s and a four times slower processor (plan §9)
export const MBIT_PER_SECOND = 10;
const BYTES_PER_MBIT = 125_000;
export const BYTES_PER_SECOND = MBIT_PER_SECOND * BYTES_PER_MBIT;
const SLOWDOWN = 4;

export const base = setting('FM_SPEED_URL');
export const token = setting('FM_SPEED_TOKEN');

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * A phone with an empty cache; limited unless this is the warm-up. `mbit`, `latency` and `photoDelay` can be other
 * conditions than those of the plan. A photo that the page itself stops loading is a problem unless `mayCancelPhotos`.
 */
export async function openPhone(
  browser,
  {
    isLimited = true,
    mbit = MBIT_PER_SECOND,
    latency = 0,
    photoDelay = 0,
    mayCancelPhotos = false,
  },
) {
  const context = await browser.newContext({
    viewport: { width: 360, height: 740 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
  });
  await context.addCookies([
    {
      name: COOKIE,
      value: token,
      // A cookie with this name is accepted for https only; the browser still sends it to this computer over http
      url: base.replace('http:', 'https:'),
      secure: true,
      httpOnly: true,
      sameSite: 'Strict',
    },
  ]);
  const page = await context.newPage();
  const problems = [];
  const counts = { photoRequests: 0, cancelledPhotos: 0 };
  page.on('requestfailed', (request) => {
    const reason = request.failure()?.errorText;
    const isPhoto = request.url().includes('/api/photos/');
    if (mayCancelPhotos && isPhoto && reason === 'net::ERR_ABORTED') {
      counts.cancelledPhotos += 1;
    } else {
      problems.push(`${reason} ${request.url()}`);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      problems.push(`${response.status()} ${response.url()}`);
    }
  });
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('request', (request) => {
    if (request.url().includes('/api/photos/')) {
      counts.photoRequests += 1;
    }
  });
  if (photoDelay > 0 && isLimited) {
    await page.route('**/api/photos/*/*', async (route) => {
      await sleep(photoDelay);
      await route.continue();
    });
  }

  const cdp = await context.newCDPSession(page);
  if (isLimited) {
    await cdp.send('Network.enable');
    await cdp.send('Network.emulateNetworkConditions', {
      offline: false,
      latency,
      downloadThroughput: mbit * BYTES_PER_MBIT,
      uploadThroughput: mbit * BYTES_PER_MBIT,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  }

  return { context, page, cdp, problems, counts };
}

export function expectNoProblems({ problems }) {
  if (problems.length > 0) {
    throw new Error(`The page had problems:\n${problems.join('\n')}`);
  }
}

/** When each thing arrived, and how much had been sent when the first photos were complete (`speedMarks.photos`). */
export function readArrivals(page) {
  return page.evaluate(() => {
    const marks = window.speedMarks;
    const [navigation] = performance.getEntriesByType('navigation');
    const [paint] = performance.getEntriesByName('first-contentful-paint');
    const bytes = { document: navigation.transferSize };
    const arrived = {};
    for (const entry of performance.getEntriesByType('resource')) {
      const { pathname } = new URL(entry.name);
      let kind = 'other';
      if (pathname.startsWith('/api/photos/')) {
        kind = 'photos';
      } else if (pathname.startsWith('/api/')) {
        kind = 'api';
        // The first part only
        arrived[pathname] ??= Math.round(entry.responseEnd);
      } else if (pathname.endsWith('.js')) {
        kind = 'script';
        arrived.script = Math.round(entry.responseEnd);
      } else if (pathname.endsWith('.css')) {
        kind = 'style';
      } else if (pathname.endsWith('.woff2')) {
        kind = 'font';
      }

      // Only what had arrived when the first photos were complete
      if (entry.responseEnd <= marks.photos) {
        bytes[kind] = (bytes[kind] ?? 0) + entry.transferSize;
      }
    }

    return {
      firstPaint: Math.round(paint?.startTime ?? 0),
      photos: Math.round(marks.photos),
      photoCount: marks.photoCount,
      arrived,
      bytes,
    };
  });
}

/**
 * Records the time between frames, which is long when the page is busy, and looks at the screen ten times a second.
 * Before this, the page must have `window.speedPage`: how many posts are loaded, whether a place on the screen is
 * empty, and how many of the photos on the screen have loaded.
 */
export function recordFrames(page, bucket) {
  return page.evaluate((postsPerBucket) => {
    const view = window.speedPage;
    const newRecord = () => ({
      frames: 0,
      worst: 0,
      worstAt: 0,
      slow: [],
      longTasks: [],
      worstByBucket: [],
      looks: 0,
      emptyLooks: 0,
      tilesSeen: 0,
      tilesLoaded: 0,
    });
    window.speedFrames = newRecord();
    // A second part of the same run gets its own numbers
    window.speedNextRecord = () => {
      const before = window.speedFrames;
      window.speedFrames = newRecord();
      return before;
    };
    let last = performance.now();
    setInterval(() => {
      const record = window.speedFrames;
      const { all, loaded } = view.countPhotos();
      record.looks += 1;
      record.emptyLooks += view.isAnyPlaceEmpty() ? 1 : 0;
      record.tilesSeen += all;
      record.tilesLoaded += loaded;
    }, 100);
    const frame = () => {
      const record = window.speedFrames;
      const now = performance.now();
      const gap = now - last;
      last = now;
      record.frames += 1;
      const posts = view.countPosts();
      const part = Math.floor(posts / postsPerBucket);
      record.worstByBucket[part] = Math.max(
        record.worstByBucket[part] ?? 0,
        Math.round(gap),
      );
      if (gap > record.worst) {
        record.worst = gap;
        record.worstAt = posts;
      }

      if (gap > 100) {
        record.slow.push([Math.round(gap), posts]);
      }

      requestAnimationFrame(frame);
    };
    requestAnimationFrame(frame);
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        window.speedFrames.longTasks.push([
          Math.round(entry.duration),
          view.countPosts(),
        ]);
      }
    }).observe({ type: 'longtask' });
  }, bucket);
}

/** Scrolls as a finger does. */
export function scrollBy({ cdp }, distance, speed) {
  return cdp.send('Input.synthesizeScrollGesture', {
    x: 180,
    y: 600,
    yDistance: -distance,
    speed,
    // A wheel: the touch gesture does not move a headless page
    gestureSourceType: 'mouse',
    preventFling: true,
  });
}

/** Keeps the page busy on purpose, to prove that a pause shows in the numbers. */
export function blockPage(page, ms) {
  return page.evaluate((duration) => {
    const end = performance.now() + duration;
    while (performance.now() < end) {
      // Busy on purpose
    }
  }, ms);
}

/** The numbers of one part of a run, from the record of `recordFrames`. */
export function summarize(record, limit) {
  // A page that shows nothing would look fast
  if (record.emptyLooks > 0) {
    throw new Error(
      `An empty place was on the screen in ${record.emptyLooks} of ${record.looks} looks`,
    );
  }

  return {
    worstGap: Math.round(record.worst),
    worstAtPosts: record.worstAt,
    gapsOverLimit: record.slow.filter(([gap]) => gap > limit).length,
    gapsOver100: record.slow.length,
    longestTask: Math.max(0, ...record.longTasks.map(([ms]) => ms)),
    worstByBucket: record.worstByBucket,
    frames: record.frames,
    looks: record.looks,
    greyShare:
      record.tilesSeen === 0
        ? 0
        : Math.round(100 * (1 - record.tilesLoaded / record.tilesSeen)),
    slow: record.slow,
  };
}

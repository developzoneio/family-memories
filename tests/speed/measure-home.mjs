// Measures the speed of Home (SPEC-007 NFR-701, AT-720). Start it through run.sh; README.md explains the numbers.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

import { chromium, COOKIE, setting } from './shared.mjs';

// 10 Mbit/s and a four times slower processor (plan §9)
const BYTES_PER_SECOND = 1_250_000;
const SLOWDOWN = 4;
const FIRST_POSTS_LIMIT_MS = 2000;
const PAUSE_LIMIT_MS = 200;
const FINAL_RUNS = 5;
const FINAL_POSTS = 500;
// Above this share of the processor, something else is running
const BUSY_LIMIT = 0.15;
// The newest post of data.sql has three photos
const FIRST_POST_PHOTOS = 3;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    runs: { type: 'string', default: String(FINAL_RUNS) },
    posts: { type: 'string', default: String(FINAL_POSTS) },
    // Pixels per second of scrolling
    speed: { type: 'string', default: '3000' },
    // Delay of each request, as on a mobile network; for information only
    latency: { type: 'string', default: '0' },
    // The two proofs that a slow page shows in the numbers
    'delay-photos': { type: 'string', default: '0' },
    block: { type: 'string', default: '0' },
    out: { type: 'string', default: os.tmpdir() },
  },
});

const [mode] = positionals;
const runs = Number(values.runs);
const wantedPosts = Number(values.posts);
const speed = Number(values.speed);
const latency = Number(values.latency);
const photoDelay = Number(values['delay-photos']);
const block = Number(values.block);
const base = setting('FM_SPEED_URL');
const token = setting('FM_SPEED_TOKEN');

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const print = (text) => process.stdout.write(`${text}\n`);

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

/**
 * Runs in the page: records the time between frames, which is long when the page is busy, and looks for empty places on
 * the screen. Every loaded post has a place in the list, but its content is there only near the screen (DEC-712).
 */
function recordFrames() {
  const record = (window.speedFrames = {
    frames: 0,
    worst: 0,
    worstAt: 0,
    slow: [],
    longTasks: [],
    worstByHundred: [],
    looks: 0,
    emptyLooks: 0,
  });
  const places = document.querySelector('ul:has(> li > article)').children;
  window.speedPlaces = places;
  let last = performance.now();
  setInterval(() => {
    const isEmpty = [...places].some((place) => {
      const { top, bottom } = place.getBoundingClientRect();
      return (
        place.firstElementChild === null && bottom > 0 && top < innerHeight
      );
    });
    record.looks += 1;
    record.emptyLooks += isEmpty ? 1 : 0;
  }, 100);
  const frame = () => {
    const now = performance.now();
    const gap = now - last;
    last = now;
    record.frames += 1;
    const hundred = Math.floor(places.length / 100);
    record.worstByHundred[hundred] = Math.max(
      record.worstByHundred[hundred] ?? 0,
      Math.round(gap),
    );
    if (gap > record.worst) {
      record.worst = gap;
      record.worstAt = places.length;
    }

    if (gap > 100) {
      record.slow.push([Math.round(gap), places.length]);
    }

    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      record.longTasks.push([Math.round(entry.duration), places.length]);
    }
  }).observe({ type: 'longtask' });
}

/** A phone with an empty cache; limited unless this is the warm-up. */
async function openPhone(browser, isLimited) {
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
  const counts = { photoRequests: 0 };
  page.on('requestfailed', (request) =>
    problems.push(`${request.failure()?.errorText} ${request.url()}`),
  );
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
      downloadThroughput: BYTES_PER_SECOND,
      uploadThroughput: BYTES_PER_SECOND,
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: SLOWDOWN });
  }

  await page.addInitScript(watchFirstPost);
  return { context, page, cdp, problems, counts };
}

async function openHome(page) {
  await page.goto(`${base}/`);
  await page.waitForFunction(() => window.speedMarks.photos !== null, null, {
    timeout: 60_000,
  });
}

function expectNoProblems(problems) {
  if (problems.length > 0) {
    throw new Error(`The page had problems:\n${problems.join('\n')}`);
  }
}

async function measureOpening(browser) {
  const phone = await openPhone(browser, true);
  await openHome(phone.page);
  const { photoRequests } = phone.counts;
  const result = await phone.page.evaluate(() => {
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
        arrived[pathname] = Math.round(entry.responseEnd);
      } else if (pathname.endsWith('.js')) {
        kind = 'script';
        arrived.script = Math.round(entry.responseEnd);
      } else if (pathname.endsWith('.css')) {
        kind = 'style';
      } else if (pathname.endsWith('.woff2')) {
        kind = 'font';
      }

      // Only what had arrived when the first post was complete
      if (entry.responseEnd <= marks.photos) {
        bytes[kind] = (bytes[kind] ?? 0) + entry.transferSize;
      }
    }

    const image = document.querySelector('article img');
    return {
      firstPaint: Math.round(paint?.startTime ?? 0),
      card: Math.round(marks.card),
      photos: Math.round(marks.photos),
      photoCount: marks.photoCount,
      photoPixelsOnScreen: Math.round(
        Math.max(0, innerHeight - image.getBoundingClientRect().top),
      ),
      arrived,
      bytes,
    };
  });
  expectNoProblems(phone.problems);
  await phone.context.close();
  if (result.photoCount !== FIRST_POST_PHOTOS) {
    throw new Error(`The first post shows ${result.photoCount} photos`);
  }

  return { ...result, photoRequests };
}

async function measureScrolling(browser) {
  const phone = await openPhone(browser, true);
  const { page, cdp } = phone;
  await openHome(page);
  await page.evaluate(recordFrames);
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

    await cdp.send('Input.synthesizeScrollGesture', {
      x: 180,
      y: 600,
      yDistance: -2000,
      speed,
      // A wheel: the touch gesture does not move a headless page
      gestureSourceType: 'mouse',
      preventFling: true,
    });
    gestures += 1;
    if (block > 0 && gestures === 3) {
      await page.evaluate((ms) => {
        const end = performance.now() + ms;
        while (performance.now() < end) {
          // Busy on purpose
        }
      }, block);
    }
  }

  const record = await page.evaluate(() => window.speedFrames);
  expectNoProblems(phone.problems);
  await phone.context.close();
  // A page that shows nothing would look fast
  if (record.emptyLooks > 0) {
    throw new Error(
      `An empty place was on the screen in ${record.emptyLooks} of ${record.looks} looks`,
    );
  }

  return {
    posts: place.count,
    seconds: Math.round((Date.now() - startedAt) / 1000),
    waitingSeconds: Math.round(waitingMs / 100) / 10,
    worstGap: Math.round(record.worst),
    worstAtPosts: record.worstAt,
    gapsOverLimit: record.slow.filter(([gap]) => gap > PAUSE_LIMIT_MS).length,
    gapsOver100: record.slow.length,
    longestTask: Math.max(0, ...record.longTasks.map(([ms]) => ms)),
    worstByHundred: record.worstByHundred,
    frames: record.frames,
    looks: record.looks,
    photoRequests: phone.counts.photoRequests,
    slow: record.slow,
  };
}

/** Every sampled photo opens in all sizes, and the limit of the network is what it says. */
async function check(browser) {
  const sample = setting('FM_SPEED_SAMPLE').split(',');
  for (const id of sample) {
    for (const size of ['small', 'medium', 'large']) {
      const answer = await fetch(`${base}/api/photos/${id}/${size}`, {
        headers: { Cookie: `${COOKIE}=${token}` },
      });
      const type = answer.headers.get('content-type');
      await answer.arrayBuffer();
      if (answer.status !== 200 || type !== 'image/webp') {
        throw new Error(`Photo ${id} ${size}: ${answer.status} ${type}`);
      }
    }
  }

  print(`${sample.length} photos open in all sizes`);

  const phone = await openPhone(browser, true);
  // Not Home: its other photos start late and would share the network with this
  await phone.page.goto(`${base}/version.json`);
  // A photo: scripts are sent compressed, so their size is not what crosses the network
  const photo = `${base}/api/photos/${sample[0]}/large`;
  for (const count of [1, 2]) {
    const { ms, bytes } = await phone.page.evaluate(
      async ({ address, copies }) => {
        const start = performance.now();
        const bodies = await Promise.all(
          Array.from({ length: copies }, async () => {
            const answer = await fetch(address, { cache: 'no-store' });
            return answer.arrayBuffer();
          }),
        );
        return {
          ms: performance.now() - start,
          bytes: bodies.reduce((sum, body) => sum + body.byteLength, 0),
        };
      },
      { address: photo, copies: count },
    );
    const expected = (bytes / BYTES_PER_SECOND) * 1000;
    print(
      `${count} download(s), ${bytes} bytes: ${Math.round(ms)} ms; ` +
        `10 Mbit/s gives ${Math.round(expected)} ms`,
    );
    if (ms < expected * 0.9 || ms > expected * 1.5) {
      throw new Error('The network is not limited as expected');
    }
  }

  await phone.context.close();
}

async function busyShare() {
  const read = () =>
    os.cpus().reduce(
      (sum, { times }) => ({
        idle: sum.idle + times.idle,
        all:
          sum.all +
          times.user +
          times.nice +
          times.sys +
          times.idle +
          times.irq,
      }),
      { idle: 0, all: 0 },
    );
  const from = read();
  await sleep(3000);
  const to = read();
  return 1 - (to.idle - from.idle) / (to.all - from.all);
}

function otherContainers() {
  const list = execFileSync(
    'docker',
    ['ps', '--format', '{{.Label "com.docker.compose.project"}}\t{{.Names}}'],
    { encoding: 'utf8' },
  );
  return list
    .split('\n')
    .filter((line) => line !== '' && line.startsWith('fm-speed\t') === false)
    .map((line) => line.split('\t')[1]);
}

/** Why the numbers of this call may not be used as the result of the task. */
async function reasonsNotFinal() {
  const reasons = [];
  const others = otherContainers();
  if (others.length > 0) {
    reasons.push(`other containers run: ${others.join(', ')}`);
  }

  const busy = await busyShare();
  if (busy > BUSY_LIMIT) {
    reasons.push(`the processor is ${Math.round(busy * 100)} % busy`);
  }

  if (runs < FINAL_RUNS) {
    reasons.push(`fewer than ${FINAL_RUNS} runs`);
  }

  if (mode === 'scroll' && wantedPosts < FINAL_POSTS) {
    reasons.push(`fewer than ${FINAL_POSTS} posts`);
  }

  if (latency > 0 || photoDelay > 0 || block > 0) {
    reasons.push('other conditions than those of the plan');
  }

  return reasons;
}

if (['open', 'scroll', 'check'].includes(mode) === false) {
  throw new Error('The mode is check, open or scroll');
}

// The full browser in headless mode, which draws as the one on a screen does
const browser = await chromium.launch({ channel: 'chromium' });
if (mode === 'check') {
  await check(browser);
  await browser.close();
} else {
  const reasons = await reasonsNotFinal();
  // Of the image, which can be older than the files here
  const { commit } = await (await fetch(`${base}/version.json`)).json();
  // The real server always runs, so its first request after a start is not measured
  const warmUp = await openPhone(browser, false);
  await openHome(warmUp.page);
  const graphics = await warmUp.page.evaluate(() => {
    const context = document.createElement('canvas').getContext('webgl');
    const info = context?.getExtension('WEBGL_debug_renderer_info');
    return info ? context.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'none';
  });
  await warmUp.context.close();

  const results = [];
  for (let run = 1; run <= runs; run += 1) {
    const result =
      mode === 'open'
        ? await measureOpening(browser)
        : await measureScrolling(browser);
    results.push(result);
    if (mode === 'open') {
      print(
        `run ${run}: first paint ${result.firstPaint} ms, script ${result.arrived.script} ms, ` +
          `posts ${result.arrived['/api/posts']} ms, first card ${result.card} ms, ` +
          `its photos ${result.photos} ms`,
      );
    } else {
      print(
        `run ${run}: ${result.posts} posts in ${result.seconds} s, longest gap ${result.worstGap} ms ` +
          `at ${result.worstAtPosts} posts, ${result.gapsOverLimit} over ${PAUSE_LIMIT_MS} ms, ` +
          `${result.gapsOver100} over 100 ms, waited ${result.waitingSeconds} s at the end`,
      );
    }
  }

  const version = browser.version();
  await browser.close();

  // Again: something may have started meanwhile
  for (const other of otherContainers()) {
    if (reasons.join().includes(other) === false) {
      reasons.push(`another container started meanwhile: ${other}`);
    }
  }

  const slowest = Math.max(
    ...results.map((each) => (mode === 'open' ? each.photos : each.worstGap)),
  );
  const limit = mode === 'open' ? FIRST_POSTS_LIMIT_MS : PAUSE_LIMIT_MS;
  const what = mode === 'open' ? 'first post with its photos' : 'longest gap';
  print(
    `\nCommit ${commit.slice(0, 7)}, slowest of ${runs}: ${what} ${slowest} ms, limit ${limit} ms: ` +
      `${slowest <= limit ? 'MET' : 'MISSED'}`,
  );
  if (reasons.length > 0) {
    print(`NOT A FINAL RESULT: ${reasons.join('; ')}`);
  }

  const folder = path.join(values.out, 'fm-speed-results');
  mkdirSync(folder, { recursive: true });
  const file = path.join(folder, `${mode}-${Date.now()}.json`);
  const report = {
    mode,
    at: new Date().toISOString(),
    commit,
    computer: `${os.cpus()[0].model.trim()}, ${os.cpus().length} threads`,
    browser: version,
    graphics,
    conditions: { runs, wantedPosts, speed, latency, photoDelay, block },
    slowest,
    limit,
    notFinalBecause: reasons,
    results,
  };
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  print(`Details: ${file}`);
}

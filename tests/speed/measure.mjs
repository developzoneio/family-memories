// Measures how fast a page is (SPEC-007 NFR-701, AT-720). Start it through run.sh; README.md explains the numbers.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

import * as home from './home.mjs';
import {
  base,
  BYTES_PER_SECOND,
  MBIT_PER_SECOND,
  openPhone,
  sleep,
  token,
} from './phone.mjs';
import { chromium, COOKIE, setting } from './shared.mjs';
import * as timeline from './timeline.mjs';

const PAGES = { home, timeline };
const FIRST_PHOTOS_LIMIT_MS = 2000;
const PAUSE_LIMIT_MS = 200;
const FINAL_RUNS = 5;
// Above this share of the processor, something else is running
const BUSY_LIMIT = 0.15;

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    page: { type: 'string', default: 'home' },
    runs: { type: 'string', default: String(FINAL_RUNS) },
    // As many as the plan asks for, unless another number is given
    posts: { type: 'string' },
    // Pixels per second of scrolling
    speed: { type: 'string', default: '3000' },
    // A faster connection than that of the plan loads more photos while scrolling, which is harder for the memory
    mbit: { type: 'string', default: String(MBIT_PER_SECOND) },
    // Delay of each request, as on a mobile network; for information only
    latency: { type: 'string', default: '0' },
    // The two proofs that a slow page shows in the numbers
    'delay-photos': { type: 'string', default: '0' },
    block: { type: 'string', default: '0' },
    out: { type: 'string', default: os.tmpdir() },
  },
});

const [mode] = positionals;
const view = PAGES[values.page];
if (view === undefined) {
  throw new Error('The page is home or timeline');
}

const runs = Number(values.runs);
const wantedPosts = Number(values.posts ?? view.posts);
const speed = Number(values.speed);
const mbit = Number(values.mbit);
const latency = Number(values.latency);
const photoDelay = Number(values['delay-photos']);
const block = Number(values.block);
const conditions = { mbit, latency, photoDelay };

const print = (text) => process.stdout.write(`${text}\n`);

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

  const phone = await openPhone(browser, {});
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

  if (mode === 'scroll' && wantedPosts < view.posts) {
    reasons.push(`fewer than ${view.posts} posts`);
  }

  if (mbit !== MBIT_PER_SECOND || latency > 0 || photoDelay > 0 || block > 0) {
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
  const warmUp = await view.open(browser, { isLimited: false });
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
        ? await view.measureOpening(browser, conditions)
        : await view.measureScrolling(browser, conditions, {
            wantedPosts,
            speed,
            block,
            limit: PAUSE_LIMIT_MS,
          });
    results.push(result);
    if (mode === 'open') {
      print(`run ${run}: ${view.describeOpening(result)}`);
    } else {
      print(
        `run ${run}: ${result.posts} posts in ${result.seconds} s, longest gap ${result.worstGap} ms ` +
          `at ${result.worstAtPosts} posts, ${result.gapsOverLimit} over ${PAUSE_LIMIT_MS} ms, ` +
          `${result.gapsOver100} over 100 ms, waited ${result.waitingSeconds} s at the end` +
          view.describeScrolling(result),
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
  const limit = mode === 'open' ? FIRST_PHOTOS_LIMIT_MS : PAUSE_LIMIT_MS;
  const what = mode === 'open' ? view.openTarget : 'longest gap';
  print(
    `\nCommit ${commit.slice(0, 7)}, ${values.page}, slowest of ${runs}: ${what} ${slowest} ms, limit ${limit} ms: ` +
      `${slowest <= limit ? 'MET' : 'MISSED'}`,
  );
  if (reasons.length > 0) {
    print(`NOT A FINAL RESULT: ${reasons.join('; ')}`);
  }

  const folder = path.join(values.out, 'fm-speed-results');
  mkdirSync(folder, { recursive: true });
  const file = path.join(folder, `${values.page}-${mode}-${Date.now()}.json`);
  const report = {
    page: values.page,
    mode,
    at: new Date().toISOString(),
    commit,
    computer: `${os.cpus()[0].model.trim()}, ${os.cpus().length} threads`,
    browser: version,
    graphics,
    conditions: { runs, wantedPosts, speed, mbit, latency, photoDelay, block },
    slowest,
    limit,
    notFinalBecause: reasons,
    results,
  };
  writeFileSync(file, `${JSON.stringify(report, null, 2)}\n`);
  print(`Details: ${file}`);
}

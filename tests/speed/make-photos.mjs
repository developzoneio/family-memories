// Draws 24 invented pictures and uploads them as person 1, so that the application itself renders them.
// No real photo is used: the pictures are gradients, shapes and grain.
import process from 'node:process';

import { chromium, COOKIE, setting } from './shared.mjs';

const COUNT = 24;
// The grain decides how well a picture compresses. This gives large renditions of about 500 kB.
const GRAIN = 17;

const base = setting('FM_SPEED_URL');
const headers = { Cookie: `${COOKIE}=${setting('FM_SPEED_TOKEN')}` };

/** Runs in the browser. Every third picture is upright. */
function draw({ index, grain }) {
  const isUpright = index % 3 === 2;
  const canvas = document.createElement('canvas');
  canvas.width = isUpright ? 1536 : 2048;
  canvas.height = isUpright ? 2048 : 1536;
  const context = canvas.getContext('2d');
  // The same pictures on every run (mulberry32)
  let seed = 1000 + index;
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
  const color = () =>
    `hsl(${Math.floor(random() * 360)} ${30 + random() * 50}% ${20 + random() * 60}%)`;

  const sky = context.createLinearGradient(0, 0, 0, canvas.height);
  sky.addColorStop(0, color());
  sky.addColorStop(1, color());
  context.fillStyle = sky;
  context.fillRect(0, 0, canvas.width, canvas.height);
  for (let shape = 0; shape < 120; shape += 1) {
    context.fillStyle = color();
    context.beginPath();
    context.ellipse(
      random() * canvas.width,
      random() * canvas.height,
      10 + random() * 220,
      10 + random() * 160,
      random() * Math.PI,
      0,
      2 * Math.PI,
    );
    context.fill();
  }

  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let offset = 0; offset < pixels.data.length; offset += 4) {
    const change = (random() - 0.5) * grain;
    pixels.data[offset] += change;
    pixels.data[offset + 1] += change;
    pixels.data[offset + 2] += change;
  }

  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/jpeg', 0.92).split(',')[1];
}

async function read(path) {
  const answer = await fetch(`${base}${path}`, { headers });
  if (answer.ok === false) {
    throw new Error(`${path} answered ${answer.status}`);
  }

  return answer;
}

async function upload(picture) {
  const form = new FormData();
  form.append('photo', new Blob([picture], { type: 'image/jpeg' }), 'x.jpg');
  const answer = await fetch(`${base}/api/photos`, {
    method: 'POST',
    headers: { ...headers, 'X-Family-Memories': '1' },
    body: form,
  });
  if (answer.status !== 201) {
    throw new Error(`The upload answered ${answer.status}`);
  }
}

const browser = await chromium.launch();
const page = await browser.newPage();
// One after the other, so that the order of the pictures is always the same
for (let index = 0; index < COUNT; index += 1) {
  const picture = await page.evaluate(draw, { index, grain: GRAIN });
  await upload(Buffer.from(picture, 'base64'));
}
await browser.close();

let mine = [];
for (let attempt = 0; attempt < 120; attempt += 1) {
  mine = await (await read('/api/photos/mine')).json();
  if (mine.length === COUNT && mine.every(({ state }) => state === 'Ready')) {
    break;
  }

  await new Promise((resolve) => setTimeout(resolve, 1000));
}

if (mine.some(({ state }) => state !== 'Ready') || mine.length !== COUNT) {
  throw new Error('Not every picture was rendered');
}

for (const size of ['large', 'medium', 'small']) {
  const sizes = [];
  for (const { id } of mine) {
    const rendition = await read(`/api/photos/${id}/${size}`);
    sizes.push((await rendition.arrayBuffer()).byteLength / 1000);
  }

  const average = sizes.reduce((sum, value) => sum + value, 0) / sizes.length;
  process.stdout.write(
    `  ${size} renditions: ${Math.round(average)} kB on average, ` +
      `${Math.round(Math.min(...sizes))} to ${Math.round(Math.max(...sizes))} kB\n`,
  );
}

import { expect, type Locator, type Page, test } from '@playwright/test';

import { MEMBER } from '../src/test/fake-api';
import { simulateApi } from './simulated-api';

/** Opens the second of three photos, all of one color. */
async function openViewer(page: Page, color: string) {
  const api = await simulateApi(page);
  await page.route(/\/api\/photos\/[^/]+\/(small|medium|large)$/, (route) =>
    route.fulfill({
      contentType: 'image/svg+xml',
      body: `<svg xmlns="http://www.w3.org/2000/svg" width="1536" height="2048"><rect width="100%" height="100%" fill="${color}"/></svg>`,
    }),
  );
  api.session = MEMBER;
  api.photos = Array.from({ length: 3 }, (_, index) => ({
    id: `photo-${index + 1}`,
    state: 'Ready',
    width: 3000,
    height: 4000,
  }));
  await page.goto('/my-photos');
  await page.getByRole('button', { name: 'Mở Ảnh 2', exact: true }).click();
  const viewer = page.getByRole('dialog', { name: 'Trình xem ảnh' });
  await expect(viewer.getByText('2 / 3')).toBeVisible();
  return viewer;
}

/** The contrast (WCAG 2.x) of the lightest part of a picture of the element, its sign, to the most common color. */
async function measureContrast(page: Page, element: Locator) {
  const picture = (await element.screenshot()).toString('base64');
  return page.evaluate(async (data) => {
    const image = new Image();
    image.src = `data:image/png;base64,${data}`;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const context = canvas.getContext('2d')!;
    context.drawImage(image, 0, 0);
    const { data: bytes } = context.getImageData(
      0,
      0,
      canvas.width,
      canvas.height,
    );
    const counts = new Map<number, number>();
    for (let offset = 0; offset < bytes.length; offset += 4) {
      const [red, green, blue] = [0, 1, 2].map((part) => {
        const value = bytes[offset + part]! / 255;
        return value <= 0.04045
          ? value / 12.92
          : ((value + 0.055) / 1.055) ** 2.4;
      }) as [number, number, number];
      const light = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
      counts.set(light, (counts.get(light) ?? 0) + 1);
    }
    const [[around]] = [...counts].sort((one, other) => other[1] - one[1]) as [
      [number, number],
    ];
    return (Math.max(...counts.keys()) + 0.05) / (around + 0.05);
  }, picture);
}

for (const color of ['white', 'black']) {
  test(`keeps its buttons clear on a ${color} photo, also when it is zoomed`, async ({
    page,
  }) => {
    const viewer = await openViewer(page, color);
    const photo = viewer.getByRole('img', { name: 'Ảnh 2', exact: true });
    const zoomIn = viewer.getByRole('button', { name: 'Phóng to' });
    // Until the photo lies behind every button
    await expect(async () => {
      if (await zoomIn.isEnabled()) await zoomIn.click();
      const { x, y } = (await photo.boundingBox())!;
      expect(x).toBeLessThanOrEqual(0);
      expect(y).toBeLessThanOrEqual(0);
    }).toPass();
    // The buttons are a little brighter under the pointer
    await page.mouse.move(page.viewportSize()!.width / 2, 300);

    for (const name of ['Ảnh trước', 'Ảnh sau', 'Xóa ảnh này', 'Đóng']) {
      const icon = viewer.getByRole('button', { name }).locator('svg');
      expect.soft(await measureContrast(page, icon), name).toBeGreaterThan(3);
    }
    const position = viewer.getByText('2 / 3');
    expect.soft(await measureContrast(page, position)).toBeGreaterThan(4.5);
  });
}

test('still closes with a press beside the buttons at the top', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'tablet-768', 'The photo lies there');
  const viewer = await openViewer(page, 'white');
  const zoomIn = (await viewer
    .getByRole('button', { name: 'Phóng to' })
    .boundingBox())!;

  await page.mouse.click(zoomIn.x - 15, zoomIn.y + zoomIn.height / 2);

  await expect(viewer).toBeHidden();
});

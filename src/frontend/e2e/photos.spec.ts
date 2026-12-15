/// <reference types="node" />

import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';

import { MEMBER } from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  expectUsableControls,
  simulateApi,
  tabTo,
} from './simulated-api';

// A synthetic one-pixel PNG used for the selected file and both simulated renditions.
const png = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGOIUz8HAAI6AVQyxXL1AAAAAElFTkSuQmCC',
  'base64',
);

test('uploads a photo by keyboard, confirms before leaving and opens the large rendition', async ({
  page,
}) => {
  const api = await simulateApi(page);
  api.session = MEMBER;
  await page.route(/\/api\/photos\/uploaded-1\/(small|large)$/, (route) =>
    route.fulfill({ contentType: 'image/png', body: png }),
  );
  await page.goto('/');
  const gallery = page.getByRole('link', { name: 'Ảnh của tôi' });
  await tabTo(page, gallery);
  await page.keyboard.press('Enter');
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { name: 'Ảnh của tôi' }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectUsableControls(page, main);

  const release = api.hold('POST /api/photos');
  try {
    const add = main.getByRole('button', { name: 'Thêm ảnh' });
    await tabTo(page, add);
    await expect(add).toBeFocused();
    const [chooser] = await Promise.all([
      page.waitForEvent('filechooser', { timeout: 5000 }),
      add.press('Space'),
    ]);
    await chooser.setFiles({
      name: 'sample.png',
      mimeType: 'image/png',
      buffer: png,
    });
    await expect(main.getByRole('progressbar')).toBeVisible();

    await page.getByRole('link', { name: 'Trang chủ' }).click();
    const warning = page.getByRole('alertdialog', {
      name: 'Rời trang khi đang gửi ảnh?',
    });
    await expect(warning).toBeVisible();
    await expect(warning.getByRole('button', { name: 'Ở lại' })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(warning).toBeHidden();
    await expect(page).toHaveURL(/\/my-photos$/);
  } finally {
    release();
  }

  await expect(main.getByText('Đã gửi ảnh.')).toBeVisible();
  await expect(main.getByText('Đang xử lý')).toBeVisible();
  api.photos = [{ id: 'uploaded-1', state: 'Ready', width: 1, height: 1 }];
  const open = main.getByRole('button', { name: 'Mở Ảnh 1' });
  await tabTo(page, open);
  await page.keyboard.press('Enter');
  const viewer = page.getByRole('dialog', { name: 'Ảnh 1' });
  await expect(viewer.getByRole('img')).toHaveAttribute(
    'src',
    '/api/photos/uploaded-1/large',
  );
  await expect(viewer.getByRole('img')).toHaveJSProperty('naturalWidth', 1);
  await expect(viewer).toHaveCSS('width', `${page.viewportSize()?.width}px`);
  await expect(viewer).toHaveCSS('height', `${page.viewportSize()?.height}px`);
  await page.keyboard.press('Escape');
  await expect(open).toBeFocused();
  await expectNoHorizontalOverflow(page);
  await expectUsableControls(page, main);
});

test('accepts a photo dropped on the desktop upload area', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 993, 'Desktop drag and drop');
  const api = await simulateApi(page);
  api.session = MEMBER;
  await page.goto('/my-photos');

  const transfer = await page.evaluateHandle(
    (bytes) => {
      const files = new DataTransfer();
      files.items.add(
        new File([Uint8Array.from(bytes)], 'drop.png', { type: 'image/png' }),
      );
      return files;
    },
    [...png],
  );
  try {
    const add = page.getByRole('button', { name: 'Thêm ảnh' });
    await add.dispatchEvent('dragenter', { dataTransfer: transfer });
    await add.dispatchEvent('drop', { dataTransfer: transfer });
    await expect(page.getByText('Đã gửi ảnh.')).toBeVisible();
    expect(api.countOf('POST /api/photos')).toBe(1);
  } finally {
    await transfer.dispose();
  }
});

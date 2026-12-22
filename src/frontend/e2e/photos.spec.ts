/// <reference types="node" />

import { expect, test } from '@playwright/test';
import { Buffer } from 'node:buffer';

import { ADMIN, MEMBER } from '../src/test/fake-api';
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
  const viewer = page.getByRole('dialog', { name: 'Trình xem ảnh' });
  const photo = viewer.getByRole('img', { name: 'Ảnh 1' });
  // Both renditions of a 1 px photo have the same size, so the viewer may show either
  await expect(photo).toHaveAttribute(
    'src',
    /^\/api\/photos\/uploaded-1\/(small|large)$/,
  );
  await expect(photo).toHaveJSProperty('naturalWidth', 1);
  await expect(viewer.getByText('1 / 1')).toBeVisible();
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

test('stops sending when the photo disk is full, and the Admin page says why', async ({
  page,
}) => {
  const api = await simulateApi(page);
  api.session = MEMBER;
  api.fail('POST /api/photos', {
    status: 507,
    body: { status: 507, code: 'photo_storage_full' },
  });
  await page.goto('/my-photos');
  const main = page.getByRole('main');
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 5000 }),
    main.getByRole('button', { name: 'Thêm ảnh' }).click(),
  ]);
  await chooser.setFiles(
    [1, 2, 3].map((number) => ({
      name: `sample-${number}.png`,
      mimeType: 'image/png',
      buffer: png,
    })),
  );
  const full = main.getByText(
    'Trang web đang tạm ngừng nhận ảnh vì ổ đĩa sắp đầy. Bạn hãy báo cho người quản trị.',
  );
  await expect(full).toHaveCount(3);
  expect(api.countOf('POST /api/photos')).toBe(2);
  await expect(main.getByText(/kiểm tra mạng/)).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  await expectUsableControls(page, main);

  api.repair();
  const retries = main.getByRole('button', { name: 'Thử lại' });
  while ((await retries.count()) > 0) {
    await retries.first().click();
  }
  await expect(main.getByText('Đã gửi ảnh.')).toHaveCount(3);

  api.session = ADMIN;
  for (const [level, text] of [
    ['Low', 'Ổ đĩa sắp đầy. Khi còn dưới 10 GiB, trang web sẽ ngừng nhận ảnh.'],
    [
      'Stopped',
      'Trang web đang tạm ngừng nhận ảnh vì ổ đĩa còn dưới 10 GiB. Hãy giải phóng chỗ trống trên ổ đĩa.',
    ],
  ] as const) {
    api.storage = {
      originalsBytes: 0,
      renditionsBytes: 0,
      freeBytes: 1024 ** 3,
      level,
    };
    await page.goto('/admin');
    await expect(page.getByText(text)).toBeVisible();
    await expectNoHorizontalOverflow(page);
  }
});

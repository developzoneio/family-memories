import { expect, type Locator, test } from '@playwright/test';

import { ADMIN, fakeComment, fakePost } from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  serveRenditions,
  setTextSize,
  simulateApi,
} from './simulated-api';

const NAME = 'Chị Hai';

function findAvatar(area: Locator) {
  return area.locator('[data-slot="avatar"]').locator('visible=true');
}

function readColor(avatar: Locator) {
  return avatar.evaluate((each) => getComputedStyle(each).backgroundColor);
}

test.beforeEach(async ({ page }) => {
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = { ...ADMIN, name: NAME };
  api.posts = [fakePost({ id: 'trip', author: NAME, commentCount: 1 })];
  api.comments = { trip: [fakeComment({ author: NAME })] };
});

test('gives a person the same initial and color everywhere', async ({
  page,
}, testInfo) => {
  await page.goto('/posts/trip');
  const post = page.getByRole('article');
  await expect(findAvatar(post)).toHaveText(['H', 'H']);
  const shell =
    testInfo.project.name === 'desktop-1280'
      ? page.getByRole('complementary')
      : page.getByRole('banner');
  await expect(findAvatar(shell)).toHaveText(['H']);
  const colors = [
    await readColor(findAvatar(post).first()),
    await readColor(findAvatar(post).last()),
    await readColor(findAvatar(shell)),
  ];
  await expectNoHorizontalOverflow(page);

  await page.goto('/');
  const composer = page.getByRole('region', { name: 'Đăng bài mới' });
  await expect(findAvatar(composer)).toHaveText(['H']);
  colors.push(await readColor(findAvatar(composer)));

  expect(new Set(colors).size).toBe(1);
});

test('shows no name in the top bar of a phone, but tells it to screen readers', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-1280', 'No top bar on desktop');
  await page.goto('/');
  const bar = page.getByRole('banner');
  await expect(findAvatar(bar)).toBeVisible();

  await expect(bar).toMatchAriaSnapshot(`- paragraph: ${NAME}`);
  const width = (await bar.getByText(NAME).boundingBox())!.width;
  if (testInfo.project.name === 'mobile-360') {
    expect(width).toBeLessThanOrEqual(1);
  } else {
    expect(width).toBeGreaterThan(20);
  }
});

test('leaves out the avatars at 320 px and 200 % text, and keeps the names', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-360', 'Mobile class only');
  await page.setViewportSize({ width: 320, height: 640 });
  await setTextSize(page, 200);
  await page.goto('/');

  const title = page.getByRole('heading', { level: 2 }).first();
  await expect(title).toBeInViewport({ ratio: 1 });
  const bar = page.getByRole('navigation', { name: 'Thanh điều hướng' });
  const box = (await title.boundingBox())!;
  expect(box.y + box.height).toBeLessThanOrEqual((await bar.boundingBox())!.y);
  const post = page.getByRole('article');
  await expect(post.getByText(NAME)).toBeVisible();
  await expect(findAvatar(page.locator('body'))).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

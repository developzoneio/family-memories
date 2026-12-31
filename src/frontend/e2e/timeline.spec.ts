import { expect, type Page, test } from '@playwright/test';

import {
  type FakePhoto,
  type FakePost,
  fakePost,
  MEMBER,
} from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  expectUsableControls,
  serveRenditions,
  simulateApi,
  tabTo,
  setTextSize,
} from './simulated-api';

// The list, whose rows lie at calculated places
const LIST = 'main [role="region"]';

function photos(postId: string, count: number): FakePhoto[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${postId}-${index + 1}`,
    state: 'Ready',
    width: 1,
    height: 1,
  }));
}

/** One post each second day, going back from 28 February 2025. Newest first, as the timeline shows them. */
function manyPosts(count: number, photosOfEach = 4): FakePost[] {
  return Array.from({ length: count }, (_, index) => {
    const id = `post-${String(count - index).padStart(3, '0')}`;
    const day = new Date(Date.UTC(2025, 1, 28 - 2 * index));
    return fakePost({
      id,
      date: day.toISOString().slice(0, 10),
      photos: photos(id, photosOfEach),
    });
  });
}

async function openTimeline(
  page: Page,
  posts: FakePost[],
  address = '/timeline',
) {
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = MEMBER;
  api.posts = posts;
  await page.goto(address);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Dòng thời gian' }),
  ).toBeVisible();
  await expect(page.locator('[data-photo-id]').first()).toBeVisible();
  return api;
}

/** The part of the list on the screen that no row covers, in px. */
function measureEmpty(page: Page) {
  return page.locator(LIST).evaluate((list) => {
    const area = list.getBoundingClientRect();
    const top = Math.max(0, area.top);
    const bottom = Math.min(window.innerHeight, area.bottom);
    let covered = 0;
    for (const row of list.querySelectorAll('[data-row-key]')) {
      const box = row.getBoundingClientRect();
      covered += Math.max(
        0,
        Math.min(bottom, box.bottom) - Math.max(top, box.top),
      );
    }

    return Math.max(0, bottom - top) - covered;
  });
}

/** The photo nearest to a third of the screen, and how far from the top it is. */
function findPhotoOnScreen(page: Page) {
  return page.locator(LIST).evaluate((list) => {
    const line = window.innerHeight / 3;
    const tiles = [...list.querySelectorAll<HTMLElement>('[data-photo-id]')];
    const distance = (tile: HTMLElement) =>
      Math.abs(tile.getBoundingClientRect().top - line);
    const tile = tiles.reduce((best, each) =>
      distance(each) < distance(best) ? each : best,
    );
    return {
      id: tile.dataset.photoId!,
      top: tile.getBoundingClientRect().top,
    };
  });
}

function topOf(page: Page, photoId: string) {
  return page
    .locator(`[data-photo-id="${photoId}"]`)
    .evaluate((tile) => tile.getBoundingClientRect().top);
}

async function scrollDown(page: Page, steps: number) {
  await page.mouse.move(200, 400);
  for (let step = 0; step < steps; step += 1) {
    await page.mouse.wheel(0, 500);
    await page.waitForTimeout(40);
    expect(await measureEmpty(page)).toBeLessThan(1);
  }
}

test('scrolls through all photos without an empty place, and has only those near the screen', async ({
  page,
}) => {
  await openTimeline(page, manyPosts(90));
  await expectNoHorizontalOverflow(page);

  const oldest = page.locator('[data-photo-id="post-001-4"]');
  for (let round = 0; round < 60; round += 1) {
    await scrollDown(page, 4);
    if ((await oldest.count()) > 0) {
      break;
    }
  }

  await scrollDown(page, 8);
  await expect(oldest).toBeInViewport();
  // 360 photos are loaded
  expect(await page.locator('[data-photo-id]').count()).toBeLessThan(180);
  await expect(page.getByRole('button', { name: 'Xem thêm' })).toBeHidden();
});

test('keeps its place behind the viewer, and after the post', async ({
  page,
}) => {
  await openTimeline(page, manyPosts(60));
  await scrollDown(page, 12);
  await page.waitForTimeout(300);
  const { id, top } = await findPhotoOnScreen(page);
  const tile = page.locator(`[data-photo-id="${id}"]`);

  await tile.click();
  const viewer = page.getByRole('dialog', { name: 'Trình xem ảnh' });
  await expect(viewer).toBeVisible();
  expect(Math.abs((await topOf(page, id)) - top)).toBeLessThan(2);
  // Faster than a person can be, Back would find the viewer still opening (issue #161)
  await page.waitForTimeout(300);
  await page.goBack();
  await expect(viewer).toBeHidden();
  await expect(tile).toBeFocused();
  expect(Math.abs((await topOf(page, id)) - top)).toBeLessThan(2);

  await tile.click();
  await viewer.getByRole('button', { name: 'Xem bài đăng' }).click();
  await expect(page).toHaveURL(`/posts/${id.slice(0, 8)}`);
  await expect(page.getByRole('article')).toBeVisible();
  await page.goBack();
  await expect(page.locator(LIST)).toBeVisible();
  await expect
    .poll(async () => Math.abs((await topOf(page, id)) - top))
    .toBeLessThan(2);
  expect(await measureEmpty(page)).toBeLessThan(1);
});

test('keeps the photo at the top when the screen is turned', async ({
  page,
}) => {
  await openTimeline(page, manyPosts(60));
  await scrollDown(page, 12);
  await page.waitForTimeout(300);
  const size = page.viewportSize()!;
  const readFirst = () =>
    page.locator(LIST).evaluate((list) => {
      const tiles = [...list.querySelectorAll<HTMLElement>('[data-photo-id]')];
      return tiles.find((tile) => tile.getBoundingClientRect().bottom > 1)!
        .dataset.photoId!;
    });
  const first = await readFirst();
  const isOnScreen = async () => {
    const top = await topOf(page, first);
    const { height } = page.viewportSize()!;
    return top > -height / 2 && top < height / 2;
  };

  await page.setViewportSize({ width: size.height, height: size.width });
  await expect.poll(isOnScreen).toBe(true);
  expect(await measureEmpty(page)).toBeLessThan(1);
  await expectNoHorizontalOverflow(page);

  await page.setViewportSize(size);
  await expect.poll(isOnScreen).toBe(true);
  expect(await measureEmpty(page)).toBeLessThan(1);
});

test('leads from the menu to a month, a photo, its post and back by keyboard', async ({
  page,
}, testInfo) => {
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = MEMBER;
  api.posts = [
    fakePost({ id: 'd', date: '2025-02-10', photos: photos('d', 2) }),
    // Two posts of one day: the viewer goes through the photos of both
    fakePost({ id: 'c', date: '2024-07-04', photos: photos('c', 1) }),
    fakePost({ id: 'b', date: '2024-07-04', photos: photos('b', 2) }),
    fakePost({ id: 'a', date: '2024-03-01', photos: photos('a', 1) }),
  ];
  await page.goto('/');
  const navigation = page.getByRole('navigation', {
    name:
      testInfo.project.name === 'desktop-1280'
        ? 'Điều hướng chính'
        : 'Thanh điều hướng',
  });
  await tabTo(page, navigation.getByRole('link', { name: 'Dòng thời gian' }));
  await page.keyboard.press('Enter');
  const main = page.getByRole('main');
  await expect(
    main.getByRole('heading', { level: 2, name: 'Tháng 2, 2025' }),
  ).toBeVisible();
  await expectUsableControls(page, main);

  const jump = main.getByRole('button', { name: 'Đến tháng…' });
  await page.keyboard.press('Tab');
  await tabTo(page, jump);
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Chọn tháng cần xem' });
  const july = dialog.getByRole('button', { name: 'Tháng 7, 2024' });
  await expect(july).toBeVisible();
  await expectUsableControls(page, dialog);
  await expectNoHorizontalOverflow(page);
  await tabTo(page, july);
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL('/timeline?month=2024-07');
  await expect(jump).toBeFocused();
  await expect(main.getByRole('heading', { level: 2 })).toHaveText([
    'Tháng 7, 2024',
    'Tháng 3, 2024',
  ]);
  await expectUsableControls(page, main);

  const tile = main.getByRole('button', { name: 'Mở Ảnh 2', exact: true });
  await tabTo(page, tile);
  await page.keyboard.press('Enter');
  const viewer = page.getByRole('dialog', { name: 'Trình xem ảnh' });
  await expect(viewer.getByText('2 / 3')).toBeVisible();
  await expectUsableControls(page, viewer);
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByText('3 / 3')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(tile).toBeFocused();

  await page.keyboard.press('Enter');
  await tabTo(page, viewer.getByRole('button', { name: 'Xem bài đăng' }));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/posts/b');
  await expect(page.getByRole('article')).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL('/timeline?month=2024-07');
  await expect(tile).toBeVisible();

  await tabTo(page, main.getByRole('button', { name: 'Về mới nhất' }));
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL('/timeline');
  await expect(
    main.getByRole('heading', { level: 2, name: 'Tháng 2, 2025' }),
  ).toBeVisible();
});

for (const { width, percent, columns } of [
  { width: 320, percent: 100, columns: 2 },
  { width: 320, percent: 200, columns: 1 },
  { width: 360, percent: 100, columns: 3 },
  { width: 360, percent: 150, columns: 1 },
  { width: 360, percent: 200, columns: 1 },
  { width: 414, percent: 200, columns: 1 },
  { width: 1280, percent: 100, columns: 3 },
]) {
  test(`keeps each month on one line at ${width} px and ${percent} % text`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-360', 'Sets its own width');
    await page.setViewportSize({ width, height: 740 });
    await setTextSize(page, percent);
    await openTimeline(
      page,
      Array.from({ length: 12 }, (_, index) => {
        const month = String(12 - index).padStart(2, '0');
        return fakePost({
          id: `month-${month}`,
          date: `2024-${month}-10`,
          photos: photos(`month-${month}`, 1),
        });
      }),
    );
    await page.getByRole('button', { name: 'Đến tháng…' }).click();
    const dialog = page.getByRole('dialog', { name: 'Chọn tháng cần xem' });
    const months = dialog.getByRole('listitem').getByRole('button');
    await expect(months).toHaveCount(12);

    const places = await months.evaluateAll((buttons) =>
      buttons.map((button) => {
        const words = document.createRange();
        words.selectNodeContents(button);
        const text = words.getBoundingClientRect();
        const own = button.getBoundingClientRect();
        return {
          left: Math.round(own.left),
          lines: new Set([...words.getClientRects()].map(({ top }) => top))
            .size,
          isInside:
            text.left >= own.left &&
            text.right <= own.right &&
            own.left >= 0 &&
            own.right <= window.innerWidth,
        };
      }),
    );
    expect(places.map(({ lines }) => lines)).toEqual(places.map(() => 1));
    expect(places.every(({ isInside }) => isInside)).toBe(true);
    expect(new Set(places.map(({ left }) => left)).size).toBe(columns);
    await expectUsableControls(page, dialog);
    await expectNoHorizontalOverflow(page);
  });
}

test('reaches every photo by keyboard, one after the other', async ({
  page,
}) => {
  const posts = manyPosts(18, 5);
  await openTimeline(page, posts);
  const expected = posts.flatMap((post) => post.photos.map(({ id }) => id));
  const readFocused = () =>
    page.evaluate(
      () =>
        document.activeElement?.closest<HTMLElement>('[data-photo-id]')?.dataset
          .photoId,
    );
  await tabTo(page, page.locator(`[data-photo-id="${expected[0]}"]`));

  const reached = [await readFocused()];
  for (let index = 1; index < expected.length; index += 1) {
    await page.keyboard.press('Tab');
    reached.push(await readFocused());
  }
  expect(reached).toEqual(expected);

  // And back, after the page has scrolled away from the photo with the focus
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.waitForTimeout(300);
  await page.keyboard.press('Shift+Tab');
  expect(await readFocused()).toBe(expected.at(-2));
});

test('fits at 200 % text', async ({ page }) => {
  await setTextSize(page, 200);
  // The longest day there is, with a photo in progress and a failed one
  const [done] = photos('wide', 1);
  await openTimeline(page, [
    fakePost({
      id: 'wide',
      date: '2024-12-22',
      photos: [
        { id: 'busy', state: 'Processing', width: null, height: null },
        { id: 'failed', state: 'Failed', width: null, height: null },
        done!,
      ],
    }),
  ]);
  await expect(
    page.getByRole('heading', { name: 'Chủ Nhật, 22 tháng 12' }),
  ).toBeVisible();
  await expectNoHorizontalOverflow(page);

  // The text itself, because text that sticks out at the top does not count as scrolling
  const cutOff = await page.locator(LIST).evaluate((list) =>
    [...list.querySelectorAll('h2, h3, p, a')]
      .filter((each) => {
        const text = document.createRange();
        text.selectNodeContents(each);
        const inner = text.getBoundingClientRect();
        const box = each.getBoundingClientRect();
        return (
          inner.top < box.top - 1 ||
          inner.bottom > box.bottom + 1 ||
          inner.right > box.right + 1
        );
      })
      .map((each) => each.textContent),
  );
  expect(cutOff).toEqual([]);
});

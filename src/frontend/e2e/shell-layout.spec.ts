import { expect, type Locator, test } from '@playwright/test';

import { ADMIN, fakePost, MEMBER } from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  serveRenditions,
  simulateApi,
  setTextSize,
} from './simulated-api';

const NAV_ITEMS = ['Trang chủ', 'Ảnh của tôi', 'Album', 'Dòng thời gian'];

test.beforeEach(async ({ page }) => {
  const api = await simulateApi(page);
  api.session = MEMBER;
});

test('shows the brand and a readable navigation without horizontal overflow', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  const isDesktop = testInfo.project.name === 'desktop-1280';
  const sidebar = page.getByRole('navigation', { name: 'Điều hướng chính' });
  const tabBar = page.getByRole('navigation', { name: 'Thanh điều hướng' });
  const visibleNav = isDesktop ? sidebar : tabBar;

  await expect(visibleNav).toBeVisible();
  // The other pattern is hidden: the Tablet class uses the mobile one (LAY-04).
  await expect(isDesktop ? tabBar : sidebar).toBeHidden();
  await expect(
    page.getByText('Family Memories', { exact: true }).locator('visible=true'),
  ).toHaveCount(1);
  for (const item of NAV_ITEMS) {
    await expect(visibleNav.getByText(item, { exact: true })).toBeInViewport();
  }
  await expect(page.getByText('Thành viên')).toHaveCount(0);

  await expectNoHorizontalOverflow(page);
});

test('has the logo as the icon of the browser tab', async ({ page }) => {
  await page.goto('/');
  const icon = page.locator('link[rel="icon"]');

  // A missing file would give the page of the app instead
  const response = await page.request.get(
    (await icon.getAttribute('href')) ?? '',
  );
  expect(response.headers()['content-type']).toContain('image/svg+xml');
  expect(await response.text()).toMatch(/^<svg/);
});

test('shows the Admin the members list, without horizontal overflow', async ({
  page,
}, testInfo) => {
  const api = await simulateApi(page);
  api.session = ADMIN;
  await page.goto('/');
  const isDesktop = testInfo.project.name === 'desktop-1280';

  const navigation = page.getByRole('navigation', {
    name: isDesktop ? 'Điều hướng chính' : 'Thanh điều hướng',
  });
  // The tab bar has no room for all: "Ảnh của tôi" is in the drawer (NAV-04)
  const items = isDesktop
    ? NAV_ITEMS
    : NAV_ITEMS.filter((item) => item !== 'Ảnh của tôi');
  for (const item of [...items, 'Thành viên']) {
    await expect(navigation.getByText(item, { exact: true })).toBeInViewport();
  }
  await expectNoHorizontalOverflow(page);
});

test('opens and closes the navigation drawer below the desktop width', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  const menuButton = page.getByRole('button', { name: 'Mở menu' });

  if (testInfo.project.name === 'desktop-1280') {
    await expect(
      page.getByRole('navigation', { name: 'Điều hướng chính' }),
    ).toBeVisible();
    await expect(menuButton).toBeHidden();
    return;
  }

  await menuButton.click();
  const drawer = page.getByRole('dialog', { name: 'Menu điều hướng' });
  for (const item of NAV_ITEMS) {
    await expect(drawer.getByText(item, { exact: true })).toBeVisible();
  }
  await expectNoHorizontalOverflow(page);

  await drawer.getByRole('button', { name: 'Đóng menu' }).click();
  await expect(drawer).toBeHidden();
});

test('does not sign out a person who presses Enter again after opening the drawer', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-1280', 'No drawer on desktop');
  await page.goto('/');
  const menuButton = page.getByRole('button', { name: 'Mở menu' });
  await menuButton.focus();
  await page.keyboard.press('Enter');
  const drawer = page.getByRole('dialog', { name: 'Menu điều hướng' });
  await expect(drawer).toBeFocused();

  await page.keyboard.press('Enter');
  await expect(drawer).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(drawer.getByRole('link', { name: 'Trang chủ' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(menuButton).toBeFocused();
});

test('closes the drawer when the window grows to the desktop width', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-1280', 'No drawer on desktop');
  await page.goto('/');
  await page.getByRole('button', { name: 'Mở menu' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();

  await page.setViewportSize({ width: 1280, height: 800 });

  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(
    page.getByRole('navigation', { name: 'Điều hướng chính' }),
  ).toBeVisible();
});

test('gives every interactive control a 44 px touch target on mobile', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile-360', 'Mobile class only');
  await page.goto('/');
  await expect(
    page.getByRole('navigation', { name: 'Thanh điều hướng' }),
  ).toBeVisible();

  const controls = page.locator('a, button').locator('visible=true');
  for (const control of await controls.all()) {
    const box = await control.boundingBox();
    expect(box?.height).toBeGreaterThanOrEqual(44);
  }
});

test('opens the timeline from the navigation, and leaves "Album" as coming soon', async ({
  page,
}, testInfo) => {
  await page.goto('/');
  const name =
    testInfo.project.name === 'desktop-1280'
      ? 'Điều hướng chính'
      : 'Thanh điều hướng';
  const navigation = page.getByRole('navigation', { name });

  const album = navigation.getByRole('button', { name: /Album/ });
  await expect(album).toBeDisabled();
  await expect(album).toContainText('Sắp ra mắt');
  await expect(
    navigation.getByRole('button', { name: /Dòng thời gian/ }),
  ).toHaveCount(0);

  await navigation.getByRole('link', { name: 'Dòng thời gian' }).click();

  await expect(page).toHaveURL('/timeline');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Dòng thời gian' }),
  ).toBeVisible();
});

test('sends an unknown address to the home page', async ({ page }) => {
  await page.goto('/albums');

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
});

const PAGES = [
  { address: '/', title: 'Bài đăng của cả nhà' },
  { address: '/my-photos', title: 'Ảnh của tôi' },
  { address: '/timeline', title: 'Dòng thời gian' },
  { address: '/posts/trip', title: 'Bài đăng' },
  { address: '/admin', title: 'Thành viên' },
];

for (const percent of [150, 200]) {
  test(`fits on every page at ${percent} % text`, async ({
    page,
  }, testInfo) => {
    await setTextSize(page, percent);
    const api = await simulateApi(page);
    await serveRenditions(page);
    api.session = ADMIN;
    api.photos = [{ id: 'mine', state: 'Ready', width: 4000, height: 3000 }];
    api.posts = [fakePost({ id: 'trip', canEdit: true, canDelete: true })];

    for (const { address, title } of PAGES) {
      await page.goto(address);
      await expect(
        page.getByRole('heading', { level: 1, name: title, exact: true }),
      ).toBeVisible();
      await expect(
        page
          .getByText('Family Memories', { exact: true })
          .locator('visible=true'),
      ).toBeInViewport({ ratio: 1 });
      await expectNoHorizontalOverflow(page);
    }

    if (testInfo.project.name === 'desktop-1280') return;
    // Where the bar has no room for the name of the person, the menu shows it
    await page.getByRole('button', { name: 'Mở menu' }).click();
    const name = page
      .getByRole('dialog')
      .getByText(ADMIN.name, { exact: true });
    await name.scrollIntoViewIfNeeded();
    await expect(name).toBeInViewport({ ratio: 1 });
  });
}

/** The words and labels of a navigation that stick out of their own entry, or that the screen cuts off. */
async function findWordsOutside(navigation: Locator) {
  return navigation.getByRole('listitem').evaluateAll((entries) =>
    entries.flatMap((entry) => {
      const own = entry.getBoundingClientRect();

      return [...entry.querySelectorAll('span:not(:has(span))')]
        .filter((label) => {
          const words = document.createRange();
          words.selectNodeContents(label);

          return [label, words].some((part) => {
            const { left, right } = part.getBoundingClientRect();

            // Half a pixel for rounding
            return (
              left < Math.max(own.left, 0) - 0.5 ||
              right > Math.min(own.right, window.innerWidth) + 0.5
            );
          });
        })
        .map((label) => label.textContent);
    }),
  );
}

for (const { width, percent } of [
  { width: 320, percent: 150 },
  { width: 320, percent: 200 },
  { width: 360, percent: 150 },
  { width: 360, percent: 200 },
  { width: 414, percent: 200 },
]) {
  test(`keeps the words of the navigation in their entries at ${width} px and ${percent} % text`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-360', 'Mobile class only');
    await page.setViewportSize({ width, height: 640 });
    await setTextSize(page, percent);

    for (const session of [MEMBER, ADMIN]) {
      const api = await simulateApi(page);
      api.session = session;
      await page.goto('/');
      const tabBar = page.getByRole('navigation', { name: 'Thanh điều hướng' });
      await expect(tabBar.getByText('Sắp ra mắt')).toBeInViewport({ ratio: 1 });
      expect.soft(await findWordsOutside(tabBar)).toEqual([]);
      await expectNoHorizontalOverflow(page);

      await page.getByRole('button', { name: 'Mở menu' }).click();
      const drawer = page.getByRole('dialog', { name: 'Menu điều hướng' });
      await expect(drawer.getByText('Sắp ra mắt')).toBeVisible();
      // Opening slides the drawer in from the side
      await expect(drawer).toBeInViewport({ ratio: 1 });
      expect.soft(await findWordsOutside(drawer)).toEqual([]);
    }
  });
}

for (const { width, percent, hasPicture } of [
  { width: 320, percent: 100, hasPicture: true },
  { width: 320, percent: 150, hasPicture: false },
  { width: 320, percent: 200, hasPicture: false },
  { width: 360, percent: 100, hasPicture: true },
  { width: 360, percent: 150, hasPicture: false },
  { width: 360, percent: 200, hasPicture: false },
  { width: 414, percent: 150, hasPicture: true },
  { width: 414, percent: 200, hasPicture: false },
]) {
  test(`keeps the brand in the menu clear of the close button at ${width} px and ${percent} % text`, async ({
    page,
  }, testInfo) => {
    test.skip(testInfo.project.name !== 'mobile-360', 'Mobile class only');
    await page.setViewportSize({ width, height: 640 });
    await setTextSize(page, percent);
    await page.goto('/');
    await page.getByRole('button', { name: 'Mở menu' }).click();
    const drawer = page.getByRole('dialog', { name: 'Menu điều hướng' });
    // Opening slides the drawer in from the side
    await expect(drawer).toBeInViewport({ ratio: 1 });

    const close = drawer.getByRole('button', { name: 'Đóng menu' });
    const closeBox = await close.boundingBox();
    expect(closeBox?.width).toBeGreaterThanOrEqual(44);
    expect(closeBox?.height).toBeGreaterThanOrEqual(44);

    const button = await close.elementHandle();
    for (const text of ['Family Memories', 'Kho ký ức gia đình']) {
      const words = drawer.getByText(text, { exact: true });
      await expect(words).toBeVisible();
      const place = await words.evaluate((element, closeButton) => {
        const range = document.createRange();
        range.selectNodeContents(element);
        const menu = element
          .closest('[role="dialog"]')
          ?.getBoundingClientRect();
        const cover = closeButton?.getBoundingClientRect();
        if (menu === undefined || cover === undefined) {
          throw new Error('The menu or its close button is missing');
        }

        const lines = [...range.getClientRects()];
        return {
          isInside: lines.every(
            ({ left, right }) => left >= menu.left && right <= menu.right,
          ),
          isCovered: lines.some(
            ({ left, right, top, bottom }) =>
              left < cover.right &&
              right > cover.left &&
              top < cover.bottom &&
              bottom > cover.top,
          ),
        };
      }, button);
      expect.soft(place, text).toEqual({ isInside: true, isCovered: false });
    }

    expect
      .soft(
        await drawer.evaluate((menu) => menu.scrollWidth - menu.clientWidth),
      )
      .toBeLessThanOrEqual(0);
    // The picture goes only where the words need its room
    await expect(drawer.locator('[data-slot="logo"]')).toBeVisible({
      visible: hasPicture,
    });
  });
}

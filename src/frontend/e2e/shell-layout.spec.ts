import { expect, test } from '@playwright/test';

import { ADMIN, MEMBER } from '../src/test/fake-api';
import { expectNoHorizontalOverflow, simulateApi } from './simulated-api';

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

test('shows the Admin one entry more, without horizontal overflow', async ({
  page,
}, testInfo) => {
  const api = await simulateApi(page);
  api.session = ADMIN;
  await page.goto('/');
  const name =
    testInfo.project.name === 'desktop-1280'
      ? 'Điều hướng chính'
      : 'Thanh điều hướng';

  const navigation = page.getByRole('navigation', { name });
  for (const item of [...NAV_ITEMS, 'Thành viên']) {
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

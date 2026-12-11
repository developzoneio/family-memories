import { expect, test } from '@playwright/test';

import { ADMIN, GOOD_CODE, GOOD_PASSWORD, MEMBER } from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  expectUsableControls,
  simulateApi,
  tabTo,
} from './simulated-api';

const ENTER = 'POST /api/access/enter';

test('asks a person without a link to ask for one', async ({ page }) => {
  await simulateApi(page);
  await page.goto('/');

  await expect(
    page.getByText(/người quản lý gửi cho bạn một đường link riêng/),
  ).toBeInViewport();
  await expect(page.getByRole('button')).toHaveCount(0);
  await expect(page.getByRole('navigation')).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
});

test('enters by keyboard, and going back does not find the code', async ({
  page,
}, testInfo) => {
  const api = await simulateApi(page);
  await page.goto('/admin');
  await page.goto(`/#${GOOD_CODE}`);
  const enter = page.getByRole('button', { name: 'Vào Family Memories' });
  await expect(enter).toBeInViewport();
  await expectUsableControls(page, page.getByRole('main'));
  await expectNoHorizontalOverflow(page);
  expect(api.countOf(ENTER)).toBe(0);

  await tabTo(page, enter);
  await page.keyboard.press('Enter');

  const isDesktop = testInfo.project.name === 'desktop-1280';
  await expect(
    page.getByText(MEMBER.name).locator('visible=true').first(),
  ).toBeVisible();
  await expect(page).toHaveURL('/');
  await expect(page.getByText('Thành viên')).toHaveCount(0);
  await expectNoHorizontalOverflow(page);
  expect(api.countOf(ENTER)).toBe(1);

  await page.goBack();
  expect(page.url()).not.toContain(GOOD_CODE);
  await page.goForward();
  await expect(page).toHaveURL('/');
  expect(page.url()).not.toContain(GOOD_CODE);

  if (isDesktop === false) {
    await page.getByRole('button', { name: 'Mở menu' }).click();
  }
  await page
    .getByRole('button', { name: 'Đăng xuất' })
    .locator('visible=true')
    .click();
  await expect(
    page.getByText(/người quản lý gửi cho bạn một đường link riêng/),
  ).toBeVisible();
});

test('treats a link pasted into the same tab as a new one', async ({
  page,
}) => {
  await simulateApi(page);
  await page.goto('/#refused-invented-code');
  await page.getByRole('button', { name: 'Vào Family Memories' }).click();
  await expect(page.getByRole('alert')).toContainText(
    'Link này không còn dùng được.',
  );
  await expect(page).toHaveURL('/');

  // The browser does not load the page again for an address that differs only after `#`
  await page.evaluate((code) => {
    window.location.href = `/#${code}`;
  }, GOOD_CODE);
  await page.getByRole('button', { name: 'Vào Family Memories' }).click();

  await expect(page).toHaveURL('/');
  await expect(
    page.getByText(MEMBER.name).locator('visible=true').first(),
  ).toBeVisible();
});

test('removes the code for a person who is already signed in', async ({
  page,
}) => {
  const api = await simulateApi(page);
  api.session = MEMBER;
  await page.goto(`/#${GOOD_CODE}`);

  await expect(page).toHaveURL('/');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect(api.changes()).toEqual([]);
});

test('signs the Admin in by keyboard', async ({ page }) => {
  const api = await simulateApi(page);
  await page.goto('/admin');
  const username = page.getByLabel('Tên đăng nhập');
  await expectUsableControls(page, page.getByRole('main'));
  await expectNoHorizontalOverflow(page);

  await tabTo(page, username);
  await page.keyboard.type(ADMIN.name);
  await page.keyboard.press('Tab');
  await expect(page.getByLabel('Mật khẩu')).toBeFocused();
  await page.keyboard.type('wrong password');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('alert')).toHaveText(
    'Tên đăng nhập hoặc mật khẩu không đúng.',
  );

  await expect(page.getByLabel('Mật khẩu')).toBeFocused();
  await page.keyboard.type(GOOD_PASSWORD);
  await page.keyboard.press('Enter');

  await expect(
    page.getByRole('heading', { level: 1, name: 'Thành viên' }),
  ).toBeVisible();
  await expect(page).toHaveURL('/admin');
  expect(api.countOf('POST /api/admin/sign-in')).toBe(2);
});

test('gives form fields an outline that can be seen', async ({ page }) => {
  await simulateApi(page);
  await page.goto('/admin');

  // 3:1 against the card (VIS-10)
  await expect(page.getByLabel('Tên đăng nhập')).toHaveCSS(
    'border-color',
    'rgb(127, 127, 158)',
  );
});

test('leads a member away from the management page', async ({ page }) => {
  const api = await simulateApi(page);
  api.session = MEMBER;
  await page.goto('/admin');

  await expect(page).toHaveURL('/');
  expect(api.countOf('GET /api/admin/people')).toBe(0);
});

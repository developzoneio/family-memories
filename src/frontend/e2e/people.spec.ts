import { expect, type Page, test } from '@playwright/test';

import { ADMIN, type FakeApi } from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  expectUsableControls,
  simulateApi,
  tabTo,
} from './simulated-api';

const LONG_NAME =
  'TenRatDaiKhongCoKhoangTrangDeThuXemTrangCoBiTranNgangKhong12';

let api: FakeApi;

test.beforeEach(async ({ page }) => {
  api = await simulateApi(page);
  api.session = ADMIN;
  api.people = [
    { id: 'a', name: 'Chú Mẫu', state: 'NeverEntered', lastUsedAt: null },
    {
      id: 'b',
      name: 'Cô Mẫu',
      state: 'Active',
      lastUsedAt: '2026-12-05T13:14:00.1234567+00:00',
    },
    { id: 'c', name: LONG_NAME, state: 'Revoked', lastUsedAt: null },
  ];
  await page.goto('/admin');
  await expect(page.getByText('Chú Mẫu')).toBeVisible();
});

async function expectGoodLayout(page: Page) {
  await expectNoHorizontalOverflow(page);
  await expectUsableControls(
    page,
    page.getByRole('dialog').or(page.getByRole('alertdialog')),
  );
}

test('fits the screen', async ({ page }) => {
  await expect(page.getByText(LONG_NAME)).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await expectUsableControls(page, page.getByRole('main'));
});

test('is reached from the navigation', async ({ page }, testInfo) => {
  await page.goto('/');
  const name =
    testInfo.project.name === 'desktop-1280'
      ? 'Điều hướng chính'
      : 'Thanh điều hướng';
  const link = page
    .getByRole('navigation', { name })
    .getByRole('link', { name: 'Thành viên' });
  await tabTo(page, link);
  await page.keyboard.press('Enter');

  await expect(page).toHaveURL('/admin');
  // The shell stays, so the keyboard does not start again from the top
  await expect(link).toBeFocused();
});

test('adds a person and copies the link, by keyboard', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await tabTo(page, page.getByLabel('Tên', { exact: true }));
  await page.keyboard.type('Ông Mẫu');
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Link của Ông Mẫu' });
  await expect(dialog).toBeVisible();
  await expectGoodLayout(page);
  await expect(dialog.getByRole('button', { name: 'Chép link' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(dialog.getByText(/^Đã chép/)).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toBe(`${new URL(page.url()).origin}/#${api.lastCode()}`);

  await tabTo(page, dialog.getByRole('button', { name: 'Xong' }));
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  await expect(page.getByText('Ông Mẫu')).toBeVisible();
  // The keyboard continues from the list
  await expect(page.getByRole('heading', { name: 'Danh sách' })).toBeFocused();
});

test('shows the link when the browser does not let it be copied', async ({
  page,
}) => {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', { value: undefined });
  });
  await page.getByLabel('Tên', { exact: true }).fill('Ông Mẫu');
  await page.getByRole('button', { name: 'Thêm và tạo link' }).click();
  await page.getByRole('button', { name: 'Chép link' }).click();

  await expect(page.getByText(/bạn hãy tự chép/)).toBeInViewport();
  await expect(page.getByLabel('Đường link')).toBeFocused();
  await expectGoodLayout(page);
});

test('renames a person by keyboard', async ({ page }) => {
  const opener = page.getByRole('button', { name: 'Đổi tên Chú Mẫu' });
  await tabTo(page, opener);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectGoodLayout(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(opener).toBeFocused();
  expect(api.changes()).toEqual([]);

  await page.keyboard.press('Enter');
  await page.getByRole('dialog').getByLabel('Tên', { exact: true }).focus();
  await page.keyboard.press('ControlOrMeta+A');
  await page.keyboard.type('Chú Mới');
  await page.keyboard.press('Enter');

  await expect(page.getByText('Chú Mới', { exact: true })).toBeVisible();
});

test('asks before revoking, and gives access back', async ({ page }) => {
  const revoke = page.getByRole('button', {
    name: 'Thu hồi quyền vào của Cô Mẫu',
  });
  await tabTo(page, revoke);
  await page.keyboard.press('Enter');
  const question = page.getByRole('alertdialog');
  await expect(question).toContainText('Thu hồi quyền vào của Cô Mẫu?');
  await expectGoodLayout(page);
  await expect(question.getByRole('button', { name: 'Không' })).toBeFocused();
  // Pressing Enter again answers no
  await page.keyboard.press('Enter');
  await expect(question).toBeHidden();
  await expect(revoke).toBeFocused();
  expect(api.changes()).toEqual([]);

  await page.keyboard.press('Enter');
  await tabTo(page, question.getByRole('button', { name: 'Thu hồi' }));
  await page.keyboard.press('Enter');
  await expect(
    page.getByText('Đã thu hồi quyền vào của Cô Mẫu.'),
  ).toBeVisible();

  await page.getByRole('button', { name: 'Cho vào lại: Cô Mẫu' }).click();
  await expect(
    page.getByRole('dialog', { name: 'Link của Cô Mẫu' }),
  ).toBeVisible();
});

test('asks before replacing a link', async ({ page }) => {
  await page.getByRole('button', { name: 'Đổi link của Cô Mẫu' }).click();
  const question = page.getByRole('alertdialog');
  await expectGoodLayout(page);
  expect(api.changes()).toEqual([]);
  await question.getByRole('button', { name: 'Đổi link' }).click();

  const link = page.getByLabel('Đường link');
  // Before the answer, the last code is still an older one
  await expect(link).toBeVisible();
  await expect(link).toHaveValue(
    `${new URL(page.url()).origin}/#${api.lastCode()}`,
  );
});

test('returns to the sign-in page when the session has ended', async ({
  page,
}) => {
  api.session = null;
  await page.getByRole('button', { name: 'Cho vào lại' }).click();

  await expect(page.getByLabel('Mật khẩu')).toBeVisible();
  await expect(page.getByText('Chú Mẫu')).toHaveCount(0);
});

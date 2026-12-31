import { expect, type Page, test } from '@playwright/test';

import { fakePost, MEMBER } from '../src/test/fake-api';
import { serveRenditions, simulateApi } from './simulated-api';

/**
 * Asks the browser to close what is open, as the Back button of an Android phone does (#194). Here that is the Escape
 * key, which `openPage` hides from the page itself: only the browser learns of it.
 */
async function requestClose(page: Page) {
  await page.keyboard.press('Escape');
}

async function openPage(page: Page, address: string) {
  await page.addInitScript(() => {
    window.addEventListener(
      'keydown',
      (event) => {
        if (event.key === 'Escape') event.stopImmediatePropagation();
      },
      { capture: true },
    );
  });
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = MEMBER;
  api.posts = [fakePost({ id: 'own', canEdit: true, canDelete: true })];
  // There is a page to go back to, where nothing may lead
  await page.goto('/my-photos');
  await page.goto(address);
  return api;
}

test('closes the drawer, and the page behind it stays', async ({
  page,
}, testInfo) => {
  test.skip(testInfo.project.name === 'desktop-1280', 'No drawer on desktop');
  await openPage(page, '/timeline');
  const menuButton = page.getByRole('button', { name: 'Mở menu' });
  const drawer = page.getByRole('dialog', { name: 'Menu điều hướng' });

  // More than once, because each opening needs its own
  for (let round = 0; round < 2; round += 1) {
    await menuButton.click();
    await expect(drawer).toBeVisible();
    await requestClose(page);
    await expect(drawer).toBeHidden();
    await expect(menuButton).toBeFocused();
    await expect(page).toHaveURL('/timeline');
  }
});

test('closes a dialog', async ({ page }) => {
  await openPage(page, '/timeline');
  await page.getByRole('button', { name: 'Đến tháng…' }).click();
  const dialog = page.getByRole('dialog', { name: 'Chọn tháng cần xem' });
  await expect(dialog).toBeVisible();

  await requestClose(page);

  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL('/timeline');
});

test('closes the menu of a post, and a question without doing it', async ({
  page,
}) => {
  const api = await openPage(page, '/');
  const post = page.getByRole('article');
  const postMenu = post.getByRole('button', { name: 'Tùy chọn bài đăng' });
  const menu = page.getByRole('menu');
  await postMenu.click();
  await expect(menu).toBeVisible();
  await requestClose(page);
  await expect(menu).toBeHidden();

  await postMenu.click();
  await menu.getByRole('menuitem', { name: 'Xóa' }).click();
  const question = page.getByRole('alertdialog');
  await expect(question).toBeVisible();
  await requestClose(page);

  await expect(question).toBeHidden();
  await expect(post).toBeVisible();
  expect(api.posts).toHaveLength(1);
  await expect(page).toHaveURL('/');
});

test('stays on the page of an unfinished post', async ({ page }, testInfo) => {
  await openPage(page, '/');
  const caption = page.getByLabel('Chú thích');
  await caption.fill('Một ngày ở biển');
  const navigation = page.getByRole('navigation', {
    name:
      testInfo.project.name === 'desktop-1280'
        ? 'Điều hướng chính'
        : 'Thanh điều hướng',
  });

  for (const button of [
    page.getByRole('button', { name: 'Hủy', exact: true }),
    navigation.getByRole('link', { name: 'Dòng thời gian' }),
  ]) {
    await button.click();
    const question = page.getByRole('alertdialog');
    await expect(question).toBeVisible();
    await requestClose(page);
    await expect(question).toBeHidden();
    await expect(caption).toHaveValue('Một ngày ở biển');
    await expect(page).toHaveURL('/');
  }
});

import { expect, type Locator, type Page, test } from '@playwright/test';

import {
  fakeComment,
  type FakePost,
  fakePost,
  MEMBER,
} from '../src/test/fake-api';
import {
  expectNoHorizontalOverflow,
  expectUsableControls,
  serveRenditions,
  setTextSize,
  simulateApi,
  tabTo,
} from './simulated-api';

const SEND = 'POST /api/posts/trip/comments';
const SET = 'PUT /api/posts/trip/reaction';
const LONG_NAME = 'Người Thử Có Một Cái Tên Rất Dài Để Thử Chỗ Hiển Thị';

async function openPost(
  page: Page,
  { path = '/', post = {} }: { path?: string; post?: Partial<FakePost> } = {},
) {
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = MEMBER;
  api.posts = [fakePost({ id: 'trip', caption: 'Chuyến đi biển', ...post })];
  api.comments = {
    trip: [
      fakeComment({ id: 'c1', author: 'Bác Thử', text: 'Đẹp quá' }),
      fakeComment({ id: 'c2', author: LONG_NAME, text: 'Nhớ biển ghê' }),
    ],
  };
  api.reactions = {
    trip: [
      { name: 'Bác Thử', kind: 'like' },
      { name: LONG_NAME, kind: 'heart' },
      { name: 'Chú Thử', kind: 'like' },
    ],
  };
  await page.goto(path);
  const card = page.getByRole('article');
  await expect(card).toBeVisible();
  return { api, card };
}

/** Nothing sticks out sideways, and every control is large enough to tap. */
async function expectFits(page: Page, area: Locator) {
  await expectNoHorizontalOverflow(page);
  await expectUsableControls(page, area);
}

async function pressOn(page: Page, control: Locator, key = 'Enter') {
  await tabTo(page, control);
  await page.keyboard.press(key);
}

function texts(card: Locator) {
  return card
    .getByRole('region', { name: 'Bình luận' })
    .locator('[data-slot="text"]');
}

test('writes and deletes a comment by keyboard', async ({ page }) => {
  const { api, card } = await openPost(page);
  await pressOn(page, card.getByRole('button', { name: 'Bình luận (2)' }));
  await expect(texts(card)).toHaveText(['Đẹp quá', 'Nhớ biển ghê']);
  await expectFits(page, card);

  // The first try gets through, but its answer is lost
  const field = card.getByRole('textbox', { name: 'Viết bình luận' });
  await tabTo(page, field);
  await page.keyboard.type('Hè này đi nữa nhé');
  api.fail(SEND, 'lost answer');
  await pressOn(page, card.getByRole('button', { name: 'Gửi' }));
  await expect(card.getByText('Chưa gửi được.')).toBeVisible();
  await expect(field).toHaveValue('Hè này đi nữa nhé');
  await expectFits(page, card);

  api.repair();
  await pressOn(page, card.getByRole('button', { name: 'Gửi' }));
  await expect(texts(card)).toHaveText([
    'Đẹp quá',
    'Nhớ biển ghê',
    'Hè này đi nữa nhé',
  ]);
  await expect(field).toHaveValue('');
  await expect(field).toBeFocused();
  await expect(
    card.getByRole('button', { name: 'Bình luận (3)' }),
  ).toBeVisible();
  await expectFits(page, card);

  // Backwards from the field to the button of the comment above it
  const remove = card.getByRole('button', {
    name: `Xóa bình luận của ${MEMBER.name}`,
  });
  await page.keyboard.press('Shift+Tab');
  await expect(remove).toBeFocused();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('alertdialog', { name: 'Xóa bình luận này?' });
  await expect(dialog.getByText('Không lấy lại được.')).toBeVisible();
  await expectFits(page, dialog);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(remove).toBeFocused();

  await page.keyboard.press('Enter');
  await pressOn(page, dialog.getByRole('button', { name: 'Xóa' }));
  await expect(card.getByText('Đã xóa bình luận.')).toBeVisible();
  await expect(texts(card)).toHaveText(['Đẹp quá', 'Nhớ biển ghê']);
  await expect(
    card.getByRole('button', { name: 'Bình luận (2)' }),
  ).toBeFocused();
});

test('chooses, changes and removes a reaction by keyboard', async ({
  page,
}) => {
  const { api, card } = await openPost(page);
  const toggle = card.getByRole('button', {
    name: /^(Bày tỏ cảm xúc|Cảm xúc của bạn)/,
  });
  const choices = card.getByRole('group', { name: 'Chọn cảm xúc' });
  const counts = card.getByRole('button', { name: /^Xem ai/ });
  const comments = card.getByRole('button', { name: 'Bình luận (2)' });
  await expect(counts).toHaveAccessibleName(
    'Xem ai đã bày tỏ cảm xúc: Yêu thích 1, Thích 2',
  );

  /** The button that was pressed stays where it is, on one line with the other. */
  async function choose(name: string) {
    await tabTo(page, toggle);
    const before = await toggle.boundingBox();
    expect((await comments.boundingBox())?.y).toBe(before?.y);
    await page.keyboard.press('Enter');
    await expect(choices.getByRole('button')).toHaveCount(5);
    await expectFits(page, card);
    await pressOn(page, choices.getByRole('button', { name, exact: true }));
    await expect(choices).toBeHidden();
    await expect(toggle).toBeFocused();
    expect((await toggle.boundingBox())?.y).toBe(before?.y);
  }

  await choose('Ngạc nhiên');
  await expect(toggle).toHaveAccessibleName('Cảm xúc của bạn: Ngạc nhiên');
  await expect(counts).toHaveAccessibleName(
    'Xem ai đã bày tỏ cảm xúc: Yêu thích 1, Thích 2, Ngạc nhiên 1',
  );

  await choose('Thích');
  await expect(toggle).toHaveAccessibleName('Cảm xúc của bạn: Thích');
  await expect(counts).toHaveAccessibleName(
    'Xem ai đã bày tỏ cảm xúc: Yêu thích 1, Thích 3',
  );

  await pressOn(page, counts);
  const dialog = page.getByRole('dialog', { name: 'Cảm xúc của cả nhà' });
  await expect(
    dialog
      .getByRole('list', { name: 'Thích', exact: true })
      .getByRole('listitem'),
  ).toHaveText(['Bác Thử', 'Chú Thử', MEMBER.name]);
  await expectFits(page, dialog);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(counts).toBeFocused();

  // Backwards to the first button, and the chosen one again
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(toggle).toBeFocused();
  await choose('Thích');
  await expect(toggle).toHaveAccessibleName('Bày tỏ cảm xúc');
  await expect.poll(() => api.reactions.trip?.length).toBe(3);
  expect(api.changes().map(({ method }) => method)).toEqual([
    'PUT',
    'PUT',
    'DELETE',
  ]);
});

test('says that a reaction was not saved', async ({ page }) => {
  const { api, card } = await openPost(page);
  api.fail(SET, 'no connection');

  await pressOn(
    page,
    card.getByRole('button', { name: 'Bày tỏ cảm xúc', exact: true }),
  );
  await pressOn(page, card.getByRole('button', { name: 'Haha' }));

  await expect(card.getByText('Chưa lưu được cảm xúc.')).toBeVisible();
  await expect(
    card.getByRole('button', { name: 'Bày tỏ cảm xúc', exact: true }),
  ).toBeFocused();
  await expectFits(page, card);
});

test('fits with text twice as large', async ({ page }) => {
  await setTextSize(page, 200);
  const { card } = await openPost(page, { path: '/posts/trip' });
  await expect(texts(card)).toHaveCount(2);

  await pressOn(
    page,
    card.getByRole('button', { name: 'Bày tỏ cảm xúc', exact: true }),
  );
  await expectFits(page, card);
  await pressOn(page, card.getByRole('button', { name: /^Xem ai/ }));
  const dialog = page.getByRole('dialog', { name: 'Cảm xúc của cả nhà' });
  await expect(dialog.getByRole('listitem')).toHaveCount(3);
  await expectFits(page, dialog);
});

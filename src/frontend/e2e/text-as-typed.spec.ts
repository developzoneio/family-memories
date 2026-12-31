import { expect, type Locator, type Page, test } from '@playwright/test';

import {
  ADMIN,
  fakeComment,
  fakePost,
  type FakeSession,
  MEMBER,
} from '../src/test/fake-api';
import {
  choosePhotosByKeyboard,
  serveRenditions,
  simulateApi,
  tabTo,
} from './simulated-api';

// HTML, script, formatting marks and right-to-left text, with the character that turns the direction around (U+202E)
const CAPTION = [
  '<img src=x onerror="window.ran=true">',
  '<script>window.ran=true</script>',
  '**đậm** _nghiêng_ [liên kết](http://example.invalid)',
  'مرحبا שלום \u202Eabc',
].join('\n');
const AUTHORS = [
  '<b onmouseover="window.ran=true">Tên Thử</b>',
  '\u202Eשלום <script>window.ran=true</script>',
];

type TestWindow = Window & { ran?: boolean };

async function open(page: Page, session: FakeSession = MEMBER) {
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = session;

  // Anything that runs, asks or breaks is collected, and the test expects nothing
  const problems: string[] = [];
  page.on('dialog', (dialog) => {
    problems.push(dialog.message());
    void dialog.dismiss();
  });
  page.on('pageerror', (error) => problems.push(error.message));
  return { api, problems };
}

async function expectNothingRan(page: Page, problems: string[]) {
  expect(await page.evaluate(() => (window as TestWindow).ran)).toBeUndefined();
  expect(problems).toEqual([]);
}

/** The text of a card is the text that was typed, and none of it became an element or a link. */
async function expectAsTyped(card: Locator) {
  const caption = card.locator('p').filter({ hasText: 'example.invalid' });
  expect(await caption.textContent()).toBe(CAPTION);
  await expect(card.locator('img[src="x"], script, b')).toHaveCount(0);
  // The time of the post is the only link
  await expect(card.getByRole('link')).toHaveCount(1);
}

test('shows a typed caption as it was typed', async ({ page }) => {
  const { api, problems } = await open(page);
  await page.goto('/');
  const main = page.getByRole('main');

  await choosePhotosByKeyboard(page, main, 1);
  await tabTo(page, main.getByRole('textbox', { name: 'Chú thích' }));
  await page.keyboard.type(CAPTION);
  await tabTo(page, main.getByRole('button', { name: 'Đăng', exact: true }));
  await page.keyboard.press('Enter');

  const card = page.getByRole('article', {
    name: `Bài đăng của ${MEMBER.name}`,
  });
  await expectAsTyped(card);
  expect(api.posts[0]?.caption).toBe(CAPTION);

  await tabTo(page, card.getByRole('link'));
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('heading', { name: 'Bài đăng', exact: true }),
  ).toBeVisible();
  await expectAsTyped(card);
  await expectNothingRan(page, problems);
});

test('shows names and captions of others as they are', async ({ page }) => {
  const { api, problems } = await open(page);
  api.posts = AUTHORS.map((author, index) =>
    fakePost({
      id: `post-${index + 1}`,
      author,
      caption: CAPTION,
      canEdit: true,
    }),
  );
  await page.goto('/');

  for (const author of AUTHORS) {
    const card = page.getByRole('article', { name: `Bài đăng của ${author}` });
    await expectAsTyped(card);

    const name = card.locator('bdi');
    expect(await name.textContent()).toBe(author);
    // A name written from right to left does not move in front of what follows it
    const time = card.getByRole('link');
    await expect(time).toHaveText(/^Hôm (nay|qua) lúc \d{2}:\d{2}$/);
    // Measured in one go, so that nothing moves between the two
    const isAfterName = await card.evaluate((element) => {
      const nameBox = element.querySelector('bdi')!.getBoundingClientRect();
      const timeBox = element.querySelector('a')!.getBoundingClientRect();
      return (
        timeBox.left >= nameBox.right - 1 || timeBox.top >= nameBox.bottom - 1
      );
    });
    expect(isAfterName).toBe(true);

    await tabTo(page, card.getByRole('button', { name: 'Tùy chọn bài đăng' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Sửa' })).toBeFocused();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Sửa bài đăng' });
    await expect(
      dialog.getByRole('textbox', { name: 'Chú thích' }),
    ).toHaveValue(CAPTION);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
  }

  await expectNothingRan(page, problems);
});

test('shows comments, and who reacted, as they are', async ({ page }) => {
  const { api, problems } = await open(page);
  api.posts = [fakePost({ id: 'trip' })];
  api.comments = {
    trip: AUTHORS.map((author, index) =>
      fakeComment({ id: `comment-${index + 1}`, author, text: CAPTION }),
    ),
  };
  api.reactions = {
    trip: AUTHORS.map((name) => ({ name, kind: 'heart' })),
  };
  await page.goto('/posts/trip');
  const card = page.getByRole('article');
  const comments = card
    .getByRole('region', { name: 'Bình luận' })
    .getByRole('listitem');
  await expect(comments).toHaveCount(2);

  // One more, typed by the person
  const field = card.getByRole('textbox', { name: 'Viết bình luận' });
  await tabTo(page, field);
  await page.keyboard.type(CAPTION);
  await tabTo(page, card.getByRole('button', { name: 'Gửi' }));
  await page.keyboard.press('Enter');
  await expect(comments).toHaveCount(3);
  expect(api.comments.trip?.at(-1)?.text).toBe(CAPTION);

  for (const [index, author] of [...AUTHORS, MEMBER.name].entries()) {
    const comment = comments.nth(index);
    expect(await comment.locator('bdi').textContent()).toBe(author);
    expect(await comment.locator('[data-slot="text"]').textContent()).toBe(
      CAPTION,
    );
    await expect(comment.locator('a, img, script, b')).toHaveCount(0);
  }

  const who = card.getByRole('button', { name: /^Xem ai/ });
  await tabTo(page, who);
  await page.keyboard.press('Enter');
  const people = page
    .getByRole('dialog', { name: 'Cảm xúc của cả nhà' })
    .getByRole('listitem');
  await expect(people).toHaveCount(2);
  for (const [index, author] of AUTHORS.entries()) {
    expect(await people.nth(index).textContent()).toBe(author);
    await expect(people.nth(index).locator('script, b')).toHaveCount(0);
  }

  await expectNothingRan(page, problems);
});

// The one approved sentence with the word (#172); it is no control
const TAGLINE = 'Lưu giữ · Chia sẻ · Cùng xem lại những kỷ niệm gia đình';

test('shows "Chia sẻ" nowhere but in the banner of Home', async ({ page }) => {
  const { api } = await open(page);
  api.posts = [fakePost({ canEdit: true, canDelete: true })];
  api.comments = { 'post-1': [fakeComment({ canDelete: true })] };
  api.reactions = { 'post-1': [{ name: 'Cô Thử', kind: 'heart' }] };
  api.photos = [{ id: 'free', state: 'Ready', width: 1, height: 1 }];

  // The whole document, with names of controls, tooltips and what lies over the page
  async function expectNoShare() {
    const content = await page.content();
    expect(content.replace(TAGLINE, '')).not.toMatch(/chia sẻ/iu);
  }

  async function openFromMenu(item: string) {
    await tabTo(page, page.getByRole('button', { name: 'Tùy chọn bài đăng' }));
    await page.keyboard.press('Enter');
    await expect(page.getByRole('menuitem', { name: 'Sửa' })).toBeFocused();
    await expectNoShare();
    if (item === 'Xóa') {
      await page.keyboard.press('ArrowDown');
      // The menu moves the focus a moment after the key
      await expect(page.getByRole('menuitem', { name: item })).toBeFocused();
    }
    await page.keyboard.press('Enter');
  }

  await page.goto('/');
  await expect(page.getByRole('article')).toBeVisible();
  await expectNoShare();

  await tabTo(page, page.getByRole('button', { name: 'Chọn từ Ảnh của tôi' }));
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('dialog').getByRole('button', { name: 'Ảnh 1' }),
  ).toBeVisible();
  await expectNoShare();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await openFromMenu('Sửa');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expectNoShare();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await openFromMenu('Xóa');
  await expect(page.getByRole('alertdialog')).toBeVisible();
  await expectNoShare();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('alertdialog')).toBeHidden();

  await tabTo(page, page.getByRole('button', { name: 'Mở Ảnh 1' }));
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('dialog', { name: 'Trình xem ảnh' }),
  ).toBeVisible();
  await expectNoShare();

  await page.goto('/posts/post-1');
  await expect(page.getByText('Ảnh đẹp quá')).toBeVisible();
  await tabTo(
    page,
    page.getByRole('button', { name: 'Bày tỏ cảm xúc', exact: true }),
  );
  await page.keyboard.press('Enter');
  await expect(page.getByRole('group')).toBeVisible();
  await expectNoShare();
  await tabTo(page, page.getByRole('button', { name: /^Xem ai/ }));
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog').getByText('Cô Thử')).toBeVisible();
  await expectNoShare();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.goto('/timeline');
  await tabTo(page, page.getByRole('button', { name: 'Đến tháng…' }));
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('dialog').getByRole('button', { name: /^Tháng/ }),
  ).toBeVisible();
  await expectNoShare();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await tabTo(page, page.getByRole('button', { name: 'Mở Ảnh 1' }));
  await page.keyboard.press('Enter');
  await expect(
    page.getByRole('button', { name: 'Xem bài đăng' }),
  ).toBeVisible();
  await expectNoShare();

  await page.goto('/my-photos');
  await expect(page.getByRole('img', { name: 'Ảnh 1' })).toBeVisible();
  await expectNoShare();

  api.session = ADMIN;
  await page.goto('/admin');
  await expect(
    page.getByRole('button', { name: 'Thêm và tạo link' }),
  ).toBeVisible();
  await expectNoShare();
});

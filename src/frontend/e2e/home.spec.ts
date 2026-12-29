import { expect, type Locator, type Page, test } from '@playwright/test';

import {
  ADMIN,
  type FakePhoto,
  type FakePost,
  fakePost,
  type FakeSession,
  MEMBER,
} from '../src/test/fake-api';
import {
  choosePhotosByKeyboard,
  expectNoHorizontalOverflow,
  expectUsableControls,
  serveRenditions,
  simulateApi,
  tabTo,
} from './simulated-api';

const MENU = 'Tùy chọn bài đăng';
const DELETED = 'Đã xóa bài đăng.';
const POST_WARNING =
  'Cả nhà sẽ không còn thấy bài đăng. Ảnh trở về "Ảnh của tôi" của người đăng. Bình luận và cảm xúc bị xóa hẳn.';
const POSTED_WARNING =
  'Ảnh này đang nằm trong một bài đăng. Xóa hẳn thì ảnh cũng biến mất khỏi bài đăng, và không lấy lại được.';
const LAST_WARNING =
  'Đây là ảnh cuối cùng của bài đăng. Xóa hẳn thì bài đăng, bình luận và cảm xúc cũng bị xóa, và không lấy lại được.';

function photos(count: number, failedAt = -1): FakePhoto[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `photo-${index + 1}`,
    state: index === failedAt ? 'Failed' : 'Ready',
    width: 1,
    height: 1,
  }));
}

/** A post the person wrote, which may be changed and deleted. */
function ownPost(changes: Partial<FakePost> = {}): FakePost {
  return fakePost({
    id: 'trip',
    author: MEMBER.name,
    caption: 'Chuyến đi biển (bài bịa để thử).',
    canEdit: true,
    canDelete: true,
    ...changes,
  });
}

async function openHome(
  page: Page,
  posts: FakePost[],
  session: FakeSession = MEMBER,
) {
  const api = await simulateApi(page);
  await serveRenditions(page);
  api.session = session;
  api.posts = posts;
  await page.goto('/');
  await expect(
    page.getByRole('heading', { level: 1, name: 'Bài đăng của cả nhà' }),
  ).toBeVisible();
  return api;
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

function findCard(page: Page, author: string = MEMBER.name) {
  return page.getByRole('article', { name: `Bài đăng của ${author}` });
}

async function expectMenuItemsFit(page: Page) {
  for (const item of await page.getByRole('menuitem').all()) {
    expect((await item.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  }
  await expectNoHorizontalOverflow(page);
}

/** What the page asked the API to delete, with the query. */
function deletions(api: Awaited<ReturnType<typeof openHome>>) {
  return api
    .changes()
    .filter(({ method }) => method === 'DELETE')
    .map(({ path, query }) => `${path}${query ?? ''}`);
}

test('makes a post by keyboard, and its photos appear when they are ready', async ({
  page,
}) => {
  const api = await openHome(page, []);
  const main = page.getByRole('main');
  await expect(main.getByText('Chưa có bài đăng nào.')).toBeVisible();
  await expectFits(page, main);

  await choosePhotosByKeyboard(page, main, 2);
  const caption = main.getByRole('textbox', { name: 'Chú thích' });
  await tabTo(page, caption);
  await page.keyboard.type('Cả nhà đi biển (bài bịa để thử).');
  await pressOn(page, main.getByRole('button', { name: 'Đổi ngày' }));
  const date = main.getByLabel('Ngày của bài đăng');
  await tabTo(page, date);
  // Day and month alike, so the order in which this browser asks for them does not matter
  await page.keyboard.type('05052025');
  await expect(date).toHaveValue('2025-05-05');
  await expectFits(page, main);
  await pressOn(page, main.getByRole('button', { name: 'Đăng', exact: true }));

  await expect(main.getByText('Đã đăng bài.')).toBeVisible();
  const card = findCard(page);
  await expect(card.getByText('Đang xử lý')).toHaveCount(2);
  await expect(card.getByText('Ngày 05/05/2025')).toBeVisible();
  await expect(caption).toHaveValue('');
  await expectFits(page, main);

  // The worker is done: the page asks again by itself
  api.posts = api.posts.map((post) => ({
    ...post,
    photos: post.photos.map((photo) => ({
      ...photo,
      state: 'Ready',
      width: 1,
      height: 1,
    })),
  }));
  await expect(card.getByRole('button', { name: /^Mở Ảnh/ })).toHaveCount(2, {
    timeout: 10_000,
  });

  const made = api.changes().filter(({ path }) => path === '/api/posts');
  expect(made).toHaveLength(1);
  const body = made[0]!.body as { photoIds: string[] };
  expect(body).toMatchObject({
    caption: 'Cả nhà đi biển (bài bịa để thử).',
    date: '2025-05-05',
  });
  // Two photos are sent at once, so either may get the first ID
  expect([...body.photoIds].sort()).toEqual(['uploaded-1', 'uploaded-2']);
});

test('closes the viewer with a Back in the moment it opens', async ({
  page,
}) => {
  await openHome(page, [fakePost({ id: 'trip', photos: photos(3) })]);
  const tile = page.getByRole('button', { name: 'Mở Ảnh 1' });
  const viewer = page.getByRole('dialog', { name: 'Trình xem ảnh' });
  // The first time also loads the viewer
  await tile.click();
  await expect(viewer.getByText('1 / 3')).toBeVisible();
  await page.goBack();
  await expect(viewer).toBeHidden();

  await page.evaluate(() => {
    const push = history.pushState.bind(history);
    history.pushState = (...entry) => {
      history.pushState = push;
      push(...entry);
      history.back();
    };
  });
  // Not `click()`, which would wait for the page to come to rest
  await tile.dispatchEvent('click');
  await expect
    .poll(() => page.evaluate(() => document.activeElement?.ariaLabel))
    .toBe('Mở Ảnh 1');
  await expect(viewer).toBeHidden();
  await expect(page).toHaveURL('/');

  // And it opens again
  await tile.click();
  await expect(viewer.getByText('1 / 3')).toBeVisible();
});

test('views a post and its photos by keyboard', async ({ page }) => {
  await openHome(page, [fakePost({ id: 'trip', photos: photos(3) })]);
  const main = page.getByRole('main');
  const card = findCard(page, 'Cô Thử');
  await expect(card).toBeVisible();
  await expectFits(page, main);

  const tile = card.getByRole('button', { name: 'Mở Ảnh 1' });
  await pressOn(page, tile);
  const viewer = page.getByRole('dialog', { name: 'Trình xem ảnh' });
  await expect(viewer.getByText('1 / 3')).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(viewer.getByText('2 / 3')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(viewer).toBeHidden();
  await expect(tile).toBeFocused();

  // The time is the link to the post
  await pressOn(page, card.getByRole('link'));
  await expect(page).toHaveURL(/\/posts\/trip$/);
  await expect(
    page.getByRole('heading', { name: 'Bài đăng', exact: true }),
  ).toBeVisible();
  await expect(card).toBeVisible();
  await expectFits(page, main);

  await page.goBack();
  await expect(
    page.getByRole('heading', { level: 1, name: 'Bài đăng của cả nhà' }),
  ).toBeVisible();
  await expect(card).toBeVisible();
});

test('changes a post by keyboard', async ({ page }) => {
  const api = await openHome(page, [ownPost()]);
  const card = findCard(page);
  const menu = card.getByRole('button', { name: MENU });
  const dialog = page.getByRole('dialog', { name: 'Sửa bài đăng' });
  const edit = page.getByRole('menuitem', { name: 'Sửa' });

  await pressOn(page, menu);
  await expect(edit).toBeFocused();
  await expectMenuItemsFit(page);
  await page.keyboard.press('Enter');
  await expectFits(page, dialog);
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(menu).toBeFocused();
  expect(api.changes()).toEqual([]);

  await page.keyboard.press('Enter');
  await expect(edit).toBeFocused();
  await page.keyboard.press('Enter');
  const caption = dialog.getByRole('textbox', { name: 'Chú thích' });
  await tabTo(page, caption);
  await page.keyboard.press('Control+A');
  await page.keyboard.type('Ngày hè ở quê.');
  await pressOn(page, dialog.getByRole('button', { name: 'Lưu' }));

  await expect(dialog).toBeHidden();
  await expect(card.getByText('Ngày hè ở quê.')).toBeVisible();
  await expect(card.getByText('Đã chỉnh sửa')).toBeVisible();
  await expect(menu).toBeFocused();
  await expectFits(page, page.getByRole('main'));
});

test('deletes a post by keyboard', async ({ page }) => {
  const api = await openHome(page, [ownPost()]);
  const card = findCard(page);

  await pressOn(page, card.getByRole('button', { name: MENU }));
  await expect(page.getByRole('menuitem', { name: 'Sửa' })).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('menuitem', { name: 'Xóa' })).toBeFocused();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('alertdialog', { name: 'Xóa bài đăng này?' });
  await expect(dialog.getByText(POST_WARNING)).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Không' })).toBeFocused();
  await expectFits(page, dialog);
  await pressOn(page, dialog.getByRole('button', { name: 'Xóa' }));

  await expect(page.getByText(DELETED)).toBeVisible();
  await expect(card).toHaveCount(0);
  await expect(
    page.getByRole('heading', { level: 1, name: 'Bài đăng của cả nhà' }),
  ).toBeFocused();
  expect(deletions(api)).toEqual(['/api/posts/trip?photos=keep']);
});

test('deletes the photos of a post in the viewer by keyboard', async ({
  page,
}) => {
  const api = await openHome(page, [ownPost({ photos: photos(2) })]);
  const card = findCard(page);
  const viewer = page.getByRole('dialog', { name: 'Trình xem ảnh' });
  const dialog = page.getByRole('alertdialog', { name: 'Xóa ảnh này?' });

  async function askToDelete(photo: string) {
    await pressOn(page, card.getByRole('button', { name: `Mở ${photo}` }));
    await pressOn(page, viewer.getByRole('button', { name: 'Xóa ảnh này' }));
    await expect(viewer).toBeHidden();
    await expectFits(page, dialog);
  }

  await askToDelete('Ảnh 2');
  await expect(dialog.getByText(POSTED_WARNING)).toBeVisible();
  await pressOn(page, dialog.getByRole('button', { name: 'Xóa' }));
  await expect(dialog).toBeHidden();
  await expect(card.getByRole('button', { name: /^Mở Ảnh/ })).toHaveCount(1);

  await askToDelete('Ảnh 1');
  await expect(dialog.getByText(LAST_WARNING)).toBeVisible();
  await pressOn(page, dialog.getByRole('button', { name: 'Xóa' }));
  await expect(page.getByText(DELETED)).toBeVisible();
  await expect(card).toHaveCount(0);
  expect(deletions(api)).toEqual([
    '/api/photos/photo-2?expected=posted',
    '/api/photos/photo-1?expected=last',
  ]);
});

test('lets the Admin delete the post of a revoked person with its photos, by keyboard', async ({
  page,
}) => {
  const api = await openHome(
    page,
    [ownPost({ author: 'Chú Thử', isAuthorRevoked: true, canEdit: false })],
    ADMIN,
  );

  await pressOn(
    page,
    findCard(page, 'Chú Thử').getByRole('button', { name: MENU }),
  );
  await expect(page.getByRole('menuitem', { name: 'Xóa' })).toBeFocused();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('alertdialog', { name: 'Xóa bài đăng này?' });
  const keep = dialog.getByRole('radio', { name: 'Giữ lại ảnh' });
  await expect(keep).toBeChecked();
  await expectFits(page, dialog);
  await tabTo(page, keep);
  await page.keyboard.press('ArrowDown');
  await expect(
    dialog.getByRole('radio', { name: 'Xóa hẳn cả ảnh' }),
  ).toBeChecked();
  await pressOn(page, dialog.getByRole('button', { name: 'Xóa' }));

  await expect(page.getByText(DELETED)).toBeVisible();
  expect(deletions(api)).toEqual(['/api/posts/trip?photos=delete']);
});

test('keeps the buttons of a failed photo inside its small tile', async ({
  page,
}) => {
  await openHome(page, [ownPost({ photos: photos(5, 3) })]);
  const card = findCard(page);
  await expect(
    card.getByRole('button', { name: /^(Thử lại|Xóa)/ }),
  ).toHaveCount(2);

  // Each button against its tile and the photos around it, all measured at the same moment
  const cutOff = await card.getByRole('list').evaluate((list) =>
    [...list.querySelectorAll('button')]
      .filter((button) => /^(Thử lại|Xóa)/.test(button.ariaLabel ?? ''))
      .filter((button) => {
        const box = button.getBoundingClientRect();
        return [list, button.closest('li')!].some((area) => {
          const bounds = area.getBoundingClientRect();
          return (
            box.left < bounds.left - 1 ||
            box.right > bounds.right + 1 ||
            box.bottom > bounds.bottom + 1
          );
        });
      })
      .map((button) => button.ariaLabel),
  );
  expect(cutOff).toEqual([]);
});

for (const { state, text } of [
  { state: 'Processing', text: 'Đang xử lý' },
  { state: 'Failed', text: 'Không xử lý được ảnh này' },
] as const) {
  test(`shows the number of further photos beside "${text}", not on it`, async ({
    page,
  }) => {
    const many = photos(20).map((photo, index) =>
      index === 4 ? { ...photo, state } : photo,
    );
    await openHome(page, [ownPost({ photos: many })]);
    const tile = findCard(page).getByRole('listitem').nth(4);
    await expect(tile.getByText(text)).toBeVisible();
    await expect(tile.getByText('+15')).toBeVisible();

    // The texts and buttons themselves, not the boxes around them, all measured at the same moment
    const { overlapping, cutOff } = await tile.evaluate((element) => {
      const bounds = element.getBoundingClientRect();
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      const boxes: { text: string; box: DOMRect }[] = [];
      while (walker.nextNode()) {
        const range = document.createRange();
        range.selectNodeContents(walker.currentNode);
        const box = range.getBoundingClientRect();
        boxes.push({ text: walker.currentNode.textContent ?? '', box });
      }

      return {
        overlapping: boxes.flatMap((one, index) =>
          boxes
            .slice(index + 1)
            .filter(
              ({ box }) =>
                box.left < one.box.right &&
                box.right > one.box.left &&
                box.top < one.box.bottom &&
                box.bottom > one.box.top,
            )
            .map((other) => `${one.text} / ${other.text}`),
        ),
        cutOff: boxes
          .filter(
            ({ box }) =>
              box.left < bounds.left - 1 ||
              box.right > bounds.right + 1 ||
              box.top < bounds.top - 1 ||
              box.bottom > bounds.bottom + 1,
          )
          .map((each) => each.text),
      };
    });
    expect(overlapping).toEqual([]);
    expect(cutOff).toEqual([]);
  });
}

test('keeps the menu on the first line of a full header', async ({ page }) => {
  const author = 'Người Thử Có Một Cái Tên Rất Dài Để Thử Chỗ Hiển Thị';
  await openHome(page, [ownPost({ author, isEdited: true })]);
  const card = findCard(page, author);
  await expect(card.getByText('Đã chỉnh sửa')).toBeVisible();

  const menu = await card.locator('header').evaluate((header) => {
    const bounds = header.getBoundingClientRect();
    const box = header.querySelector('button')!.getBoundingClientRect();
    return { below: box.top - bounds.top, beyond: box.right - bounds.right };
  });
  expect(menu.below).toBeLessThanOrEqual(1);
  expect(menu.beyond).toBeLessThanOrEqual(1);
  await expectFits(page, page.getByRole('main'));
});

test.describe('on a phone with a sharp screen', () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });

  for (const { shape, width, height } of [
    { shape: 'wide', width: 4032, height: 3024 },
    { shape: 'tall', width: 3024, height: 4032 },
  ]) {
    // The large rendition is more than twice as heavy, and made Home slow (NFR-701)
    test(`a ${shape} photo that fills the card is the middle rendition`, async ({
      page,
    }) => {
      const photo: FakePhoto = { id: 'photo-1', state: 'Ready', width, height };
      await openHome(page, [ownPost({ photos: [photo] })]);

      const image = findCard(page).getByRole('img', { name: 'Ảnh 1' });
      await expect(image).toHaveJSProperty('complete', true);
      expect(
        await image.evaluate((each: HTMLImageElement) => each.currentSrc),
      ).toMatch(/\/api\/photos\/photo-1\/medium$/);
    });
  }
});

test.describe('with many posts', () => {
  const COUNT = 60;

  function manyPosts() {
    return Array.from({ length: COUNT }, (_, index) =>
      ownPost({
        id: `many-${index + 1}`,
        author: `Người Thử ${index + 1}`,
        createdAt: new Date(Date.now() - index * 60_000).toISOString(),
        // From one line to more than six, also on a wide screen
        caption: 'Bài bịa để thử, dài ngắn khác nhau. '.repeat(
          index % 9 === 8 ? 30 : 1 + (index % 9),
        ),
        photos: Array.from({ length: 1 + (index % 6) }, (__, photo) => ({
          id: `many-${index + 1}-${photo + 1}`,
          state: 'Ready' as const,
          width: 4000,
          height: 3000,
        })),
        commentCount: index % 4,
        // Every other post has a line with the numbers of its reactions
        reactions: index % 2 === 0 ? {} : { heart: 2, laugh: 1 },
      }),
    );
  }

  /** The places of the posts, which stay in the page also without their content. */
  const LIST = 'main ul:has(> li > article)';

  /** "Người Thử 1" is not "Người Thử 10". */
  function findNumbered(page: Page, number: number) {
    return page.getByRole('article', {
      name: `Bài đăng của Người Thử ${number}`,
      exact: true,
    });
  }

  /** What is on the screen: the first post, where it is, and whether a place is empty. */
  function look(page: Page) {
    return page.locator(LIST).evaluate((list) => {
      const places = [...list.children].map((place, index) => ({
        index,
        ...(({ top, bottom }) => ({ top, bottom }))(
          place.getBoundingClientRect(),
        ),
        isEmpty: place.firstElementChild === null,
      }));
      const visible = places.filter(
        ({ top, bottom }) => bottom > 0 && top < innerHeight,
      );
      return {
        first: visible[0]!.index,
        top: Math.round(visible[0]!.top),
        isAnyEmpty: visible.some(({ isEmpty }) => isEmpty),
        places: places.length,
        shown: places.filter(({ isEmpty }) => isEmpty === false).length,
      };
    });
  }

  /** Scrolls as a person does, until this many posts are loaded and the last is on the screen. */
  async function scrollThrough(page: Page) {
    let emptyLooks = 0;
    await expect(async () => {
      for (let turn = 0; turn < 10; turn += 1) {
        await page.mouse.wheel(0, 500);
        await page.waitForTimeout(30);
        emptyLooks += (await look(page)).isAnyEmpty ? 1 : 0;
      }
      expect((await look(page)).places).toBe(COUNT);
      await expect(findNumbered(page, COUNT)).toBeInViewport({
        timeout: 100,
      });
    }).toPass({ timeout: 25_000, intervals: [0] });
    return emptyLooks;
  }

  /** Scrolls up. The post at the top must move exactly as far as the page is scrolled; other distances are returned. */
  function findJumpsUp(page: Page) {
    return page.locator(LIST).evaluate(async (list) => {
      const found: number[] = [];
      for (let turn = 0; turn < 60; turn += 1) {
        const place = [...list.children].find(
          (each) => each.getBoundingClientRect().bottom > 0,
        )!;
        const [top, from] = [place.getBoundingClientRect().top, scrollY];
        scrollBy(0, -250);
        await new Promise((resolve) => setTimeout(resolve, 40));
        const moved = place.getBoundingClientRect().top - top;
        if (Math.abs(moved - Math.min(250, from)) > 2) {
          found.push(moved);
        }
      }
      return found;
    });
  }

  test.beforeEach(async ({ page }) => {
    await openHome(page, manyPosts());
    await expect(findNumbered(page, 1)).toBeVisible();
    await page.mouse.move(150, 400);
  });

  test('has only the posts near the screen in the page, and shows no empty place', async ({
    page,
  }) => {
    expect(await scrollThrough(page)).toBe(0);
    expect((await look(page)).shown).toBeLessThan(20);

    expect(await findJumpsUp(page)).toEqual([]);
    expect((await look(page)).isAnyEmpty).toBe(false);
  });

  test('knows almost how high a post is before it is there', async ({
    page,
  }) => {
    const estimated = await page
      .locator(LIST)
      .evaluate((list) =>
        [...list.children].map((place) =>
          place.firstElementChild === null
            ? place.getBoundingClientRect().height
            : null,
        ),
      );
    expect(estimated.filter((height) => height !== null)).not.toHaveLength(0);

    for (const [index, height] of estimated.entries()) {
      if (height !== null) {
        const place = page.locator(`${LIST} > li`).nth(index);
        await place.scrollIntoViewIfNeeded();
        await expect(place.getByRole('article')).toBeVisible();
        const real = (await place.boundingBox())!.height;
        expect(Math.abs(real - height)).toBeLessThan(60);
      }
    }
  });

  test('comes back to the same post at the same place', async ({ page }) => {
    await scrollThrough(page);
    await page.mouse.wheel(0, -3000);
    await page.waitForTimeout(300);
    const before = await look(page);

    // Not Playwright's click, which could scroll first
    await page.locator(LIST).evaluate((list) => {
      const links = [...list.querySelectorAll<HTMLElement>('article a')];
      links
        .find((link) => link.getBoundingClientRect().top > innerHeight / 4)!
        .click();
    });
    await expect(page).toHaveURL(/\/posts\/many-/);
    await expect(
      page.getByRole('heading', { name: 'Bài đăng', exact: true }),
    ).toBeVisible();
    await expect(page.getByRole('article')).toBeVisible();
    await page.goBack();

    await expect(page.locator(LIST)).toBeVisible();
    await expect
      .poll(async () => {
        const { first, top, isAnyEmpty } = await look(page);
        return { first, top, isAnyEmpty };
      })
      .toEqual({ first: before.first, top: before.top, isAnyEmpty: false });
  });

  test('does not jump either after the screen was turned', async ({ page }) => {
    await scrollThrough(page);

    await page.setViewportSize({ width: 700, height: 600 });
    await expect.poll(async () => (await look(page)).isAnyEmpty).toBe(false);

    expect(await findJumpsUp(page)).toEqual([]);
    expect((await look(page)).isAnyEmpty).toBe(false);
  });

  test('goes from post to post by keyboard without skipping one', async ({
    page,
  }) => {
    const seen: string[] = [];
    const read = () =>
      page.evaluate(
        () =>
          document.activeElement
            ?.closest('article')
            ?.getAttribute('aria-label') ?? '',
      );
    await tabTo(page, findNumbered(page, 1).getByRole('link'));
    for (const key of ['Tab', 'Shift+Tab']) {
      for (let presses = 0; presses < 45; presses += 1) {
        const label = await read();
        if (label !== '' && label !== seen.at(-1)) {
          seen.push(label);
        }
        await page.keyboard.press(key);
        await page.waitForTimeout(20);
      }
    }

    const numbers = seen.map((label) => Number(/\d+$/.exec(label)?.[0]));
    expect(Math.max(...numbers)).toBeGreaterThanOrEqual(5);
    for (const [index, number] of numbers.entries()) {
      if (index > 0) {
        expect(Math.abs(number - numbers[index - 1]!)).toBe(1);
      }
    }
  });

  test('keeps an opened caption open', async ({ page }) => {
    const place = page.locator(`${LIST} > li`).nth(8);
    await place.scrollIntoViewIfNeeded();
    const less = place.getByRole('button', { name: 'Thu gọn' });
    const more = place.getByRole('button', { name: 'Xem thêm' });
    await more.click();
    await expect(less).toBeVisible();

    await scrollThrough(page);
    await expect(less).toBeAttached();
  });
});

import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  FakeApi,
  type FakePhoto,
  fakePost,
  MEMBER,
  vietnamDay,
} from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

import { describePostTime } from './format-post-time';

// The real functions; a card calls this one each time it is rendered
vi.mock(import('./format-post-time'), { spy: true });

const LIST = 'GET /api/posts';
const HEADING = 'Bài đăng của cả nhà';
const EMPTY = 'Chưa có bài đăng nào.';
const LOAD_FAILED =
  'Chưa tải được bài đăng. Vui lòng kiểm tra mạng rồi thử lại.';
const DAY_MS = 24 * 3_600_000;
const GREETING = 'Đón Tết Đinh Mùi';

function openHome(api = new FakeApi()) {
  api.session = MEMBER;
  return { api, ...renderApp('/', api) };
}

function readyPhotos(postId: string, count: number): FakePhoto[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${postId}-photo-${index + 1}`,
    state: 'Ready',
    width: 4000,
    height: 3000,
  }));
}

function manyPosts(count: number) {
  return Array.from({ length: count }, (_, index) =>
    fakePost({
      id: `post-${index + 1}`,
      author: `Người Thử ${index + 1}`,
      createdAt: new Date(Date.now() - index * 60_000).toISOString(),
    }),
  );
}

/** The time of day in Vietnam (UTC+7), as the cards write it. */
function vietnamTime(time: Date) {
  return new Date(time.getTime() + 7 * 3_600_000).toISOString().slice(11, 16);
}

function findPost(author: string) {
  return screen.findByRole('article', { name: `Bài đăng của ${author}` });
}

describe('Home', () => {
  it('says that there are no posts yet', async () => {
    openHome();

    expect(
      await screen.findByRole('heading', { level: 1, name: HEADING }),
    ).toBeInTheDocument();
    expect(await screen.findByText(EMPTY)).toBeInTheDocument();
    expect(screen.queryByText(/Máy chủ/)).not.toBeInTheDocument();
  });

  it('says that the posts are loading', async () => {
    const api = new FakeApi();
    const release = api.hold(LIST);
    openHome(api);

    expect(await screen.findByText('Đang tải bài đăng…')).toHaveAttribute(
      'role',
      'status',
    );
    release();
    expect(await screen.findByText(EMPTY)).toBeInTheDocument();
  });

  it('explains an error and loads again with "Thử lại"', async () => {
    const api = new FakeApi();
    api.posts = [fakePost({ author: 'Cô Thử' })];
    api.fail(LIST, 503);
    const { user } = openHome(api);

    expect(await screen.findByRole('alert')).toHaveTextContent(LOAD_FAILED);
    expect(screen.queryByText(/503/)).not.toBeInTheDocument();
    api.repair();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await findPost('Cô Thử')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    [1, 1, null],
    [2, 2, null],
    [5, 5, null],
    [20, 5, '+15'],
  ])('shows a post with %i photos as %i tiles', async (count, tiles, rest) => {
    const api = new FakeApi();
    api.posts = [fakePost({ id: 'many', photos: readyPhotos('many', count) })];
    openHome(api);

    const post = await findPost('Cô Thử');
    expect(within(post).getAllByRole('img')).toHaveLength(tiles);
    if (rest === null) {
      expect(within(post).queryByText(/^\+\d+$/)).not.toBeInTheDocument();
    } else {
      expect(within(post).getByText(rest)).toBeInTheDocument();
      expect(
        within(post).getByRole('button', {
          name: 'Mở Ảnh 5, còn 15 ảnh nữa',
        }),
      ).toBeInTheDocument();
    }
  });

  it('offers every rendition for a photo that fills the card', async () => {
    const api = new FakeApi();
    api.posts = [fakePost({ id: 'one', photos: readyPhotos('one', 1) })];
    openHome(api);

    const photo = within(await findPost('Cô Thử')).getByRole('img', {
      name: 'Ảnh 1',
    });
    expect(photo).toHaveAttribute('src', '/api/photos/one-photo-1/large');
    expect(photo.getAttribute('srcset')).toBe(
      '/api/photos/one-photo-1/small 400w, /api/photos/one-photo-1/medium 1280w, /api/photos/one-photo-1/large 2048w',
    );
    expect(photo).toHaveAttribute('sizes');
  });

  it.each([
    // In a tile of 4:3 when it is alone, and of 16:9 above two others
    [1, 4032, 3024, '(min-width: 48rem) 48rem, 100vw'],
    [1, 3024, 4032, '(min-width: 48rem) 27rem, 56.25vw'],
    [3, 4032, 3024, '(min-width: 48rem) 36rem, 75vw'],
    [3, 6000, 2000, '(min-width: 48rem) 48rem, 100vw'],
  ])(
    'tells the browser how wide the first of %i photos is shown when it has %i x %i px',
    async (count, width, height, sizes) => {
      const api = new FakeApi();
      const photos = readyPhotos('shape', count).map((photo) => ({
        ...photo,
        width,
        height,
      }));
      api.posts = [fakePost({ id: 'shape', photos })];
      openHome(api);

      const post = await findPost('Cô Thử');
      expect(within(post).getByRole('img', { name: 'Ảnh 1' })).toHaveAttribute(
        'sizes',
        sizes,
      );
    },
  );

  it('uses the small rendition for smaller tiles', async () => {
    const api = new FakeApi();
    api.posts = [fakePost({ id: 'two', photos: readyPhotos('two', 2) })];
    openHome(api);

    const post = await findPost('Cô Thử');
    expect(within(post).getByRole('img', { name: 'Ảnh 2' })).toHaveAttribute(
      'src',
      '/api/photos/two-photo-2/small',
    );
  });

  it('shows photos in progress and photos that failed', async () => {
    const api = new FakeApi();
    api.photos = [{ id: 'mine-1', state: 'Failed', width: null, height: null }];
    api.posts = [
      fakePost({
        id: 'mine',
        author: MEMBER.name,
        canEdit: true,
        photos: [
          { id: 'mine-1', state: 'Failed', width: null, height: null },
          { id: 'mine-2', state: 'Ready', width: 800, height: 600 },
        ],
      }),
      fakePost({
        id: 'other',
        author: 'Cô Thử',
        photos: [
          { id: 'other-1', state: 'Processing', width: null, height: null },
          { id: 'other-2', state: 'Failed', width: null, height: null },
        ],
      }),
    ];
    const { user } = openHome(api);

    const other = await findPost('Cô Thử');
    expect(within(other).getByText('Đang xử lý')).toBeInTheDocument();
    expect(
      within(other).getByText('Không xử lý được ảnh này'),
    ).toBeInTheDocument();
    // Only the uploader can try again (FR-704)
    expect(
      within(other).queryByRole('button', { name: /^Thử lại/ }),
    ).not.toBeInTheDocument();

    const mine = await findPost(MEMBER.name);
    // Named with its photo, so that it is not mistaken for another "Thử lại" on the page
    await user.click(
      within(mine).getByRole('button', { name: 'Thử lại (Ảnh 1)' }),
    );
    expect(api.countOf('POST /api/photos/mine-1/retry')).toBe(1);
    expect(await within(mine).findByText('Đang xử lý')).toBeInTheDocument();
  });

  it('cuts a long caption and shows all of it on "Xem thêm"', async () => {
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockReturnValue(600);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(150);
    const caption = Array.from(
      { length: 12 },
      (_, index) => `Dòng thứ ${index + 1} của chú thích`,
    ).join('\n');
    const api = new FakeApi();
    api.posts = [fakePost({ caption })];
    const { user } = openHome(api);

    const post = await findPost('Cô Thử');
    const more = await within(post).findByRole('button', { name: 'Xem thêm' });
    expect(more).toHaveAttribute('aria-expanded', 'false');
    expect(within(post).getByText(/Dòng thứ 12/)).toBeInTheDocument();

    await user.click(more);
    expect(
      within(post).getByRole('button', { name: 'Thu gọn' }),
    ).toHaveAttribute('aria-expanded', 'true');
  });

  it('does not offer "Xem thêm" for a short caption', async () => {
    const api = new FakeApi();
    api.posts = [fakePost({ caption: 'Một buổi chiều' })];
    openHome(api);

    const post = await findPost('Cô Thử');
    expect(within(post).getByText('Một buổi chiều')).toBeInTheDocument();
    expect(
      within(post).queryByRole('button', { name: 'Xem thêm' }),
    ).not.toBeInTheDocument();
  });

  it('shows the time of posting, and the date of the post only when it is another day', async () => {
    const yesterday = new Date(Date.now() - DAY_MS);
    const now = new Date();
    const api = new FakeApi();
    api.posts = [
      fakePost({
        id: 'today',
        author: 'Chú Thử',
        createdAt: now.toISOString(),
        date: '2025-02-10',
      }),
      fakePost({
        id: 'yesterday',
        author: 'Cô Thử',
        createdAt: yesterday.toISOString(),
        date: vietnamDay(yesterday),
      }),
    ];
    openHome(api);

    const older = await findPost('Cô Thử');
    expect(
      within(older).getByRole('link', {
        name: `Hôm qua lúc ${vietnamTime(yesterday)}`,
      }),
    ).toHaveAttribute('href', '/posts/yesterday');
    expect(within(older).queryByText(/^Ngày /)).not.toBeInTheDocument();

    const newer = await findPost('Chú Thử');
    expect(
      within(newer).getByText(`Hôm nay lúc ${vietnamTime(now)}`),
    ).toBeInTheDocument();
    expect(within(newer).getByText('Ngày 10/02/2025')).toBeInTheDocument();
  });

  it('writes the full date for a post older than yesterday', async () => {
    const api = new FakeApi();
    api.posts = [
      fakePost({ createdAt: '2025-02-10T13:14:00Z', date: '2025-02-10' }),
    ];
    openHome(api);

    const post = await findPost('Cô Thử');
    expect(within(post).getByText('10/02/2025 lúc 20:14')).toBeInTheDocument();
    expect(within(post).queryByText(/^Ngày /)).not.toBeInTheDocument();
  });

  it('loads older posts with "Xem thêm bài đăng", each once', async () => {
    const api = new FakeApi();
    api.posts = manyPosts(12);
    const { user } = openHome(api);

    expect(await findPost('Người Thử 10')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(10);

    await user.click(screen.getByRole('button', { name: 'Xem thêm bài đăng' }));

    expect(await findPost('Người Thử 12')).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(12);
    expect(
      api.requests
        .filter(({ path }) => path === '/api/posts')
        .map(({ query }) => query ?? ''),
    ).toEqual(['', '?after=post-10']);
    expect(
      screen.queryByRole('button', { name: 'Xem thêm bài đăng' }),
    ).not.toBeInTheDocument();
  });

  it('does not render the loaded posts again when older ones arrive', async () => {
    const api = new FakeApi();
    api.posts = manyPosts(12);
    const { user } = openHome(api);
    await findPost('Người Thử 10');
    vi.mocked(describePostTime).mockClear();

    await user.click(screen.getByRole('button', { name: 'Xem thêm bài đăng' }));
    await findPost('Người Thử 12');

    const rendered = vi.mocked(describePostTime).mock.calls.map(([at]) => at);
    expect(new Set(rendered)).toEqual(
      new Set(api.posts.slice(10).map(({ createdAt }) => createdAt)),
    );
  });

  it('keeps the loaded posts when the next part fails, and tries again', async () => {
    const api = new FakeApi();
    api.posts = manyPosts(12);
    const { user } = openHome(api);
    await findPost('Người Thử 10');

    api.fail(LIST, 503);
    await user.click(screen.getByRole('button', { name: 'Xem thêm bài đăng' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(LOAD_FAILED);
    expect(screen.getAllByRole('article')).toHaveLength(10);

    api.repair();
    await user.click(screen.getByRole('button', { name: 'Xem thêm bài đăng' }));
    expect(await findPost('Người Thử 12')).toBeInTheDocument();
  });

  it('shows names and captions as typed, and runs nothing', async () => {
    const author = '<b>Bác</b> \u202eThử';
    const caption =
      '<script>window.ran = true</script>\n<img src=x onerror="window.ran = true"> مرحبا';
    const api = new FakeApi();
    api.posts = [fakePost({ author, caption })];
    openHome(api);

    const post = await findPost(author);
    expect(within(post).getByText(author)).toBeInTheDocument();
    expect(
      within(post).getByText((_, element) => element?.textContent === caption),
    ).toBeInTheDocument();
    expect(post.querySelector('script, b, img[src="x"]')).toBeNull();
    expect(window).not.toHaveProperty('ran');
  });

  it('opens a photo in the viewer among the ready photos of its post', async () => {
    const api = new FakeApi();
    api.posts = [
      fakePost({
        id: 'trip',
        photos: [
          { id: 'trip-1', state: 'Processing', width: null, height: null },
          ...readyPhotos('trip', 3).slice(1),
        ],
      }),
    ];
    const { user } = openHome(api);

    const post = await findPost('Cô Thử');
    const open = within(post).getByRole('button', { name: 'Mở Ảnh 3' });
    await user.click(open);

    const viewer = await screen.findByRole('dialog', { name: 'Trình xem ảnh' });
    expect(within(viewer).getByText('2 / 2')).toBeInTheDocument();
    // Only the timeline leads from a photo to its post
    expect(
      within(viewer).queryByRole('button', { name: 'Xem bài đăng' }),
    ).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(open).toHaveFocus());
  });
});

describe('the photos of the first post come first', () => {
  function openTwoPosts(first = readyPhotos('a', 3)) {
    const api = new FakeApi();
    api.posts = [
      fakePost({ id: 'a', author: 'Cô Thử', photos: first }),
      fakePost({ id: 'b', author: 'Chú Thử', photos: readyPhotos('b', 2) }),
    ];
    return openHome(api);
  }

  async function findPhotos() {
    const first = within(await findPost('Cô Thử'));
    const other = within(await findPost('Chú Thử'));
    return { first: first.getAllByRole('img'), other };
  }

  it.each(['load', 'error'] as const)(
    'holds the others back until each has had its "%s"',
    async (event) => {
      openTwoPosts();
      const { first, other } = await findPhotos();

      for (const photo of first) {
        expect(photo).toHaveAttribute('loading', 'eager');
        expect(other.queryAllByRole('img')).toHaveLength(0);
        // The tile is there already, with its size and its button
        expect(
          other.getByRole('button', { name: 'Mở Ảnh 1' }),
        ).toBeInTheDocument();
        fireEvent[event](photo);
      }

      const released = other.getAllByRole('img');
      expect(released).toHaveLength(2);
      for (const photo of released) {
        expect(photo).toHaveAttribute('loading', 'lazy');
      }
    },
  );

  it('waits for 3 seconds at most', async () => {
    openTwoPosts();
    const { other } = await findPhotos();

    await new Promise((resolve) => setTimeout(resolve, 2000));
    expect(other.queryAllByRole('img')).toHaveLength(0);
    await waitFor(() => expect(other.getAllByRole('img')).toHaveLength(2), {
      timeout: 2000,
    });
  }, 8_000);

  it('holds nothing back when the first post has no ready photo', async () => {
    openTwoPosts([
      { id: 'busy', state: 'Processing', width: null, height: null },
    ]);

    const other = within(await findPost('Chú Thử'));
    expect(await other.findAllByRole('img')).toHaveLength(2);
  });

  it('holds nothing back when the person returns to the loaded posts', async () => {
    const { user } = openTwoPosts();
    const { first } = await findPhotos();
    for (const photo of first) {
      fireEvent.load(photo);
    }

    await user.click(
      within(await findPost('Chú Thử')).getByRole('link', { name: /lúc/ }),
    );
    await screen.findByRole('heading', { level: 1, name: 'Bài đăng' });
    window.history.back();

    await screen.findByRole('heading', { level: 1, name: HEADING });
    const other = within(await findPost('Chú Thử'));
    expect(other.getAllByRole('img')).toHaveLength(2);
  });
});

describe('photos in progress', () => {
  it('asks again for those posts only, every 3 seconds, and stops', async () => {
    const api = new FakeApi();
    api.posts = [
      fakePost({
        id: 'busy',
        author: 'Chú Thử',
        photos: [
          { id: 'busy-1', state: 'Processing', width: null, height: null },
        ],
      }),
      fakePost({ id: 'done', author: 'Cô Thử' }),
    ];
    openHome(api);

    const busy = await findPost('Chú Thử');
    expect(within(busy).getByText('Đang xử lý')).toBeInTheDocument();
    await new Promise((resolve) => setTimeout(resolve, 1500));
    expect(api.countOf('GET /api/posts/busy')).toBe(0);

    api.posts = [
      fakePost({
        id: 'busy',
        author: 'Chú Thử',
        photos: [{ id: 'busy-1', state: 'Ready', width: 800, height: 600 }],
      }),
      api.posts[1]!,
    ];
    expect(
      await within(busy).findByRole(
        'img',
        { name: 'Ảnh 1' },
        { timeout: 4500 },
      ),
    ).toBeInTheDocument();

    const asked = api.countOf('GET /api/posts/busy');
    expect(asked).toBeGreaterThan(0);
    await new Promise((resolve) => setTimeout(resolve, 3200));
    expect(api.countOf('GET /api/posts/busy')).toBe(asked);
    expect(api.countOf('GET /api/posts/done')).toBe(0);
    expect(api.countOf(LIST)).toBe(1);
  }, 12_000);

  it('removes a post that is gone while its photos are in progress', async () => {
    const api = new FakeApi();
    api.posts = [
      fakePost({
        id: 'busy',
        author: 'Chú Thử',
        photos: [
          { id: 'busy-1', state: 'Processing', width: null, height: null },
        ],
      }),
    ];
    openHome(api);
    await findPost('Chú Thử');

    api.posts = [];
    await waitFor(
      () =>
        expect(
          screen.queryByRole('article', { name: 'Bài đăng của Chú Thử' }),
        ).not.toBeInTheDocument(),
      { timeout: 4500 },
    );
  }, 8_000);
});

describe('the Tết banner', () => {
  // Only the date is set; the timers stay real
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is not shown out of season', async () => {
    vi.setSystemTime('2027-02-20T17:00:00Z');
    openHome();

    expect(await screen.findByText(EMPTY)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: HEADING }),
    ).toBeInTheDocument();
    expect(screen.queryByText(GREETING)).not.toBeInTheDocument();
  });

  it('greets in season, above the only heading of the page', async () => {
    vi.setSystemTime('2027-01-29T17:00:00Z');
    openHome();

    expect(await screen.findByText(EMPTY)).toBeInTheDocument();
    expect(screen.getByText(GREETING)).toBeInTheDocument();
    expect(screen.getAllByRole('heading', { level: 1 })).toEqual([
      screen.getByRole('heading', { level: 1, name: HEADING }),
    ]);
  });

  it('gives its heading the focus after a post is deleted', async () => {
    vi.setSystemTime('2027-02-06T05:00:00Z');
    const api = new FakeApi();
    api.posts = [fakePost({ author: 'Cô Thử', canDelete: true })];
    const { user } = openHome(api);

    await user.click(
      within(await findPost('Cô Thử')).getByRole('button', {
        name: 'Tùy chọn bài đăng',
      }),
    );
    await user.click(await screen.findByRole('menuitem', { name: 'Xóa' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Xóa bài đăng này?',
    });
    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }));

    await waitFor(() =>
      expect(screen.queryByRole('article')).not.toBeInTheDocument(),
    );
    expect(screen.getByText(GREETING)).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { level: 1, name: HEADING }),
      ).toHaveFocus(),
    );
  });
});

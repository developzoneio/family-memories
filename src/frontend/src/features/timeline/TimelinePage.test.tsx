import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  FakeApi,
  type FakePhoto,
  type FakePost,
  fakePost,
  MEMBER,
} from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const LIST = 'GET /api/timeline';
const MONTHS = 'GET /api/timeline/months';
const TITLE = 'Dòng thời gian';
const GO_TO_MONTH = 'Đến tháng…';
const LATEST = 'Về mới nhất';
const MORE = 'Xem thêm';
const LOAD_FAILED =
  'Chưa tải được dòng thời gian. Vui lòng kiểm tra mạng rồi thử lại.';
const EMPTY =
  'Chưa có ảnh nào. Khi cả nhà đăng bài có ảnh, ảnh sẽ hiện ở đây theo từng ngày.';
const MONDAY = 'Thứ Hai, 10 tháng 2';
const NEWEST = 'Thứ Hai, 31 tháng 3';

/**
 * jsdom lays nothing out, so the tests say how wide the list is and how large the screen is. A phone, unless said
 * otherwise. The height of the screen is jsdom's own, 768 px.
 */
function useScreen({ list = 328, viewport = 360, height = 768 } = {}) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(list);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(640);
  vi.stubGlobal('innerWidth', viewport);
  vi.stubGlobal('innerHeight', height);
}

function openTimeline(
  posts: FakePost[],
  { path = '/timeline', api = new FakeApi() } = {},
) {
  api.session = MEMBER;
  api.posts = posts;
  return { api, ...renderApp(path, api) };
}

function photosOf(id: string, count: number): FakePhoto[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `${id}-${index + 1}`,
    state: 'Ready',
    width: 4000,
    height: 3000,
  }));
}

/** An invented post of one day with ready photos. */
function dayPost(
  id: string,
  date: string,
  count = 1,
  changes: Partial<FakePost> = {},
): FakePost {
  return fakePost({
    id,
    date,
    author: `Người ${id}`,
    photos: photosOf(id, count),
    ...changes,
  });
}

function dayBefore(start: string, back: number) {
  const [year, month, day] = start.split('-').map(Number);
  return new Date(Date.UTC(year!, month! - 1, day! - back))
    .toISOString()
    .slice(0, 10);
}

/** One post a day, newest first: `p00` is the newest, and the day before `2025-03-31` comes next. */
function postsOfManyDays(count: number) {
  return Array.from({ length: count }, (_, index) =>
    dayPost(
      `p${String(index).padStart(2, '0')}`,
      dayBefore('2025-03-31', index),
    ),
  );
}

function headings() {
  return screen
    .getAllByRole('heading')
    .map((heading) => [Number(heading.tagName.slice(1)), heading.textContent]);
}

function dayLists(day: string) {
  return screen.getAllByRole('list', { name: `Ảnh ngày ${day}` });
}

/** The photos of a day in the order of the page, by the file they show. */
function dayFiles(day: string) {
  return dayLists(day)
    .flatMap((list) => within(list).getAllByRole('listitem'))
    .map((tile) => {
      const src = tile.querySelector('img')?.getAttribute('src') ?? null;
      return src?.replace('/api/photos/', '').replace('/small', '') ?? null;
    });
}

function region() {
  return screen.getByRole('region', { name: 'Ảnh theo ngày' });
}

/** The end of the list comes near whenever `near` is called, as the browser would tell. */
function simulateEndNear() {
  const observers = new Set<{ callback: IntersectionObserverCallback }>();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      readonly callback: IntersectionObserverCallback;

      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }

      observe() {
        observers.add(this);
      }

      unobserve() {}

      disconnect() {
        observers.delete(this);
      }
    },
  );

  return {
    count: () => observers.size,
    near() {
      for (const observer of [...observers]) {
        observer.callback(
          [{ isIntersecting: true } as IntersectionObserverEntry],
          observer as unknown as IntersectionObserver,
        );
      }
    },
  };
}

/** Moves the page as a person scrolling would. */
function scrollTo(top: number) {
  vi.stubGlobal('scrollY', top);
  act(() => {
    window.dispatchEvent(new Event('scroll'));
  });
}

describe('the headings of the timeline', () => {
  it('groups the photos by month and day of the date of the post, newest first', async () => {
    useScreen();
    openTimeline([
      dayPost('a', '2025-03-02', 2),
      dayPost('b', '2025-02-10'),
      dayPost('c', '2025-02-10', 2),
      dayPost('d', '2025-02-08'),
    ]);

    await screen.findByRole('heading', { level: 2, name: 'Tháng 3, 2025' });
    expect(headings()).toEqual([
      [1, TITLE],
      [2, 'Tháng 3, 2025'],
      [3, 'Chủ Nhật, 2 tháng 3'],
      [2, 'Tháng 2, 2025'],
      [3, MONDAY],
      [3, 'Thứ Bảy, 8 tháng 2'],
    ]);
    expect(dayFiles('Chủ Nhật, 2 tháng 3')).toEqual(['a-1', 'a-2']);
    expect(dayFiles('Thứ Bảy, 8 tháng 2')).toEqual(['d-1']);
  });

  it('puts the photos of the posts of one day in the order of the API, and each post in its own order', async () => {
    useScreen();
    // The API orders the posts of one day by their ID, newest first
    openTimeline([
      dayPost('b', '2025-02-10', 2),
      dayPost('c', '2025-02-10', 2),
    ]);

    await screen.findByRole('heading', { level: 3, name: MONDAY });
    expect(dayFiles(MONDAY)).toEqual(['c-1', 'c-2', 'b-1', 'b-2']);
  });

  it('starts a new month heading at the turn of the year', async () => {
    useScreen();
    openTimeline([
      dayPost('a', '2025-01-02'),
      dayPost('b', '2024-12-31'),
      dayPost('c', '2024-12-01'),
    ]);

    await screen.findByRole('heading', {
      level: 3,
      name: 'Thứ Năm, 2 tháng 1',
    });
    expect(headings()).toEqual([
      [1, TITLE],
      [2, 'Tháng 1, 2025'],
      [3, 'Thứ Năm, 2 tháng 1'],
      [2, 'Tháng 12, 2024'],
      [3, 'Thứ Ba, 31 tháng 12'],
      [3, 'Chủ Nhật, 1 tháng 12'],
    ]);
  });

  it('shows the photos as square tiles of the small rendition, three across on a phone', async () => {
    useScreen();
    openTimeline([dayPost('a', '2025-02-10', 7)]);

    await screen.findByRole('heading', { level: 3, name: MONDAY });
    expect(
      dayLists(MONDAY).map(
        (list) => within(list).getAllByRole('listitem').length,
      ),
    ).toEqual([3, 3, 1]);
    const image = within(dayLists(MONDAY)[0]!).getAllByRole('img')[0]!;
    expect(image).toHaveAttribute('src', '/api/photos/a-1/small');
    expect(image).not.toHaveAttribute('srcset');
    expect(image.className).toContain('object-cover');
  });

  it('shows five across on a wider screen', async () => {
    useScreen({ list: 720, viewport: 1280 });
    openTimeline([dayPost('a', '2025-02-10', 7)]);

    await screen.findByRole('heading', { level: 3, name: MONDAY });
    expect(
      dayLists(MONDAY).map(
        (list) => within(list).getAllByRole('listitem').length,
      ),
    ).toEqual([5, 2]);
  });

  it('names every photo of a list by its place in the day', async () => {
    useScreen();
    openTimeline([dayPost('a', '2025-02-10', 4)]);

    await screen.findByRole('heading', { level: 3, name: MONDAY });
    const tiles = dayLists(MONDAY).flatMap((list) =>
      within(list).getAllByRole('listitem'),
    );
    expect(tiles.map((tile) => tile.getAttribute('aria-posinset'))).toEqual([
      '1',
      '2',
      '3',
      '4',
    ]);
    expect(tiles.map((tile) => tile.getAttribute('aria-setsize'))).toEqual([
      '4',
      '4',
      '4',
      '4',
    ]);
    expect(
      screen
        .getAllByRole('button', { name: /^Mở Ảnh \d$/ })
        .map((button) => button.getAttribute('aria-label')),
    ).toEqual(['Mở Ảnh 1', 'Mở Ảnh 2', 'Mở Ảnh 3', 'Mở Ảnh 4']);
  });
});

describe('loading the timeline', () => {
  it('says that it is loading', async () => {
    useScreen();
    const api = new FakeApi();
    const release = api.hold(LIST);
    openTimeline([dayPost('a', '2025-02-10')], { api });

    expect(await screen.findByText('Đang tải dòng thời gian…')).toHaveAttribute(
      'role',
      'status',
    );
    release();
    expect(
      await screen.findByRole('heading', { level: 3, name: MONDAY }),
    ).toBeInTheDocument();
  });

  it('explains an error and loads again with "Thử lại"', async () => {
    useScreen();
    const api = new FakeApi();
    api.fail(LIST, 503);
    const { user } = openTimeline([dayPost('a', '2025-02-10')], { api });

    expect(await screen.findByRole('alert')).toHaveTextContent(LOAD_FAILED);
    expect(screen.queryByText(/503/)).not.toBeInTheDocument();
    api.repair();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(
      await screen.findByRole('heading', { level: 3, name: MONDAY }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('says that there are no photos yet, and offers no jump', async () => {
    useScreen();
    openTimeline([]);

    expect(await screen.findByText(EMPTY)).toBeInTheDocument();
    expect(
      screen.getByRole('heading', { level: 1, name: TITLE }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: GO_TO_MONTH }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: LATEST }),
    ).not.toBeInTheDocument();
  });

  it('says something else when a chosen month has nothing from it backwards', async () => {
    useScreen();
    openTimeline([dayPost('a', '2025-03-02')], {
      path: '/timeline?month=2020-01',
    });

    expect(
      await screen.findByText('Từ tháng 1, 2020 trở về trước chưa có ảnh nào.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(EMPTY)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: LATEST })).toBeInTheDocument();
  });

  it('loads 20 posts at a time when the end comes near', async () => {
    useScreen();
    const end = simulateEndNear();
    const { api } = openTimeline(postsOfManyDays(45));
    await screen.findByRole('heading', { level: 3, name: NEWEST });
    await waitFor(() => expect(end.count()).toBe(1));
    expect(api.countOf(LIST)).toBe(1);

    act(() => end.near());
    await waitFor(() => expect(api.countOf(LIST)).toBe(2));
    await waitFor(() => expect(end.count()).toBe(1));
    act(() => end.near());
    await waitFor(() => expect(api.countOf(LIST)).toBe(3));

    expect(
      api.requests
        .filter(({ path }) => path === '/api/timeline')
        .map(({ query }) => query ?? ''),
    ).toEqual(['', '?after=2025-03-12_p19', '?after=2025-02-20_p39']);
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: MORE }),
      ).not.toBeInTheDocument(),
    );
  });

  it('loads the next part with "Xem thêm", and after an error only that button loads', async () => {
    useScreen();
    const end = simulateEndNear();
    const { api, user } = openTimeline(postsOfManyDays(45));
    await screen.findByRole('heading', { level: 3, name: NEWEST });

    api.fail(LIST, 503);
    await user.click(screen.getByRole('button', { name: MORE }));
    expect(await screen.findByRole('alert')).toHaveTextContent(LOAD_FAILED);
    const asked = api.countOf(LIST);

    // The end is near, but the list waits for the button
    act(() => end.near());
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(api.countOf(LIST)).toBe(asked);

    api.repair();
    await user.click(screen.getByRole('button', { name: MORE }));
    await waitFor(() => expect(api.countOf(LIST)).toBe(asked + 1));
    await waitFor(() =>
      expect(screen.queryByRole('alert')).not.toBeInTheDocument(),
    );
    expect(api.requests.at(-1)?.query).toBe('?after=2025-03-12_p19');
  });

  it('shows a post once, also when two parts of the list hold it', async () => {
    useScreen({ height: 5000 });
    // One day of 25 posts: the API starts the second part after the 20th
    const posts = Array.from({ length: 25 }, (_, index) =>
      dayPost(`q${String(index + 1).padStart(2, '0')}`, '2025-03-10'),
    );
    const { api, user } = openTimeline(posts);
    await screen.findByRole('heading', {
      level: 3,
      name: 'Thứ Hai, 10 tháng 3',
    });
    expect(dayFiles('Thứ Hai, 10 tháng 3')).toHaveLength(20);

    // Someone changes the date of a post that the first part holds, so the second part holds it as well
    api.posts = api.posts.map((post) =>
      post.id === 'q20' ? { ...post, date: '2024-01-01' } : post,
    );
    await user.click(screen.getByRole('button', { name: MORE }));

    await screen.findByRole('heading', {
      level: 3,
      name: 'Thứ Hai, 1 tháng 1',
    });
    expect(
      document.querySelectorAll('img[src="/api/photos/q20-1/small"]'),
    ).toHaveLength(1);
    expect(dayFiles('Thứ Hai, 1 tháng 1')).toEqual(['q20-1']);
    expect(dayFiles('Thứ Hai, 10 tháng 3')).toHaveLength(24);
  });
});

describe('jumping to a month', () => {
  const POSTS = [
    dayPost('a', '2025-03-02'),
    dayPost('b', '2025-02-10'),
    dayPost('c', '2025-02-01'),
    dayPost('d', '2024-12-24'),
  ];

  it('offers the years as headings and only the months that have photos', async () => {
    useScreen();
    const { user } = openTimeline(POSTS);
    await screen.findByRole('heading', { level: 3, name: MONDAY });

    await user.click(screen.getByRole('button', { name: GO_TO_MONTH }));

    const dialog = await screen.findByRole('dialog', {
      name: 'Chọn tháng cần xem',
    });
    expect(
      await within(dialog).findAllByRole('heading', { level: 3 }),
    ).toHaveLength(2);
    expect(
      within(dialog)
        .getAllByRole('heading', { level: 3 })
        .map((year) => year.textContent),
    ).toEqual(['2025', '2024']);
    expect(
      within(dialog)
        .getAllByRole('button', { name: /^Tháng/ })
        .map((month) => month.getAttribute('aria-label')),
    ).toEqual(['Tháng 3, 2025', 'Tháng 2, 2025', 'Tháng 12, 2024']);
    expect(within(dialog).getByText('Tháng 12')).toBeInTheDocument();
  });

  it('goes to the month, starts the list there, and puts the month in the address', async () => {
    useScreen();
    const { api, user, router } = openTimeline(POSTS);
    await screen.findByRole('heading', { level: 2, name: 'Tháng 3, 2025' });

    await user.click(screen.getByRole('button', { name: GO_TO_MONTH }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Chọn tháng cần xem',
    });
    await user.click(
      await within(dialog).findByRole('button', { name: 'Tháng 2, 2025' }),
    );

    await waitFor(() =>
      expect(
        screen.queryByRole('heading', { level: 2, name: 'Tháng 3, 2025' }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen
        .getAllByRole('heading', { level: 2 })
        .map((heading) => heading.textContent),
    ).toEqual(['Tháng 2, 2025', 'Tháng 12, 2024']);
    expect(router.state.location.pathname).toBe('/timeline');
    expect(router.state.location.search).toBe('?month=2025-02');
    expect(
      api.requests
        .filter(({ path }) => path === '/api/timeline')
        .map(({ query }) => query ?? ''),
    ).toEqual(['', '?month=2025-02']);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: GO_TO_MONTH })).toHaveFocus(),
    );
  });

  it('explains an error in the list of months, and asks again', async () => {
    useScreen();
    const api = new FakeApi();
    api.fail(MONTHS, 503);
    const { user } = openTimeline(POSTS, { api });
    await screen.findByRole('heading', { level: 3, name: MONDAY });

    await user.click(screen.getByRole('button', { name: GO_TO_MONTH }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Chọn tháng cần xem',
    });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Chưa tải được danh sách tháng. Vui lòng thử lại.',
    );
    api.repair();
    await user.click(within(dialog).getByRole('button', { name: 'Thử lại' }));

    expect(
      await within(dialog).findByRole('button', { name: 'Tháng 3, 2025' }),
    ).toBeInTheDocument();
  });

  it('starts at the month of the address', async () => {
    useScreen();
    const { api } = openTimeline(POSTS, { path: '/timeline?month=2025-02' });

    await screen.findByRole('heading', { level: 3, name: MONDAY });
    expect(
      screen.queryByRole('heading', { name: 'Tháng 3, 2025' }),
    ).not.toBeInTheDocument();
    expect(
      api.requests.find(({ path }) => path === '/api/timeline')?.query,
    ).toBe('?month=2025-02');
    expect(screen.getByRole('button', { name: LATEST })).toBeInTheDocument();
  });

  it.each(['2025-13', '2025-2', '', 'abc', '0000-01'])(
    'shows the newest photos for the month "%s", and replaces it in the address',
    async (month) => {
      useScreen();
      const { api, router } = openTimeline(POSTS, {
        path: `/timeline?month=${month}`,
      });

      expect(
        await screen.findByRole('heading', { level: 2, name: 'Tháng 3, 2025' }),
      ).toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
      await waitFor(() => expect(router.state.location.search).toBe(''));
      expect(router.state.historyAction).toBe('REPLACE');
      expect(
        api.requests
          .filter(({ path }) => path === '/api/timeline')
          .map(({ query }) => query ?? ''),
      ).toEqual(['']);
    },
  );

  it('goes back to the newest photos with "Về mới nhất"', async () => {
    useScreen();
    const { user, router } = openTimeline(POSTS, {
      path: '/timeline?month=2025-02',
    });
    await screen.findByRole('heading', { level: 3, name: MONDAY });

    await user.click(screen.getByRole('button', { name: LATEST }));

    expect(
      await screen.findByRole('heading', { level: 2, name: 'Tháng 3, 2025' }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/timeline');
    expect(router.state.location.search).toBe('');
  });

  it('scrolls to the top with "Về mới nhất" when it is already at the newest', async () => {
    useScreen();
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const { user } = openTimeline(POSTS);
    await screen.findByRole('heading', { level: 3, name: MONDAY });
    scroll.mockClear();

    await user.click(screen.getByRole('button', { name: LATEST }));

    expect(scroll).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
  });

  it('keeps what each address had loaded when the person goes back', async () => {
    useScreen();
    const { api, user } = openTimeline(postsOfManyDays(45));
    await screen.findByRole('heading', { level: 3, name: NEWEST });
    await user.click(screen.getByRole('button', { name: MORE }));
    await waitFor(() => expect(api.countOf(LIST)).toBe(2));
    await waitFor(() => expect(region().style.height).not.toBe(''));
    const twoParts = await waitFor(() => {
      const height = region().style.height;
      // The second part has made the list higher than the first alone would
      expect(Number.parseFloat(height)).toBeGreaterThan(6000);
      return height;
    });

    await user.click(screen.getByRole('button', { name: GO_TO_MONTH }));
    const dialog = await screen.findByRole('dialog', {
      name: 'Chọn tháng cần xem',
    });
    await user.click(
      await within(dialog).findByRole('button', { name: 'Tháng 2, 2025' }),
    );
    await waitFor(() => expect(api.countOf(LIST)).toBe(3));

    window.history.back();
    await waitFor(() => expect(window.location.search).toBe(''));
    await screen.findByRole('heading', { level: 2, name: 'Tháng 3, 2025' });
    expect(region().style.height).toBe(twoParts);
    expect(api.countOf(LIST)).toBe(3);
  });
});

describe('going to a post and back', () => {
  it('keeps the loaded parts and the height of the list, and asks for nothing again', async () => {
    useScreen();
    const posts = postsOfManyDays(45);
    posts[0] = dayPost('p00', '2025-03-31', 1, {
      photos: [{ id: 'p00-1', state: 'Failed', width: null, height: null }],
    });
    const { api, user, router } = openTimeline(posts);
    await screen.findByRole('heading', { level: 3, name: NEWEST });
    await user.click(screen.getByRole('button', { name: MORE }));
    await waitFor(() => expect(api.countOf(LIST)).toBe(2));
    const before = await waitFor(() => {
      const height = region().style.height;
      expect(Number.parseFloat(height)).toBeGreaterThan(6000);
      return height;
    });

    await user.click(
      screen.getByRole('link', { name: 'Không xử lý được ảnh này' }),
    );
    await screen.findByRole('heading', { level: 1, name: 'Bài đăng' });
    window.history.back();

    await screen.findByRole('heading', { level: 3, name: NEWEST });
    expect(router.state.location.pathname).toBe('/timeline');
    expect(region().style.height).toBe(before);
    expect(api.countOf(LIST)).toBe(2);
    expect(screen.getByRole('button', { name: MORE })).toBeInTheDocument();
  });
});

describe('opening the timeline', () => {
  it('starts with the newest photos when it is opened from the menu again', async () => {
    useScreen();
    const { api, user } = openTimeline(postsOfManyDays(45));
    await screen.findByRole('heading', { level: 3, name: NEWEST });
    await user.click(screen.getByRole('button', { name: MORE }));
    await waitFor(() => expect(api.countOf(LIST)).toBe(2));

    await user.click(screen.getAllByRole('link', { name: 'Trang chủ' })[0]!);
    await screen.findByRole('heading', {
      level: 1,
      name: 'Bài đăng của cả nhà',
    });
    await user.click(screen.getAllByRole('link', { name: TITLE })[0]!);

    await screen.findByRole('heading', { level: 1, name: TITLE });
    await waitFor(() => expect(api.countOf(LIST)).toBe(3));
    expect(api.requests.at(-1)?.query).toBeUndefined();
    expect(
      await screen.findByRole('button', { name: MORE }),
    ).toBeInTheDocument();
  });

  it('shows the entry page to someone who is not signed in', async () => {
    const api = new FakeApi();
    renderApp('/timeline', api);

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Chào mừng đến với Family Memories',
      }),
    ).toBeInTheDocument();
    expect(api.countOf(LIST)).toBe(0);
  });

  it('is in the menu as a link', async () => {
    useScreen();
    const { user, router } = openTimeline([dayPost('a', '2025-02-10')], {
      path: '/',
    });
    await screen.findByRole('heading', {
      level: 1,
      name: 'Bài đăng của cả nhà',
    });

    const links = screen.getAllByRole('link', { name: TITLE });
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/timeline',
      '/timeline',
    ]);
    await user.click(links[0]!);

    expect(
      await screen.findByRole('heading', { level: 3, name: MONDAY }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/timeline');
  });
});

describe('only the rows near the screen are in the page', () => {
  /** Three months of 20 days, one photo a day: 20 days make one part of the list. */
  function sixtyDays() {
    return ['03', '02', '01'].flatMap((month) =>
      Array.from({ length: 20 }, (_, index) =>
        dayPost(
          `${month}-${index}`,
          `2025-${month}-${String(20 - index).padStart(2, '0')}`,
        ),
      ),
    );
  }

  const TILE = (328 - 2 * 4) / 3;

  async function loadEverything(user: ReturnType<typeof openTimeline>['user']) {
    await screen.findByRole('heading', {
      level: 3,
      name: 'Thứ Năm, 20 tháng 3',
    });
    await user.click(screen.getByRole('button', { name: MORE }));
    await user.click(await screen.findByRole('button', { name: MORE }));
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: MORE }),
      ).not.toBeInTheDocument(),
    );
  }

  it('has the whole height of the loaded part at once, and renders a few of its rows', async () => {
    useScreen();
    openTimeline(sixtyDays());

    await screen.findByRole('heading', {
      level: 3,
      name: 'Thứ Năm, 20 tháng 3',
    });
    // One month heading of 3.5 rem, and for each of 20 days a heading of 2.75 rem and a row of tiles with a gap
    const expected = 56 + 20 * 44 + 20 * (TILE + 4);
    expect(Number.parseFloat(region().style.height)).toBeCloseTo(expected, 0);
    expect(screen.getAllByRole('img').length).toBeGreaterThan(0);
    expect(screen.getAllByRole('img').length).toBeLessThan(15);
  });

  it('renders the rows that come near as the page moves, and not those that left', async () => {
    useScreen();
    const { user } = openTimeline(sixtyDays());
    await loadEverything(user);
    const expected = 3 * 56 + 60 * 44 + 60 * (TILE + 4);
    expect(Number.parseFloat(region().style.height)).toBeCloseTo(expected, 0);
    expect(
      document.querySelector('img[src="/api/photos/03-0-1/small"]'),
    ).not.toBeNull();
    expect(
      document.querySelector('img[src="/api/photos/01-19-1/small"]'),
    ).toBeNull();

    scrollTo(expected - 900);

    await waitFor(() =>
      expect(
        document.querySelector('img[src="/api/photos/01-19-1/small"]'),
      ).not.toBeNull(),
    );
    expect(
      document.querySelector('img[src="/api/photos/03-0-1/small"]'),
    ).toBeNull();
    expect(screen.getAllByRole('img').length).toBeLessThan(25);
  });

  it('stops loading the photos that leave the page unfinished, and leaves the finished ones alone', async () => {
    useScreen();
    openTimeline(postsOfManyDays(20));
    await screen.findByRole('heading', { level: 3, name: NEWEST });
    const [unfinished, finished] = screen.getAllByRole<HTMLImageElement>('img');
    vi.spyOn(unfinished!, 'complete', 'get').mockReturnValue(false);
    vi.spyOn(finished!, 'complete', 'get').mockReturnValue(true);

    // Still in the page: the photo keeps loading
    scrollTo(1);
    expect(unfinished).toHaveAttribute('src');

    scrollTo(2500);
    await waitFor(() => expect(unfinished).not.toBeInTheDocument());
    expect(finished).not.toBeInTheDocument();
    expect(unfinished).not.toHaveAttribute('src');
    expect(finished).toHaveAttribute('src');

    // Back again: it is asked for anew
    scrollTo(0);
    await screen.findByRole('heading', { level: 3, name: NEWEST });
    for (const image of screen.getAllByRole('img')) {
      expect(image).toHaveAttribute('src');
    }
  });

  it('keeps the row that has the focus', async () => {
    useScreen();
    const { user } = openTimeline(sixtyDays());
    await loadEverything(user);
    const [first, other] = screen.getAllByRole('button', { name: 'Mở Ảnh 1' });
    act(() => first!.focus());
    expect(first).toHaveFocus();

    scrollTo(6000);
    await waitFor(() => expect(other).not.toBeInTheDocument());

    expect(first).toBeInTheDocument();
    expect(first).toHaveFocus();
  });
});

describe('photos in progress and photos that failed', () => {
  it('shows "Đang xử lý", and a link to the post for a photo that failed, also for its author', async () => {
    useScreen();
    openTimeline([
      dayPost('mine', '2025-02-10', 1, {
        author: MEMBER.name,
        canEdit: true,
        canDelete: true,
        photos: [
          { id: 'mine-1', state: 'Failed', width: null, height: null },
          { id: 'mine-2', state: 'Ready', width: 800, height: 600 },
        ],
      }),
      dayPost('other', '2025-02-10', 1, {
        photos: [
          { id: 'other-1', state: 'Processing', width: null, height: null },
          { id: 'other-2', state: 'Failed', width: null, height: null },
        ],
      }),
    ]);

    await screen.findByRole('heading', { level: 3, name: MONDAY });
    expect(screen.getByText('Đang xử lý')).toBeInTheDocument();
    const failed = screen.getAllByRole('link', {
      name: 'Không xử lý được ảnh này',
    });
    expect(failed.map((link) => link.getAttribute('href'))).toEqual([
      '/posts/other',
      '/posts/mine',
    ]);
    // Neither retrying nor deleting is on the tile: both are on the post
    expect(
      screen.queryByRole('button', { name: /Thử lại|Xóa/ }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /^Mở Ảnh/ })).toHaveLength(1);
  });

  it('goes to the post from a failed photo, and back', async () => {
    useScreen();
    const { user, router } = openTimeline([
      dayPost('other', '2025-02-10', 1, {
        photos: [{ id: 'other-1', state: 'Failed', width: null, height: null }],
      }),
    ]);

    await user.click(
      await screen.findByRole('link', { name: 'Không xử lý được ảnh này' }),
    );
    await screen.findByRole('heading', { level: 1, name: 'Bài đăng' });
    expect(router.state.location.pathname).toBe('/posts/other');
    window.history.back();

    expect(
      await screen.findByRole('heading', { level: 3, name: MONDAY }),
    ).toBeInTheDocument();
  });

  it('turns "Đang xử lý" into the photo without a reload, asking only for posts near the screen', async () => {
    useScreen();
    const busy = (id: string, date: string) =>
      dayPost(id, date, 1, {
        photos: [
          { id: `${id}-1`, state: 'Processing', width: null, height: null },
        ],
      });
    const api = new FakeApi();
    // The first day is on the screen, the last one is far below it
    const posts = [
      busy('near', '2025-03-31'),
      ...Array.from({ length: 18 }, (_, index) =>
        dayPost(`mid${index}`, dayBefore('2025-03-30', index)),
      ),
      busy('far', '2025-03-01'),
    ];
    openTimeline(posts, { api });
    await screen.findByRole('heading', { level: 3, name: NEWEST });
    expect(screen.getByText('Đang xử lý')).toBeInTheDocument();

    api.posts = api.posts.map((post) =>
      post.id === 'near'
        ? {
            ...post,
            photos: [{ id: 'near-1', state: 'Ready', width: 800, height: 600 }],
          }
        : post,
    );

    await waitFor(
      () =>
        expect(
          within(dayLists(NEWEST)[0]!).getByRole('button', {
            name: 'Mở Ảnh 1',
          }),
        ).toBeInTheDocument(),
      { timeout: 4500 },
    );
    expect(screen.queryByText('Đang xử lý')).not.toBeInTheDocument();
    expect(api.countOf('GET /api/posts/near')).toBeGreaterThan(0);
    expect(api.countOf('GET /api/posts/far')).toBe(0);
    // The list itself was asked for once
    expect(api.countOf(LIST)).toBe(1);
  }, 12_000);
});

describe('the viewer over a day', () => {
  const DAY = [
    dayPost('c', '2025-02-10', 1, {
      photos: [
        { id: 'c-1', state: 'Ready', width: 800, height: 600 },
        { id: 'c-2', state: 'Processing', width: null, height: null },
      ],
    }),
    dayPost('b', '2025-02-10', 2),
    dayPost('d', '2025-02-08', 2),
  ];

  async function openThird(user: ReturnType<typeof openTimeline>['user']) {
    const open = await screen.findByRole('button', { name: 'Mở Ảnh 3' });
    await user.click(open);
    const viewer = await screen.findByRole('dialog', { name: 'Trình xem ảnh' });
    return { open, viewer };
  }

  it('moves through the ready photos of that day across its posts, and stops at its ends', async () => {
    useScreen();
    const { user } = openTimeline(DAY);

    const { viewer } = await openThird(user);
    // c-1, then b-1 and b-2; c-2 is still being processed, and the photos of the 8th are another day
    expect(within(viewer).getByText('2 / 3')).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(await within(viewer).findByText('3 / 3')).toBeInTheDocument();
    await user.keyboard('{ArrowRight}');
    expect(within(viewer).getByText('3 / 3')).toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    await user.keyboard('{ArrowLeft}');
    expect(await within(viewer).findByText('1 / 3')).toBeInTheDocument();
    await user.keyboard('{ArrowLeft}');
    expect(within(viewer).getByText('1 / 3')).toBeInTheDocument();
  });

  it('returns the focus to the photo that was opened', async () => {
    useScreen();
    const { user } = openTimeline(DAY);
    const { open } = await openThird(user);

    await user.keyboard('{ArrowRight}');
    await user.keyboard('{Escape}');

    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Trình xem ảnh' }),
      ).not.toBeInTheDocument(),
    );
    await waitFor(() => expect(open).toHaveFocus());
  });

  it('goes to the post of the shown photo with "Xem bài đăng", and Back returns to the timeline without the viewer', async () => {
    useScreen();
    const { user, router } = openTimeline(DAY);
    const { viewer } = await openThird(user);
    await user.keyboard('{ArrowRight}');
    await within(viewer).findByText('3 / 3');

    await user.click(
      within(viewer).getByRole('button', { name: 'Xem bài đăng' }),
    );

    await screen.findByRole('heading', { level: 1, name: 'Bài đăng' });
    expect(router.state.location.pathname).toBe('/posts/b');
    expect(
      screen.queryByRole('dialog', { name: 'Trình xem ảnh' }),
    ).not.toBeInTheDocument();
    expect(
      await screen.findByRole('article', { name: 'Bài đăng của Người b' }),
    ).toBeInTheDocument();

    window.history.back();

    expect(
      await screen.findByRole('heading', { level: 3, name: MONDAY }),
    ).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/timeline');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(dayFiles(MONDAY)).toEqual(['c-1', null, 'b-1', 'b-2']);
  });

  it('offers "Xem bài đăng" for the photo that is shown, whichever post it is in', async () => {
    useScreen();
    const { user, router } = openTimeline(DAY);
    const { viewer } = await openThird(user);
    await user.keyboard('{ArrowLeft}');
    await within(viewer).findByText('1 / 3');

    await user.click(
      within(viewer).getByRole('button', { name: 'Xem bài đăng' }),
    );

    await screen.findByRole('heading', { level: 1, name: 'Bài đăng' });
    expect(router.state.location.pathname).toBe('/posts/c');
  });
});

describe('a post that changes', () => {
  const MENU = 'Tùy chọn bài đăng';

  /** Opens the post of the first photo of a day from the timeline. */
  async function openPostOf(
    user: ReturnType<typeof openTimeline>['user'],
    day: string,
  ) {
    await screen.findByRole('heading', { level: 3, name: day });
    await user.click(
      within(dayLists(day)[0]!).getByRole('button', { name: 'Mở Ảnh 1' }),
    );
    const viewer = await screen.findByRole('dialog', { name: 'Trình xem ảnh' });
    await user.click(
      within(viewer).getByRole('button', { name: 'Xem bài đăng' }),
    );
    return screen.findByRole('article');
  }

  const POSTS = [
    dayPost('a', '2025-03-02'),
    dayPost('own', '2025-02-10', 2, {
      author: MEMBER.name,
      canEdit: true,
      canDelete: true,
    }),
  ];

  it('moves its photos to the new day after the date was changed on the post, without asking for the list again', async () => {
    useScreen();
    const { api, user } = openTimeline(POSTS);
    await screen.findByRole('heading', { level: 3, name: MONDAY });
    await user.click(screen.getByRole('button', { name: GO_TO_MONTH }));
    const months = await screen.findByRole('dialog', {
      name: 'Chọn tháng cần xem',
    });
    expect(
      await within(months).findByRole('button', { name: 'Tháng 2, 2025' }),
    ).toBeInTheDocument();
    await user.keyboard('{Escape}');

    const card = await openPostOf(user, MONDAY);
    await user.click(within(card).getByRole('button', { name: MENU }));
    await user.click(await screen.findByRole('menuitem', { name: 'Sửa' }));
    const dialog = await screen.findByRole('dialog', { name: 'Sửa bài đăng' });
    fireEvent.change(within(dialog).getByLabelText('Ngày của bài đăng'), {
      target: { value: '2025-01-05' },
    });
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    window.history.back();

    await screen.findByRole('heading', {
      level: 3,
      name: 'Chủ Nhật, 5 tháng 1',
    });
    expect(headings()).toEqual([
      [1, TITLE],
      [2, 'Tháng 3, 2025'],
      [3, 'Chủ Nhật, 2 tháng 3'],
      [2, 'Tháng 1, 2025'],
      [3, 'Chủ Nhật, 5 tháng 1'],
    ]);
    expect(dayFiles('Chủ Nhật, 5 tháng 1')).toEqual(['own-1', 'own-2']);
    expect(api.countOf(LIST)).toBe(1);

    // The month of the old date has no photos left, and the new one has
    await user.click(screen.getByRole('button', { name: GO_TO_MONTH }));
    const fresh = await screen.findByRole('dialog', {
      name: 'Chọn tháng cần xem',
    });
    await waitFor(() =>
      expect(
        within(fresh).getByRole('button', { name: 'Tháng 1, 2025' }),
      ).toBeInTheDocument(),
    );
    expect(
      within(fresh).queryByRole('button', { name: 'Tháng 2, 2025' }),
    ).not.toBeInTheDocument();
  });

  it('takes the photos of a deleted post away, also after Back from its page', async () => {
    useScreen();
    const { api, user } = openTimeline(POSTS);
    await screen.findByRole('heading', { level: 3, name: MONDAY });

    const card = await openPostOf(user, MONDAY);
    await user.click(within(card).getByRole('button', { name: MENU }));
    await user.click(await screen.findByRole('menuitem', { name: 'Xóa' }));
    const confirm = await screen.findByRole('alertdialog', {
      name: 'Xóa bài đăng này?',
    });
    await user.click(within(confirm).getByRole('button', { name: 'Xóa' }));
    await screen.findByText('Đã xóa bài đăng.');
    window.history.back();

    await screen.findByRole('heading', { level: 1, name: TITLE });
    await screen.findByRole('heading', {
      level: 3,
      name: 'Chủ Nhật, 2 tháng 3',
    });
    expect(
      screen.queryByRole('heading', { name: MONDAY }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('heading', { name: 'Tháng 2, 2025' }),
    ).not.toBeInTheDocument();
    expect(api.countOf(LIST)).toBe(1);
  });
});

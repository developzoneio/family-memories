import { act, fireEvent, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FakeApi, fakePost, MEMBER } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

import { useKeptPhotos } from './use-kept-photos';

vi.mock(import('./use-kept-photos'), { spy: true });

type Watching<T> = { element: Element; tell: T };

const placeWatchers: Watching<(isNear: boolean) => void>[] = [];
const sizeWatchers: Watching<(width: number, height: number) => void>[] = [];

function forget<T>(watchers: Watching<T>[], element: Element) {
  const index = watchers.findIndex((each) => each.element === element);
  if (index >= 0) {
    watchers.splice(index, 1);
  }
}

/** jsdom has no layout: the tests say where a post is, and how large. */
function simulateObservers() {
  placeWatchers.length = 0;
  sizeWatchers.length = 0;
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      private readonly callback: IntersectionObserverCallback;

      constructor(callback: IntersectionObserverCallback) {
        this.callback = callback;
      }

      observe(element: Element) {
        placeWatchers.push({
          element,
          tell: (isNear) =>
            this.callback(
              [
                {
                  target: element,
                  isIntersecting: isNear,
                  boundingClientRect: new DOMRect(0, 5000, 300, 400),
                } as unknown as IntersectionObserverEntry,
              ],
              this as unknown as IntersectionObserver,
            ),
        });
      }

      unobserve(element: Element) {
        forget(placeWatchers, element);
      }

      disconnect() {}
    },
  );
  vi.stubGlobal(
    'ResizeObserver',
    class {
      private readonly callback: ResizeObserverCallback;

      constructor(callback: ResizeObserverCallback) {
        this.callback = callback;
      }

      observe(element: Element) {
        sizeWatchers.push({
          element,
          tell: (width, height) =>
            this.callback(
              [
                {
                  target: element,
                  contentRect: new DOMRect(0, 0, width, height),
                } as unknown as ResizeObserverEntry,
              ],
              this as unknown as ResizeObserver,
            ),
        });
      }

      unobserve(element: Element) {
        forget(sizeWatchers, element);
      }

      disconnect() {}
    },
  );
}

function openHome(prefix: string, count = 6) {
  const api = new FakeApi();
  api.session = MEMBER;
  api.posts = Array.from({ length: count }, (_, index) =>
    fakePost({
      id: `${prefix}-${index + 1}`,
      author: `Người Thử ${index + 1}`,
      createdAt: new Date(Date.now() - index * 60_000).toISOString(),
      photos: [
        {
          id: `${prefix}-photo-${index + 1}`,
          state: 'Ready',
          width: 4000,
          height: 3000,
        },
      ],
    }),
  );
  return renderApp('/', api);
}

const cardName = (number: number) => `Bài đăng của Người Thử ${number}`;
const findCard = (number: number) =>
  screen.findByRole('article', { name: cardName(number) });
const queryCard = (number: number) =>
  screen.queryByRole('article', { name: cardName(number) });

/** The place of a post in the list, also while its content is not there. */
function placeOf(number: number) {
  const list = screen.getAllByRole('article')[0]!.closest('li')!.parentElement!;
  return list.children[number - 1] as HTMLLIElement;
}

async function move(number: number, isNear: boolean) {
  const place = placeOf(number);
  await act(async () => {
    for (const { element, tell } of [...placeWatchers]) {
      if (element === place) {
        tell(isNear);
      }
    }
  });
}

async function resize(number: number, width: number, height: number) {
  const place = placeOf(number);
  await act(async () => {
    for (const { element, tell } of [...sizeWatchers]) {
      if (element === place) {
        tell(width, height);
      }
    }
  });
}

const heightOf = (number: number) =>
  Number.parseFloat(placeOf(number).style.height);

describe('the posts near the screen', () => {
  beforeEach(simulateObservers);

  it('shows the first three at once, and only a place for the others', async () => {
    openHome('first');

    expect(await findCard(3)).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(placeOf(1).parentElement?.children).toHaveLength(6);
    expect(placeOf(4)).toBeEmptyDOMElement();
    expect(heightOf(4)).toBeGreaterThan(100);
  });

  it('puts a post into the page when it comes near, and takes it out when it leaves', async () => {
    openHome('near');
    await findCard(1);

    await move(5, true);
    expect(await findCard(5)).toBeInTheDocument();
    expect(placeOf(5).style.height).toBe('');

    await resize(5, 328, 517);
    await move(5, false);
    expect(queryCard(5)).not.toBeInTheDocument();
    expect(heightOf(5)).toBe(517);
  });

  it('keeps a post that was tapped', async () => {
    openHome('tapped');
    const card = await findCard(2);

    fireEvent.click(within(card).getByText('Người Thử 2'));
    await move(1, false);
    await move(2, false);

    expect(queryCard(1)).not.toBeInTheDocument();
    expect(queryCard(2)).toBe(card);
  });

  it('keeps a post that has the keyboard focus', async () => {
    openHome('focused');
    const card = await findCard(2);

    act(() => within(card).getByRole('link').focus());
    await move(2, false);

    expect(queryCard(2)).toBe(card);
    expect(within(card).getByRole('link')).toHaveFocus();
  });

  it('hands over the photos of a post that leaves, so that they stay in memory', async () => {
    const keep = vi.fn();
    vi.mocked(useKeptPhotos).mockReturnValue(keep);
    openHome('photos');
    const image = within(await findCard(1)).getByRole('img');
    keep.mockClear();

    await move(1, false);

    expect(keep).toHaveBeenCalledExactlyOnceWith('photos-photo-1', image);
  });

  it('knows the heights again when the person comes back', async () => {
    const { user } = openHome('back');
    await findCard(3);
    for (const [number, height] of [
      [1, 610],
      [2, 420],
      [3, 530],
    ] as const) {
      await resize(number, 328, height);
    }

    await user.click(within(await findCard(2)).getByRole('link'));
    await screen.findByRole('heading', { level: 1, name: 'Bài đăng' });
    window.history.back();
    await screen.findByRole('heading', {
      level: 1,
      name: 'Bài đăng của cả nhà',
    });

    const places = [...document.querySelectorAll('main li')].filter(
      (each) => (each as HTMLElement).style.height !== '',
    ) as HTMLElement[];
    expect(places.slice(0, 3).map(({ style }) => style.height)).toEqual([
      '610px',
      '420px',
      '530px',
    ]);
  });

  it('estimates the heights again when the page gets another width', async () => {
    openHome('turned');
    await findCard(1);
    await resize(1, 328, 500);
    await move(5, true);
    await resize(5, 328, 517);
    await move(5, false);
    const narrow = heightOf(4);

    await resize(1, 708, 800);

    expect(heightOf(4)).toBeGreaterThan(narrow + 200);
    expect(heightOf(5)).toBe(heightOf(4));
  });
});

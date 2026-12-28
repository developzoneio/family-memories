import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { FakeApi, MEMBER } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const LEAVE_TITLE = 'Rời trang khi đang gửi ảnh?';

/** jsdom lays nothing out, so the viewer is given the size of a screen. A phone, unless said otherwise. */
function openPage(width = 360, height = 640) {
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(
    height,
  );
  const api = new FakeApi();
  api.session = MEMBER;
  api.photos = [
    { id: 'first', state: 'Ready', width: 4000, height: 3000 },
    { id: 'second', state: 'Ready', width: 1200, height: 1600 },
    { id: 'pending', state: 'Processing', width: null, height: null },
    { id: 'third', state: 'Ready', width: 300, height: 200 },
  ];
  return { api, ...renderApp('/my-photos', api) };
}

/** The place of the current entry in the browser history, as the router records it. */
function historyIndex(): unknown {
  return (window.history.state as { idx?: number } | null)?.idx;
}

async function openSecond(user: ReturnType<typeof openPage>['user']) {
  const open = await screen.findByRole('button', { name: 'Mở Ảnh 2' });
  await user.click(open);
  const viewer = await screen.findByRole('dialog', { name: 'Trình xem ảnh' });
  return { open, viewer };
}

describe('the photo viewer', () => {
  it.each([
    { screen: 'a phone', width: 360, height: 640, size: 'large' },
    { screen: 'a small window', width: 200, height: 200, size: 'small' },
  ])(
    'opens at the chosen photo with the counter, and on $screen shows the $size rendition',
    async ({ width, height, size }) => {
      const { user } = openPage(width, height);
      const { viewer } = await openSecond(user);
      expect(within(viewer).getByText('2 / 3')).toBeInTheDocument();
      // The photo is 300 px wide in its small rendition: enough for a 200 px window, not for a phone
      expect(
        within(viewer).getByRole('img', { name: 'Ảnh 2' }),
      ).toHaveAttribute('src', `/api/photos/second/${size}`);
    },
  );

  it('does not offer "Xem bài đăng" in "Ảnh của tôi"', async () => {
    const { user } = openPage();
    const { viewer } = await openSecond(user);
    expect(
      within(viewer).queryByRole('button', { name: 'Xem bài đăng' }),
    ).not.toBeInTheDocument();
  });

  it('moves between photos by arrow keys and stops at the ends', async () => {
    const { user } = openPage();
    const { viewer } = await openSecond(user);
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

  it.each([
    { state: 'Failed', count: 3, change: 'changes something else' },
    { state: 'Ready', count: 4, change: 'has one more photo before it' },
  ] as const)(
    'stays at the shown photo when the page behind it $change',
    async ({ state, count }) => {
      const { api, user, queryClient } = openPage();
      const { viewer } = await openSecond(user);
      await user.keyboard('{ArrowRight}');
      expect(await within(viewer).findByText('3 / 3')).toBeInTheDocument();

      api.photos = api.photos.map((photo) =>
        photo.id === 'pending'
          ? { ...photo, state, width: 400, height: 300 }
          : photo,
      );
      await act(() => queryClient.invalidateQueries());

      await waitFor(() =>
        expect(
          screen.queryByText('Đang xử lý', { selector: 'main *' }),
        ).not.toBeInTheDocument(),
      );
      expect(
        await within(viewer).findByText(`${count} / ${count}`),
      ).toBeInTheDocument();
      expect(
        within(viewer).getByRole('img', { name: 'Ảnh 4' }),
      ).toBeInTheDocument();
    },
  );

  it('zooms in and out', async () => {
    const { user } = openPage();
    const { viewer } = await openSecond(user);
    const zoomIn = within(viewer).getByRole('button', { name: 'Phóng to' });
    const zoomOut = within(viewer).getByRole('button', { name: 'Thu nhỏ' });
    expect(zoomOut).toBeDisabled();
    await user.click(zoomIn);
    await waitFor(() => expect(zoomOut).toBeEnabled());
    await user.click(zoomOut);
    await waitFor(() => expect(zoomOut).toBeDisabled());
  });

  it('closes with the Back button of the browser and stays on the page', async () => {
    const { user } = openPage();
    const before = historyIndex();
    await openSecond(user);
    expect(historyIndex()).not.toBe(before);
    window.history.back();
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Trình xem ảnh' }),
      ).not.toBeInTheDocument(),
    );
    expect(window.location.pathname).toBe('/my-photos');
    expect(historyIndex()).toBe(before);
  });

  it('leaves the page behind it where it is', async () => {
    const { user } = openPage();
    await screen.findByRole('button', { name: 'Mở Ảnh 2' });
    // Just after the page has opened, the router may still restore the place of the page itself
    const scrolledAt: unknown[] = [];
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {
      scrolledAt.push(historyIndex());
    });
    const page = historyIndex();
    await openSecond(user);

    // A new entry in the history would otherwise begin at the top of the page
    expect(historyIndex()).not.toBe(page);
    expect(scrolledAt).not.toContain(historyIndex());
  });

  it.each(['Escape', 'Đóng'])(
    'closes with %s, returns focus and leaves no history entry',
    async (how) => {
      const { user } = openPage();
      const before = historyIndex();
      const { open, viewer } = await openSecond(user);
      if (how === 'Escape') {
        await user.keyboard('{Escape}');
      } else {
        await user.click(within(viewer).getByRole('button', { name: how }));
      }
      await waitFor(() =>
        expect(
          screen.queryByRole('dialog', { name: 'Trình xem ảnh' }),
        ).not.toBeInTheDocument(),
      );
      await waitFor(() => expect(open).toHaveFocus());
      await waitFor(() => expect(historyIndex()).toBe(before));
    },
  );

  it('opens and closes during an upload without asking to leave', async () => {
    const { api, user } = openPage();
    api.hold('POST /api/photos');
    const input = await screen.findByLabelText('Chọn tệp ảnh');
    fireEvent.change(input, {
      target: {
        files: [
          new File([new Uint8Array([0xff, 0xd8, 0xff])], 'new.jpg', {
            type: 'image/jpeg',
          }),
        ],
      },
    });
    await waitFor(() => expect(api.countOf('POST /api/photos')).toBe(1));
    await openSecond(user);
    expect(screen.queryByText(LEAVE_TITLE)).not.toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() =>
      expect(
        screen.queryByRole('dialog', { name: 'Trình xem ảnh' }),
      ).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(LEAVE_TITLE)).not.toBeInTheDocument();
  });
});

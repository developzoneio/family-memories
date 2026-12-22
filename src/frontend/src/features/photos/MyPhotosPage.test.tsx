import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { ADMIN, FakeApi, MEMBER } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const UPLOAD = 'POST /api/photos';
const LIST = 'GET /api/photos/mine';
const STORAGE_FULL = {
  status: 507,
  body: { status: 507, code: 'photo_storage_full' },
};
const STORAGE_FULL_TEXT =
  'Trang web đang tạm ngừng nhận ảnh vì ổ đĩa sắp đầy. Bạn hãy báo cho người quản trị.';
const LOW_TEXT =
  'Ổ đĩa sắp đầy. Khi còn dưới 10 GiB, trang web sẽ ngừng nhận ảnh.';
const STOPPED_TEXT =
  'Trang web đang tạm ngừng nhận ảnh vì ổ đĩa còn dưới 10 GiB. Hãy giải phóng chỗ trống trên ổ đĩa.';

function jpeg(name: string) {
  return new File([new Uint8Array([0xff, 0xd8, 0xff])], name, {
    type: 'image/jpeg',
  });
}

function openPage(api = new FakeApi()) {
  api.session = MEMBER;
  return { api, ...renderApp('/my-photos', api) };
}

async function choose(files: File[]) {
  const input = await screen.findByLabelText('Chọn tệp ảnh');
  fireEvent.change(input, { target: { files } });
}

describe('choosing and sending photos', () => {
  it('accepts HEIC and HEIF in the native picker and refuses the entire selection of 21', async () => {
    const { api } = openPage();
    const input = await screen.findByLabelText('Chọn tệp ảnh');
    expect(input).toHaveAttribute('multiple');
    for (const type of [
      'image/jpeg',
      'image/png',
      'image/heic',
      'image/heif',
      '.heic',
      '.heif',
    ]) {
      expect(input.getAttribute('accept')?.split(',')).toContain(type);
    }
    await choose(
      Array.from({ length: 21 }, (_, index) => jpeg(`sample-${index}.jpg`)),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent('tối đa 20 ảnh');
    expect(api.countOf(UPLOAD)).toBe(0);
  });

  it('refuses oversized and unsupported files including a renamed file', async () => {
    const { api } = openPage();
    await choose([
      new File([new Uint8Array(25 * 1024 * 1024 + 1)], 'large.jpg', {
        type: 'image/jpeg',
      }),
      new File(['not a photo'], 'notes.txt', { type: 'text/plain' }),
      new File(['not a photo'], 'renamed.jpg', { type: 'image/jpeg' }),
    ]);
    expect(
      await screen.findByText(/large.jpg: Ảnh vượt quá 25 MB/),
    ).toBeInTheDocument();
    expect(await screen.findByText('notes.txt')).toBeInTheDocument();
    expect(await screen.findByText('renamed.jpg')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getAllByText(/^Chỉ gửi được ảnh JPEG/)).toHaveLength(2),
    );
    expect(api.countOf(UPLOAD)).toBe(0);
  });

  it('uses the photo signature when the browser reports the wrong type', async () => {
    const { api } = openPage();
    const heic = new File(
      [new Uint8Array([0, 0, 0, 16]), 'ftypheic', new Uint8Array(4)],
      'apple.HEIC',
      { type: 'application/octet-stream' },
    );
    const jpegWithWrongMime = new File(
      [new Uint8Array([0xff, 0xd8, 0xff])],
      'sample.txt',
      { type: 'text/plain' },
    );
    await choose([heic, jpegWithWrongMime]);
    await waitFor(() =>
      expect(screen.getAllByText('Đã gửi ảnh.')).toHaveLength(2),
    );
    expect(api.countOf(UPLOAD)).toBe(2);
  });

  it('sends only two at once and confirms each file', async () => {
    const { api } = openPage();
    const release = api.hold(UPLOAD);
    try {
      await choose([jpeg('one.jpg'), jpeg('two.jpg'), jpeg('three.jpg')]);
      await waitFor(() => expect(api.countOf(UPLOAD)).toBe(2));
      expect(screen.getAllByRole('progressbar')).toHaveLength(2);
      expect(screen.getByText('Đang chờ gửi')).toBeInTheDocument();
    } finally {
      release();
    }
    await waitFor(() =>
      expect(screen.getAllByText('Đã gửi ảnh.')).toHaveLength(3),
    );
    expect(api.countOf(UPLOAD)).toBe(3);
  });

  it('retries the failed file without resending the successful file', async () => {
    const { api, user } = openPage();
    api.fail(UPLOAD, 'no connection');
    await choose([jpeg('interrupted.jpg')]);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa gửi được ảnh',
    );
    api.repair();
    await choose([jpeg('other.jpg')]);
    await screen.findByText('Đã gửi ảnh.');
    const failed = screen
      .getAllByRole('listitem')
      .find((item) => item.textContent?.includes('interrupted.jpg'));
    expect(failed).toBeDefined();
    await user.click(within(failed!).getByRole('button', { name: 'Thử lại' }));
    await waitFor(() =>
      expect(screen.getAllByText('Đã gửi ảnh.')).toHaveLength(2),
    );
    expect(api.countOf(UPLOAD)).toBe(3);
  });

  it('stops sending when the photo disk is full, and sends the photos again later', async () => {
    const { api, user } = openPage();
    api.fail(UPLOAD, STORAGE_FULL);
    await choose([
      jpeg('one.jpg'),
      jpeg('two.jpg'),
      jpeg('three.jpg'),
      jpeg('four.jpg'),
    ]);
    await waitFor(() =>
      expect(screen.getAllByText(STORAGE_FULL_TEXT)).toHaveLength(4),
    );
    expect(api.countOf(UPLOAD)).toBe(2);
    expect(screen.queryByText(/kiểm tra mạng/)).not.toBeInTheDocument();

    api.repair();
    for (const retry of screen.getAllByRole('button', { name: 'Thử lại' })) {
      await user.click(retry);
    }
    await waitFor(() =>
      expect(screen.getAllByText('Đã gửi ảnh.')).toHaveLength(4),
    );
    expect(api.countOf(UPLOAD)).toBe(6);
  });

  it('confirms before signing out during an upload', async () => {
    const { api, user } = openPage();
    const release = api.hold(UPLOAD);
    try {
      await choose([jpeg('sending.jpg')]);
      await waitFor(() => expect(api.countOf(UPLOAD)).toBe(1));
      const signOut = screen.getByRole('button', { name: 'Đăng xuất' });
      await user.click(signOut);
      await user.click(
        within(screen.getByRole('alertdialog')).getByRole('button', {
          name: 'Ở lại',
        }),
      );
      expect(api.countOf('POST /api/access/sign-out')).toBe(0);
      expect(signOut).toHaveFocus();
      await user.click(signOut);
      await user.click(
        within(screen.getByRole('alertdialog')).getByRole('button', {
          name: 'Rời trang',
        }),
      );
      await screen.findByText(/Trang này chỉ dành cho người trong gia đình/);
      expect(api.countOf('POST /api/access/sign-out')).toBe(1);
    } finally {
      release();
    }
  });
});

describe('the gallery', () => {
  it('shows processing, ready and failed photos, and opens the large rendition', async () => {
    const api = new FakeApi();
    api.photos = [
      { id: 'pending', state: 'Processing', width: null, height: null },
      { id: 'ready', state: 'Ready', width: 800, height: 600 },
      { id: 'failed', state: 'Failed', width: null, height: null },
    ];
    const { user } = openPage(api);
    expect(await screen.findByText('Đang xử lý')).toBeInTheDocument();
    expect(screen.getByText('Không xử lý được ảnh này')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Ảnh 2' })).toHaveAttribute(
      'src',
      '/api/photos/ready/small',
    );
    const open = screen.getByRole('button', { name: 'Mở Ảnh 2' });
    await user.click(open);
    const viewer = await screen.findByRole('dialog', {
      name: 'Trình xem ảnh',
    });
    expect(within(viewer).getByRole('img', { name: 'Ảnh 2' })).toHaveAttribute(
      'src',
      expect.stringMatching(/^\/api\/photos\/ready\/(small|large)$/),
    );
    await user.keyboard('{Escape}');
    await waitFor(() => expect(open).toHaveFocus());
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() =>
      expect(
        screen.queryByText('Không xử lý được ảnh này'),
      ).not.toBeInTheDocument(),
    );
    expect(api.countOf('POST /api/photos/failed/retry')).toBe(1);
  });

  it('loads a processing photo again and stops polling once the photo is ready', async () => {
    const api = new FakeApi();
    api.photos = [
      { id: 'pending', state: 'Processing', width: null, height: null },
    ];
    openPage(api);
    await screen.findByText('Đang xử lý');
    expect(api.countOf(LIST)).toBe(1);
    api.photos = [{ id: 'pending', state: 'Ready', width: 800, height: 600 }];
    expect(
      await screen.findByRole('img', {}, { timeout: 4500 }),
    ).toBeInTheDocument();
    const finish = api.countOf(LIST);
    expect(finish).toBeGreaterThan(1);
    await new Promise((resolve) => setTimeout(resolve, 3200));
    expect(api.countOf(LIST)).toBe(finish);
  }, 10_000);

  it('confirms deletion, with cancel keeping the photo and confirm removing it', async () => {
    const api = new FakeApi();
    api.photos = [{ id: 'old', state: 'Ready', width: 800, height: 600 }];
    const { user } = openPage(api);
    const remove = await screen.findByRole('button', { name: 'Xóa' });
    await user.click(remove);
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Không',
      }),
    );
    expect(api.countOf('DELETE /api/photos/old')).toBe(0);
    await user.click(remove);
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Xóa',
      }),
    );
    expect(await screen.findByText('Bạn chưa có ảnh nào.')).toBeInTheDocument();
    expect(api.countOf('DELETE /api/photos/old')).toBe(1);
    expect(screen.getByRole('heading', { name: 'Ảnh của tôi' })).toHaveFocus();
  });
});

describe('Admin photo storage', () => {
  const STORAGE = 'GET /api/admin/storage';

  it('shows used and free capacity with readable units', async () => {
    const api = new FakeApi();
    api.session = ADMIN;
    api.storage = {
      originalsBytes: 1024 ** 3,
      renditionsBytes: 1024 ** 3 / 2,
      freeBytes: 52 * 1024 ** 3,
      level: 'Enough',
    };
    renderApp('/admin', api);
    expect(await screen.findByText('1,5 GiB')).toBeInTheDocument();
    expect(screen.getByText('52 GiB')).toBeInTheDocument();
    expect(
      await screen.findByText('Chưa có ai trong danh sách.'),
    ).toBeInTheDocument();
    expect(screen.queryByText(LOW_TEXT)).not.toBeInTheDocument();
    expect(screen.queryByText(STOPPED_TEXT)).not.toBeInTheDocument();
  });

  it.each([
    ['Low', 20 * 1024 ** 3, LOW_TEXT],
    ['Stopped', 9 * 1024 ** 3, STOPPED_TEXT],
  ] as const)(
    'warns the Admin above the space display when the level is %s',
    async (level, freeBytes, text) => {
      const api = new FakeApi();
      api.session = ADMIN;
      api.storage = { originalsBytes: 0, renditionsBytes: 0, freeBytes, level };
      renderApp('/admin', api);
      const message = await screen.findByText(text);
      const display = screen.getByText('Ảnh đã dùng');
      expect(
        message.compareDocumentPosition(display) &
          Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy();
      expect(screen.queryByText(/kiểm tra mạng/)).not.toBeInTheDocument();
    },
  );

  it('keeps the people page usable when storage cannot be read', async () => {
    const api = new FakeApi();
    api.session = ADMIN;
    api.fail(STORAGE, 500);
    renderApp('/admin', api);
    expect(
      await screen.findByText('Chưa tải được thông tin dung lượng.'),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Thêm và tạo link' }),
    ).toBeEnabled();
  });

  it('does not fetch or show storage for members', async () => {
    const api = new FakeApi();
    api.session = MEMBER;
    renderApp('/admin', api);
    await screen.findByRole('heading', {
      name: 'Chào mừng đến với Family Memories',
    });
    expect(screen.queryByText('Dung lượng ảnh')).not.toBeInTheDocument();
    expect(api.countOf(STORAGE)).toBe(0);
  });
});

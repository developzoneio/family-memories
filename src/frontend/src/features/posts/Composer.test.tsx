import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FakeApi, type FakePhoto, MEMBER, vietnamDay } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const UPLOAD = 'POST /api/photos';
const MAKE = 'POST /api/posts';
const MINE = 'GET /api/photos/mine';
const EMPTY = 'Chưa có bài đăng nào.';
const TOO_MANY = 'Mỗi bài đăng có tối đa 20 ảnh.';
const STORAGE_FULL_TEXT =
  'Trang web đang tạm ngừng nhận ảnh vì ổ đĩa sắp đầy. Bạn hãy báo cho người quản trị.';
const NOT_POSTED = 'Chưa đăng được. Vui lòng kiểm tra mạng rồi bấm "Thử lại".';

function jpeg(name: string) {
  return new File([new Uint8Array([0xff, 0xd8, 0xff])], name, {
    type: 'image/jpeg',
  });
}

function jpegs(count: number) {
  return Array.from({ length: count }, (_, index) =>
    jpeg(`sample-${index + 1}.jpg`),
  );
}

function readyPhoto(id: string, changes: Partial<FakePhoto> = {}): FakePhoto {
  return { id, state: 'Ready', width: 800, height: 600, ...changes };
}

async function openHome(api = new FakeApi()) {
  api.session = MEMBER;
  const view = renderApp('/', api);
  await screen.findByText(EMPTY);
  return { api, ...view };
}

function composer() {
  return screen.getByRole('region', { name: 'Đăng bài mới' });
}

function chooseFiles(files: File[]) {
  fireEvent.change(screen.getByLabelText('Chọn tệp ảnh để đăng'), {
    target: { files },
  });
}

function chosenPhotos() {
  return within(composer()).queryAllByRole('listitem');
}

function postBodies(api: FakeApi) {
  return api.requests
    .filter(({ method, path }) => `${method} ${path}` === MAKE)
    .map(({ body }) => body as Record<string, unknown>);
}

async function findMyPost() {
  return screen.findByRole(
    'article',
    { name: `Bài đăng của ${MEMBER.name}` },
    { timeout: 3000 },
  );
}

describe('the composer', () => {
  it('sends nothing before "Đăng", then sends the photos and makes the post', async () => {
    const api = new FakeApi();
    api.photos = [readyPhoto('mine-1')];
    const { user } = await openHome(api);

    chooseFiles([jpeg('beach.jpg')]);
    await user.click(
      screen.getByRole('button', { name: 'Chọn từ Ảnh của tôi' }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: 'Chọn từ Ảnh của tôi',
    });
    await user.click(
      await within(dialog).findByRole('button', { name: 'Ảnh 1' }),
    );
    await user.click(
      within(dialog).getByRole('button', { name: 'Thêm 1 ảnh' }),
    );
    await user.type(screen.getByLabelText('Chú thích'), 'Một ngày ở biển');
    await user.click(screen.getByRole('button', { name: 'Đổi ngày' }));
    fireEvent.change(screen.getByLabelText('Ngày của bài đăng'), {
      target: { value: '2025-02-10' },
    });

    expect(chosenPhotos()).toHaveLength(2);
    expect(api.changes()).toEqual([]);

    await user.click(screen.getByRole('button', { name: 'Đăng' }));

    const post = await findMyPost();
    expect(within(post).getByText('Một ngày ở biển')).toBeInTheDocument();
    expect(within(post).getByText('Ngày 10/02/2025')).toBeInTheDocument();
    expect(api.countOf(UPLOAD)).toBe(1);
    expect(postBodies(api)).toEqual([
      {
        requestId: expect.stringMatching(/^[0-9a-f-]{36}$/),
        photoIds: ['uploaded-1', 'mine-1'],
        caption: 'Một ngày ở biển',
        date: '2025-02-10',
      },
    ]);
    expect(await screen.findByRole('status')).toHaveTextContent('Đã đăng bài.');
    expect(screen.getByLabelText('Chú thích')).toHaveValue('');
    expect(chosenPhotos()).toHaveLength(0);
  });

  it('moves the focus to the date after "Đổi ngày"', async () => {
    const { user } = await openHome();
    screen.getByRole('button', { name: 'Đổi ngày' }).focus();
    await user.keyboard('{Enter}');

    // The button has gone, and the focus would go with it
    expect(screen.getByLabelText('Ngày của bài đăng')).toHaveFocus();
  });

  it('sends no date when none was chosen, and offers no day after today', async () => {
    const { api, user } = await openHome();

    await user.click(screen.getByRole('button', { name: 'Đổi ngày' }));
    expect(screen.getByLabelText('Ngày của bài đăng')).toHaveAttribute(
      'max',
      vietnamDay(new Date()),
    );
    chooseFiles([jpeg('a.jpg')]);
    await user.click(screen.getByRole('button', { name: 'Đăng' }));

    await findMyPost();
    expect(postBodies(api)[0]).not.toHaveProperty('date');
    expect(postBodies(api)[0]).not.toHaveProperty('caption');
  });

  it('cannot post without a photo', async () => {
    await openHome();

    expect(screen.getByRole('button', { name: 'Đăng' })).toBeDisabled();
  });

  it('makes a post with 20 photos', async () => {
    const { api, user } = await openHome();

    chooseFiles(jpegs(20));
    expect(chosenPhotos()).toHaveLength(20);
    await user.click(screen.getByRole('button', { name: 'Đăng' }));

    await screen.findByRole(
      'article',
      { name: `Bài đăng của ${MEMBER.name}` },
      { timeout: 8000 },
    );
    expect(api.countOf(UPLOAD)).toBe(20);
    expect(postBodies(api)[0]?.photoIds).toHaveLength(20);
  }, 15_000);

  it('refuses a 21st photo, by file and from "Ảnh của tôi"', async () => {
    const api = new FakeApi();
    api.photos = [readyPhoto('mine-1'), readyPhoto('mine-2')];
    const { user } = await openHome(api);

    chooseFiles(jpegs(21));
    expect(await screen.findByRole('alert')).toHaveTextContent(TOO_MANY);
    expect(chosenPhotos()).toHaveLength(0);

    chooseFiles(jpegs(19));
    expect(chosenPhotos()).toHaveLength(19);
    await user.click(
      screen.getByRole('button', { name: 'Chọn từ Ảnh của tôi' }),
    );
    const dialog = await screen.findByRole('dialog');
    await user.click(
      await within(dialog).findByRole('button', { name: 'Ảnh 1' }),
    );
    await user.click(within(dialog).getByRole('button', { name: 'Ảnh 2' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent(TOO_MANY);
    expect(
      within(dialog).getByRole('button', { name: 'Thêm 2 ảnh' }),
    ).toBeDisabled();
    expect(api.changes()).toEqual([]);
  });

  it('offers only photos that are neither posted nor failed', async () => {
    const api = new FakeApi();
    api.photos = [
      readyPhoto('free'),
      readyPhoto('posted', { postId: 'some-post' }),
      { id: 'failed', state: 'Failed', width: null, height: null },
      { id: 'busy', state: 'Processing', width: null, height: null },
    ];
    const { user } = await openHome(api);

    await user.click(
      screen.getByRole('button', { name: 'Chọn từ Ảnh của tôi' }),
    );
    const dialog = await screen.findByRole('dialog');

    const choices = await within(dialog).findAllByRole('button', {
      pressed: false,
    });
    expect(choices.map((choice) => choice.getAttribute('aria-label'))).toEqual([
      'Ảnh 1',
      'Ảnh 4',
    ]);
    expect(within(dialog).getByText('Đang xử lý')).toBeInTheDocument();
    expect(api.countOf(MINE)).toBe(1);
  });

  it('tries a failed photo again, keeping the caption', async () => {
    const api = new FakeApi();
    api.photos = [readyPhoto('mine-1')];
    api.fail(UPLOAD, 500);
    const { user } = await openHome(api);
    await addFromMine(user, 'Ảnh 1');
    chooseFiles([jpeg('a.jpg')]);
    await user.type(screen.getByLabelText('Chú thích'), 'Giữ lại');

    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    const retry = await within(composer()).findByRole('button', {
      name: 'Thử lại (Ảnh 2)',
    });
    expect(api.countOf(MAKE)).toBe(0);
    expect(screen.getByLabelText('Chú thích')).toHaveValue('Giữ lại');

    api.repair();
    await user.click(retry);

    await findMyPost();
    expect(postBodies(api)).toEqual([
      expect.objectContaining({
        photoIds: ['mine-1', 'uploaded-1'],
        caption: 'Giữ lại',
      }),
    ]);
  });

  it('leaves a failed photo out, and posts the rest with the caption', async () => {
    const api = new FakeApi();
    api.photos = [readyPhoto('mine-1')];
    api.fail(UPLOAD, 500);
    const { user } = await openHome(api);
    await addFromMine(user, 'Ảnh 1');
    chooseFiles([jpeg('a.jpg')]);
    await user.type(screen.getByLabelText('Chú thích'), 'Giữ lại');

    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    await user.click(
      await within(composer()).findByRole('button', {
        name: 'Bỏ ảnh này (Ảnh 2)',
      }),
    );

    await findMyPost();
    expect(postBodies(api)).toEqual([
      expect.objectContaining({ photoIds: ['mine-1'], caption: 'Giữ lại' }),
    ]);
    expect(api.countOf(UPLOAD)).toBe(1);
  });

  it('makes one post when the answer to "Đăng" is lost', async () => {
    const api = new FakeApi();
    api.fail(MAKE, 'lost answer');
    const { user } = await openHome(api);
    chooseFiles([jpeg('a.jpg')]);

    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    expect(await within(composer()).findByRole('alert')).toHaveTextContent(
      NOT_POSTED,
    );
    api.repair();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    await findMyPost();
    const [first, second] = postBodies(api);
    expect(second?.requestId).toBe(first?.requestId);
    expect(api.posts).toHaveLength(1);
    expect(screen.getAllByRole('article')).toHaveLength(1);
    expect(api.countOf(UPLOAD)).toBe(1);
  });

  it('says that the post was already made when its request was reused', async () => {
    const api = new FakeApi();
    api.fail(MAKE, 'lost answer');
    const { user } = await openHome(api);
    chooseFiles([jpeg('a.jpg')]);
    await user.type(screen.getByLabelText('Chú thích'), 'Lần đầu');
    await user.click(screen.getByRole('button', { name: 'Đăng' }));
    await within(composer()).findByRole('alert');

    // Changed after the lost answer, so the repeated request has other content
    api.repair();
    await user.type(screen.getByLabelText('Chú thích'), ' và lần hai');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Bài đăng này đã được đăng trước đó.',
    );
    const post = await findMyPost();
    expect(within(post).getByText('Lần đầu')).toBeInTheDocument();
    expect(api.posts).toHaveLength(1);
    expect(screen.getByLabelText('Chú thích')).toHaveValue('');
  });

  it('keeps everything when the photo disk is full, and makes no post', async () => {
    const api = new FakeApi();
    api.fail(UPLOAD, {
      status: 507,
      body: { status: 507, code: 'photo_storage_full' },
    });
    const { user } = await openHome(api);
    chooseFiles([jpeg('a.jpg'), jpeg('b.jpg'), jpeg('c.jpg')]);
    await user.type(screen.getByLabelText('Chú thích'), 'Chưa mất');

    await user.click(screen.getByRole('button', { name: 'Đăng' }));

    expect(
      (await within(composer()).findAllByText(STORAGE_FULL_TEXT)).length,
    ).toBeGreaterThan(0);
    expect(api.countOf(MAKE)).toBe(0);
    expect(chosenPhotos()).toHaveLength(3);
    expect(screen.getByLabelText('Chú thích')).toHaveValue('Chưa mất');
  });

  it('gives up after asking, and sends nothing', async () => {
    const { api, user } = await openHome();
    chooseFiles([jpeg('a.jpg')]);
    await user.type(screen.getByLabelText('Chú thích'), 'Thôi không đăng');

    await user.click(screen.getByRole('button', { name: 'Hủy' }));
    const ask = await screen.findByRole('alertdialog', {
      name: 'Bỏ bài đăng này?',
    });
    await user.click(within(ask).getByRole('button', { name: 'Bỏ bài đăng' }));

    await waitFor(() =>
      expect(screen.getByLabelText('Chú thích')).toHaveValue(''),
    );
    expect(chosenPhotos()).toHaveLength(0);
    expect(api.changes()).toEqual([]);
  });

  it('asks before leaving the page with a draft', async () => {
    const { user } = await openHome();
    await user.type(screen.getByLabelText('Chú thích'), 'Bản nháp');
    const myPhotos = () =>
      screen
        .getAllByRole('link', { name: 'Ảnh của tôi' })
        .find((link) => link.closest('nav') !== null)!;

    await user.click(myPhotos());
    let ask = await screen.findByRole('alertdialog', {
      name: 'Rời trang khi chưa đăng?',
    });
    await user.click(within(ask).getByRole('button', { name: 'Ở lại' }));
    expect(window.location.pathname).toBe('/');
    expect(screen.getByLabelText('Chú thích')).toHaveValue('Bản nháp');

    await user.click(myPhotos());
    ask = await screen.findByRole('alertdialog');
    await user.click(within(ask).getByRole('button', { name: 'Rời trang' }));
    await waitFor(() => expect(window.location.pathname).toBe('/my-photos'));
  });

  it('counts near the limit, and refuses a caption that is too long', async () => {
    const { api, user } = await openHome();
    const caption = screen.getByLabelText('Chú thích');

    await user.click(caption);
    await user.paste('a'.repeat(1799));
    expect(within(composer()).queryByText(/\/ 2000$/)).not.toBeInTheDocument();
    await user.paste('a'.repeat(101));
    expect(within(composer()).getByText('1900 / 2000')).toBeInTheDocument();
    await user.paste('a'.repeat(101));
    chooseFiles([jpeg('a.jpg')]);
    await user.click(screen.getByRole('button', { name: 'Đăng' }));

    expect(await within(composer()).findByRole('alert')).toHaveTextContent(
      'Chú thích dài quá 2.000 ký tự.',
    );
    expect(api.changes()).toEqual([]);
  });
});

async function addFromMine(
  user: ReturnType<typeof renderApp>['user'],
  name: string,
) {
  await user.click(screen.getByRole('button', { name: 'Chọn từ Ảnh của tôi' }));
  const dialog = await screen.findByRole('dialog');
  await user.click(await within(dialog).findByRole('button', { name }));
  await user.click(within(dialog).getByRole('button', { name: 'Thêm 1 ảnh' }));
  await waitFor(() =>
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
  );
}

import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import {
  ADMIN,
  FakeApi,
  type FakePhoto,
  type FakePost,
  fakePost,
  type FakeSession,
  MEMBER,
  vietnamDay,
} from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const MENU = 'Tùy chọn bài đăng';
const DELETED = 'Đã xóa bài đăng.';
const GONE = 'Bài đăng này không còn nữa.';
const POST_WARNING =
  'Cả nhà sẽ không còn thấy bài đăng. Ảnh trở về "Ảnh của tôi" của người đăng. Bình luận và cảm xúc bị xóa hẳn.';
const POSTED_WARNING =
  'Ảnh này đang nằm trong một bài đăng. Xóa hẳn thì ảnh cũng biến mất khỏi bài đăng, và không lấy lại được.';
const LAST_WARNING =
  'Đây là ảnh cuối cùng của bài đăng. Xóa hẳn thì bài đăng, bình luận và cảm xúc cũng bị xóa, và không lấy lại được.';
const CHANGED = 'Ảnh vừa thay đổi. Hãy đọc lại cảnh báo rồi xóa lại.';

function photos(count: number): FakePhoto[] {
  return Array.from({ length: count }, (_, index) => ({
    id: `photo-${index + 1}`,
    state: 'Ready',
    width: 800,
    height: 600,
  }));
}

/** A post the person wrote, which may be changed and deleted. */
function ownPost(changes: Partial<FakePost> = {}): FakePost {
  return fakePost({
    id: 'trip',
    author: MEMBER.name,
    caption: 'Chuyến đi biển',
    canEdit: true,
    canDelete: true,
    ...changes,
  });
}

/** What the Admin sees of a post by a person whose access was revoked. */
function revokedPost(changes: Partial<FakePost> = {}): FakePost {
  return ownPost({
    author: 'Cô Thử',
    isAuthorRevoked: true,
    canEdit: false,
    ...changes,
  });
}

function open(
  posts: FakePost[],
  {
    path = '/',
    session = MEMBER,
  }: { path?: string; session?: FakeSession } = {},
) {
  // The viewer lays itself out from the size of the screen, which jsdom does not give
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(360);
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(640);
  const api = new FakeApi();
  api.session = session;
  api.posts = posts;
  return { api, ...renderApp(path, api) };
}

type User = ReturnType<typeof open>['user'];

async function findCard(author: string = MEMBER.name) {
  return screen.findByRole('article', { name: `Bài đăng của ${author}` });
}

async function chooseFromMenu(user: User, card: HTMLElement, item: string) {
  await user.click(within(card).getByRole('button', { name: MENU }));
  await user.click(await screen.findByRole('menuitem', { name: item }));
}

async function openEdit(user: User) {
  await chooseFromMenu(user, await findCard(), 'Sửa');
  return screen.findByRole('dialog', { name: 'Sửa bài đăng' });
}

async function openDelete(user: User, author?: string) {
  await chooseFromMenu(user, await findCard(author), 'Xóa');
  return screen.findByRole('alertdialog', { name: 'Xóa bài đăng này?' });
}

async function openViewerDelete(user: User, photo: string) {
  await user.click(await screen.findByRole('button', { name: `Mở ${photo}` }));
  const viewer = await screen.findByRole('dialog', { name: 'Trình xem ảnh' });
  await user.click(within(viewer).getByRole('button', { name: 'Xóa ảnh này' }));
  return screen.findByRole('alertdialog', { name: 'Xóa ảnh này?' });
}

function confirm(user: User, dialog: HTMLElement) {
  return user.click(within(dialog).getByRole('button', { name: 'Xóa' }));
}

/** What the page asked the API to delete, with the query. */
function deletions(api: FakeApi) {
  return api
    .changes()
    .filter(({ method }) => method === 'DELETE')
    .map(({ path, query }) => `${path}${query ?? ''}`);
}

describe('the menu of a post', () => {
  it('offers only what the API allows, and nothing on the post of another', async () => {
    const { user } = open([
      ownPost({ id: 'mine', author: 'Cả hai' }),
      ownPost({ id: 'delete', author: 'Chỉ xóa', canEdit: false }),
      fakePost({ id: 'other', author: 'Người khác' }),
    ]);

    await user.click(
      within(await findCard('Cả hai')).getByRole('button', { name: MENU }),
    );
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => item.textContent),
    ).toEqual(['Sửa', 'Xóa']);
    await user.keyboard('{Escape}');

    await user.click(
      within(await findCard('Chỉ xóa')).getByRole('button', { name: MENU }),
    );
    expect(
      (await screen.findAllByRole('menuitem')).map((item) => item.textContent),
    ).toEqual(['Xóa']);
    await user.keyboard('{Escape}');

    expect(
      within(await findCard('Người khác')).queryByRole('button', {
        name: MENU,
      }),
    ).not.toBeInTheDocument();
  });

  it('says "Đã chỉnh sửa" on a changed post only', async () => {
    open([
      fakePost({ id: 'changed', author: 'Đã sửa', isEdited: true }),
      fakePost({ id: 'as-made', author: 'Chưa sửa' }),
    ]);

    expect(
      within(await findCard('Đã sửa')).getByText('Đã chỉnh sửa'),
    ).toBeInTheDocument();
    expect(
      within(await findCard('Chưa sửa')).queryByText('Đã chỉnh sửa'),
    ).not.toBeInTheDocument();
  });
});

describe('changing a post', () => {
  it('starts with what the post has, and saves the new caption and date', async () => {
    const { api, user } = open([ownPost({ date: '2026-01-05' })]);
    const dialog = await openEdit(user);
    const caption = within(dialog).getByRole('textbox', { name: 'Chú thích' });
    const date = within(dialog).getByLabelText('Ngày của bài đăng');
    expect(caption).toHaveValue('Chuyến đi biển');
    expect(date).toHaveValue('2026-01-05');
    expect(date).toHaveAttribute('max', vietnamDay(new Date()));

    await user.clear(caption);
    await user.type(caption, 'Ngày hè');
    fireEvent.change(date, { target: { value: '2026-01-04' } });
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    const card = await findCard();
    expect(await within(card).findByText('Ngày hè')).toBeInTheDocument();
    expect(within(card).getByText('Đã chỉnh sửa')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(within(card).getByRole('button', { name: MENU })).toHaveFocus(),
    );
    expect(api.changes()).toEqual([
      {
        method: 'PATCH',
        path: '/api/posts/trip',
        body: { date: '2026-01-04', caption: 'Ngày hè' },
      },
    ]);
  });

  it('changes nothing on "Hủy"', async () => {
    const { api, user } = open([ownPost()]);
    const dialog = await openEdit(user);
    await user.click(within(dialog).getByRole('button', { name: 'Hủy' }));

    await waitFor(() =>
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument(),
    );
    expect(api.changes()).toEqual([]);
  });

  it('refuses a caption over 2,000 characters before sending it', async () => {
    const { api, user } = open([ownPost()]);
    const dialog = await openEdit(user);
    fireEvent.change(
      within(dialog).getByRole('textbox', { name: 'Chú thích' }),
      { target: { value: 'a'.repeat(2001) } },
    );
    expect(within(dialog).getByText('2001 / 2000')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent(
      'Chú thích dài quá 2.000 ký tự.',
    );
    expect(api.changes()).toEqual([]);
  });

  it('explains a refusal and keeps the dialog', async () => {
    const { api, user } = open([ownPost()]);
    api.fail('PATCH /api/posts/trip', {
      status: 400,
      body: { status: 400, code: 'date_in_future' },
    });
    const dialog = await openEdit(user);
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Ngày của bài đăng không được sau hôm nay.',
    );
  });

  it('says that a post is gone, and takes it off the list', async () => {
    const { api, user } = open([ownPost()]);
    const dialog = await openEdit(user);
    api.posts = [];
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }));

    expect(await screen.findByText(GONE)).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('deleting a post', () => {
  it('asks first, then deletes it and keeps the photos', async () => {
    const { api, user } = open([ownPost()]);
    const dialog = await openDelete(user);
    expect(within(dialog).getByText(POST_WARNING)).toBeInTheDocument();
    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument();
    await confirm(user, dialog);

    expect(await screen.findByText(DELETED)).toHaveAttribute('role', 'status');
    await waitFor(() =>
      expect(screen.queryByRole('article')).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(screen.getByRole('heading', { level: 1 })).toHaveFocus(),
    );
    expect(deletions(api)).toEqual(['/api/posts/trip?photos=keep']);
  });

  it('keeps the post on "Không", and returns to the menu', async () => {
    const { api, user } = open([ownPost()]);
    const dialog = await openDelete(user);
    await user.click(within(dialog).getByRole('button', { name: 'Không' }));

    const card = await findCard();
    await waitFor(() =>
      expect(within(card).getByRole('button', { name: MENU })).toHaveFocus(),
    );
    expect(deletions(api)).toEqual([]);
  });

  it('goes home from the page of the post', async () => {
    const { user } = open([ownPost()], { path: '/posts/trip' });
    await confirm(user, await openDelete(user));

    expect(await screen.findByText(DELETED)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/');
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('counts a post that was already deleted as done', async () => {
    const { api, user } = open([ownPost()]);
    const dialog = await openDelete(user);
    api.posts = [];
    await confirm(user, dialog);

    expect(await screen.findByText(DELETED)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('article')).not.toBeInTheDocument(),
    );
  });

  it('keeps the post and says so when the API cannot be reached', async () => {
    const { api, user } = open([ownPost()]);
    api.fail('DELETE /api/posts/trip', 'no connection');
    const dialog = await openDelete(user);
    await confirm(user, dialog);

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Chưa xóa được bài đăng.',
    );
    expect(screen.getByRole('article', { hidden: true })).toBeInTheDocument();
  });

  it('says what happens to the photos of a revoked person for each choice', async () => {
    const { user } = open([revokedPost()], { session: ADMIN });
    const dialog = await openDelete(user, 'Cô Thử');
    const kept = 'Ảnh trở về "Ảnh của tôi" của người đăng.';
    expect(dialog).toHaveAccessibleDescription(expect.stringContaining(kept));

    await user.click(
      within(dialog).getByRole('radio', { name: 'Xóa hẳn cả ảnh' }),
    );
    expect(dialog).toHaveAccessibleDescription(
      'Cả nhà sẽ không còn thấy bài đăng. Bài đăng, ảnh, bình luận và cảm xúc bị xóa hẳn, và không lấy lại được.',
    );

    await user.click(
      within(dialog).getByRole('radio', { name: 'Giữ lại ảnh' }),
    );
    expect(dialog).toHaveAccessibleDescription(expect.stringContaining(kept));
  });

  it.each([
    { choice: 'Giữ lại ảnh', photos: 'keep' },
    { choice: 'Xóa hẳn cả ảnh', photos: 'delete' },
  ])(
    'lets the Admin choose "$choice" for a revoked person',
    async ({ choice, photos: sent }) => {
      const { api, user } = open([revokedPost()], { session: ADMIN });
      const dialog = await openDelete(user, 'Cô Thử');
      expect(
        within(dialog).getByRole('radio', { name: 'Giữ lại ảnh' }),
      ).toBeChecked();
      await user.click(within(dialog).getByRole('radio', { name: choice }));
      await confirm(user, dialog);

      expect(await screen.findByText(DELETED)).toBeInTheDocument();
      expect(deletions(api)).toEqual([`/api/posts/trip?photos=${sent}`]);
    },
  );

  it('asks the Admin nothing about photos when the person still has access', async () => {
    const { user } = open([revokedPost({ isAuthorRevoked: false })], {
      session: ADMIN,
    });
    const dialog = await openDelete(user, 'Cô Thử');

    expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument();
  });

  it('asks again, without the choice, when the person has access again', async () => {
    const { api, user } = open([revokedPost()], { session: ADMIN });
    const dialog = await openDelete(user, 'Cô Thử');
    await user.click(
      within(dialog).getByRole('radio', { name: 'Xóa hẳn cả ảnh' }),
    );
    api.posts = [revokedPost({ isAuthorRevoked: false })];
    await confirm(user, dialog);

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Người đăng đã được vào lại trang, nên chưa xóa gì.',
    );
    await waitFor(() =>
      expect(within(dialog).queryByRole('radio')).not.toBeInTheDocument(),
    );
    expect(dialog).toHaveAccessibleDescription(
      expect.stringContaining('Ảnh trở về "Ảnh của tôi" của người đăng.'),
    );
    await confirm(user, dialog);
    expect(await screen.findByText(DELETED)).toBeInTheDocument();
    expect(deletions(api)).toEqual([
      '/api/posts/trip?photos=delete',
      '/api/posts/trip?photos=keep',
    ]);
  });
});

describe('deleting a photo of a post', () => {
  it('warns that the photo leaves the post, then removes it', async () => {
    const { api, user } = open([ownPost({ photos: photos(2) })]);
    const dialog = await openViewerDelete(user, 'Ảnh 2');
    expect(within(dialog).getByText(POSTED_WARNING)).toBeInTheDocument();
    expect(
      screen.queryByRole('dialog', { name: 'Trình xem ảnh' }),
    ).not.toBeInTheDocument();
    await confirm(user, dialog);

    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Mở Ảnh 2' }),
      ).not.toBeInTheDocument(),
    );
    expect(
      screen.getByRole('button', { name: 'Mở Ảnh 1' }),
    ).toBeInTheDocument();
    expect(deletions(api)).toEqual(['/api/photos/photo-2?expected=posted']);
  });

  it('returns to the photo when the person says no', async () => {
    const { user } = open([ownPost({ photos: photos(2) })]);
    const dialog = await openViewerDelete(user, 'Ảnh 2');
    await user.click(within(dialog).getByRole('button', { name: 'Không' }));

    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Mở Ảnh 2' })).toHaveFocus(),
    );
  });

  it('warns that the post goes with its last photo', async () => {
    const { api, user } = open([ownPost({ photos: photos(1) })]);
    const dialog = await openViewerDelete(user, 'Ảnh 1');
    expect(within(dialog).getByText(LAST_WARNING)).toBeInTheDocument();
    await confirm(user, dialog);

    expect(await screen.findByText(DELETED)).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('article')).not.toBeInTheDocument(),
    );
    expect(deletions(api)).toEqual(['/api/photos/photo-1?expected=last']);
  });

  it('asks again with the right warning when the post has changed', async () => {
    const { api, user } = open([ownPost({ photos: photos(2) })]);
    const dialog = await openViewerDelete(user, 'Ảnh 1');
    api.posts = [ownPost({ photos: photos(1) })];
    await confirm(user, dialog);

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(CHANGED);
    expect(await within(dialog).findByText(LAST_WARNING)).toBeInTheDocument();
    await confirm(user, dialog);
    expect(await screen.findByText(DELETED)).toBeInTheDocument();
    expect(deletions(api)).toEqual([
      '/api/photos/photo-1?expected=posted',
      '/api/photos/photo-1?expected=last',
    ]);
  });

  it('counts a photo that was already deleted as done', async () => {
    const { api, user } = open([ownPost({ photos: photos(3) })]);
    const dialog = await openViewerDelete(user, 'Ảnh 3');
    api.posts = [ownPost({ photos: photos(2) })];
    await confirm(user, dialog);

    await waitFor(() =>
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument(),
    );
    await waitFor(() =>
      expect(
        screen.queryByRole('button', { name: 'Mở Ảnh 3' }),
      ).not.toBeInTheDocument(),
    );
  });

  it('offers no deletion in the viewer for the post of another', async () => {
    const { user } = open([fakePost()]);
    await user.click(await screen.findByRole('button', { name: 'Mở Ảnh 1' }));
    const viewer = await screen.findByRole('dialog', { name: 'Trình xem ảnh' });

    expect(
      within(viewer).queryByRole('button', { name: 'Xóa ảnh này' }),
    ).not.toBeInTheDocument();
  });

  it('deletes a photo that could not be processed from its tile, if allowed', async () => {
    const failed: FakePhoto = {
      id: 'broken',
      state: 'Failed',
      width: null,
      height: null,
    };
    const { api, user } = open([
      ownPost({ photos: [failed, ...photos(1)] }),
      fakePost({ id: 'other', author: 'Người khác', photos: [failed] }),
    ]);
    const card = await findCard();
    expect(
      within(await findCard('Người khác')).queryByRole('button', {
        name: /^Xóa/,
      }),
    ).not.toBeInTheDocument();
    await user.click(within(card).getByRole('button', { name: 'Xóa (Ảnh 1)' }));
    const dialog = await screen.findByRole('alertdialog', {
      name: 'Xóa ảnh này?',
    });
    expect(within(dialog).getByText(POSTED_WARNING)).toBeInTheDocument();
    api.posts = [ownPost({ photos: [failed, ...photos(1)] })];
    await confirm(user, dialog);

    await waitFor(() =>
      expect(
        within(card).queryByRole('button', { name: 'Xóa (Ảnh 1)' }),
      ).not.toBeInTheDocument(),
    );
    expect(deletions(api)).toEqual(['/api/photos/broken?expected=posted']);
  });
});

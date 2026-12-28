import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  ADMIN,
  FakeApi,
  type FakeComment,
  fakeComment,
  fakePost,
  type FakeSession,
  MEMBER,
} from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const LIST = 'GET /api/posts/trip/comments';
const SEND = 'POST /api/posts/trip/comments';
const EMPTY = 'Chưa có bình luận nào.';
const LOAD_FAILED =
  'Chưa tải được bình luận. Vui lòng kiểm tra mạng rồi thử lại.';
const NOT_SENT = 'Chưa gửi được. Vui lòng kiểm tra mạng rồi bấm "Gửi" lại.';
const TOO_LONG = 'Bình luận dài quá 1.000 ký tự.';
const NOTHING_WRITTEN = 'Hãy viết bình luận trước khi gửi.';
const ALREADY_SENT =
  'Bình luận trước đã được gửi rồi. Hãy xem lại trước khi gửi tiếp.';
const DELETED = 'Đã xóa bình luận.';
const NOT_DELETED =
  'Chưa xóa được bình luận. Vui lòng kiểm tra mạng rồi thử lại.';
const GONE = 'Bài đăng này không còn nữa.';

/** One post with the given comments, on Home or at its own address. */
function open(
  comments: FakeComment[] = [],
  {
    path = '/',
    session = MEMBER,
  }: { path?: string; session?: FakeSession } = {},
) {
  const api = new FakeApi();
  api.session = session;
  api.posts = [fakePost({ id: 'trip' })];
  api.comments = { trip: comments };
  return { api, ...renderApp(path, api) };
}

type User = ReturnType<typeof open>['user'];

function findToggle(name: string | RegExp = /^Bình luận/) {
  return screen.findByRole('button', { name });
}

async function openComments(user: User) {
  await user.click(await findToggle());
  return screen.findByRole('region', { name: 'Bình luận' });
}

function field() {
  return screen.getByRole('textbox', { name: 'Viết bình luận' });
}

async function send(user: User, text: string) {
  await user.clear(field());
  await user.type(field(), text);
  await user.click(screen.getByRole('button', { name: 'Gửi' }));
}

/** The comments on the page: what each item says, in order. */
function shownTexts(area: HTMLElement) {
  return within(area)
    .queryAllByRole('listitem')
    .map((item) => item.querySelector('[data-slot="text"]')?.textContent);
}

function sentIds(api: FakeApi) {
  return api
    .changes()
    .map(({ body }) => (body as { requestId: string }).requestId);
}

describe('the comments of a post', () => {
  it('opens and closes them with the button, which says how many there are', async () => {
    const { api, user } = open([
      fakeComment({
        id: 'first',
        author: 'Bác Thử',
        createdAt: '2025-02-10T13:14:00Z',
        text: 'Đẹp quá',
      }),
      fakeComment({ id: 'second', text: 'Nhớ biển ghê\nHè này đi nữa nhé' }),
    ]);

    const toggle = await findToggle('Bình luận (2)');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(api.countOf(LIST)).toBe(0);

    const area = await openComments(user);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await within(area).findByText('Đẹp quá');
    expect(shownTexts(area)).toEqual([
      'Đẹp quá',
      'Nhớ biển ghê\nHè này đi nữa nhé',
    ]);
    const [first] = within(area).getAllByRole('listitem');
    expect(within(first!).getByText('Bác Thử')).toBeInTheDocument();
    expect(
      within(first!).getByText('10/02/2025 lúc 20:14'),
    ).toBeInTheDocument();

    await user.click(toggle);
    expect(area).not.toBeInTheDocument();
  });

  it('has them open at the address of the post', async () => {
    open([fakeComment({ text: 'Đẹp quá' })], { path: '/posts/trip' });

    expect(await screen.findByText('Đẹp quá')).toBeInTheDocument();
    expect(await findToggle()).toHaveAttribute('aria-expanded', 'true');
  });

  it('says that there are none yet', async () => {
    const { user } = open();

    expect(await findToggle('Bình luận')).toBeInTheDocument();
    const area = await openComments(user);
    expect(await within(area).findByText(EMPTY)).toBeInTheDocument();
  });

  it('explains an error, and loads again with "Thử lại"', async () => {
    const { api, user } = open([fakeComment({ text: 'Đẹp quá' })]);
    api.fail(LIST, 503);

    const area = await openComments(user);
    expect(await within(area).findByRole('alert')).toHaveTextContent(
      LOAD_FAILED,
    );
    expect(within(area).queryByText(EMPTY)).not.toBeInTheDocument();
    api.repair();
    await user.click(within(area).getByRole('button', { name: 'Thử lại' }));
    expect(await within(area).findByText('Đẹp quá')).toBeInTheDocument();
  });

  it('takes a post that is gone off Home', async () => {
    const { api, user } = open();
    const toggle = await findToggle();
    api.posts = [];

    await user.click(toggle);

    expect(await screen.findByText(GONE)).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });
});

describe('writing a comment', () => {
  it('shows it under the post, and empties the field for the next one', async () => {
    const { api, user } = open([fakeComment({ text: 'Đẹp quá' })]);
    const area = await openComments(user);
    await within(area).findByText('Đẹp quá');
    // Written by someone else after the comments were loaded
    api.comments = {
      trip: [
        ...api.comments.trip!,
        fakeComment({ id: 'other', text: 'Đi đâu thế?' }),
      ],
    };

    await send(user, '  Vui thật  ');

    expect(await findToggle('Bình luận (3)')).toBeInTheDocument();
    expect(shownTexts(area)).toEqual(['Đẹp quá', 'Đi đâu thế?', 'Vui thật']);
    expect(within(area).getByText(MEMBER.name)).toBeInTheDocument();
    expect(field()).toHaveValue('');
    expect(field()).toHaveFocus();
  });

  it('sends one comment when "Gửi" is pressed twice', async () => {
    const { api, user } = open();
    await openComments(user);
    await screen.findByText(EMPTY);
    await user.type(field(), 'Vui thật');
    const release = api.hold(SEND);

    const button = screen.getByRole('button', { name: 'Gửi' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(
      await screen.findByRole('button', { name: 'Đang gửi…' }),
    ).toBeInTheDocument();
    release();

    expect(await findToggle('Bình luận (1)')).toBeInTheDocument();
    expect(api.countOf(SEND)).toBe(1);
  });

  it('makes no second comment after a lost answer', async () => {
    const { api, user } = open();
    const area = await openComments(user);
    await screen.findByText(EMPTY);
    api.fail(SEND, 'lost answer');

    await send(user, 'Vui thật');
    expect(await screen.findByRole('alert')).toHaveTextContent(NOT_SENT);
    expect(field()).toHaveValue('Vui thật');

    api.repair();
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await findToggle('Bình luận (1)')).toBeInTheDocument();
    expect(shownTexts(area)).toEqual(['Vui thật']);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    const [first, second] = sentIds(api);
    expect(second).toBe(first);
  });

  it('shows the comment that did arrive, when the text was changed after a lost answer', async () => {
    const { api, user } = open();
    const area = await openComments(user);
    await screen.findByText(EMPTY);
    api.fail(SEND, 'lost answer');
    await send(user, 'Vui thật');
    await screen.findByText(NOT_SENT);
    api.repair();

    await send(user, 'Vui thật đấy');

    expect(await screen.findByText(ALREADY_SENT)).toBeInTheDocument();
    expect(await findToggle('Bình luận (1)')).toBeInTheDocument();
    expect(shownTexts(area)).toEqual(['Vui thật']);
    expect(field()).toHaveValue('Vui thật đấy');

    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await findToggle('Bình luận (2)')).toBeInTheDocument();
    expect(shownTexts(area)).toEqual(['Vui thật', 'Vui thật đấy']);
  });

  it('takes a new request for the next comment, and after a refusal', async () => {
    const { api, user } = open();
    await openComments(user);
    await screen.findByText(EMPTY);

    await send(user, 'Một');
    await findToggle('Bình luận (1)');
    api.fail(SEND, {
      status: 400,
      body: { status: 400, code: 'comment_too_long' },
    });
    await send(user, 'Hai');
    expect(await screen.findByText(TOO_LONG)).toBeInTheDocument();
    api.repair();
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    await findToggle('Bình luận (2)');

    expect(new Set(sentIds(api)).size).toBe(3);
  });

  it('counts the characters near the limit, and sends nothing over it', async () => {
    const { api, user } = open();
    await openComments(user);

    fireEvent.change(field(), { target: { value: 'a'.repeat(899) } });
    expect(screen.queryByText(/\/ 1000$/)).not.toBeInTheDocument();
    fireEvent.change(field(), { target: { value: 'a'.repeat(900) } });
    expect(screen.getByText('900 / 1000')).toBeInTheDocument();

    fireEvent.change(field(), { target: { value: 'a'.repeat(1001) } });
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(screen.getByRole('alert')).toHaveTextContent(TOO_LONG);
    expect(api.changes()).toEqual([]);

    fireEvent.change(field(), { target: { value: 'a'.repeat(1000) } });
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await findToggle('Bình luận (1)')).toBeInTheDocument();
  });

  it('sends nothing when nothing is written', async () => {
    const { api, user } = open();
    await openComments(user);

    fireEvent.change(field(), { target: { value: ' \n ' } });
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    expect(screen.getByRole('alert')).toHaveTextContent(NOTHING_WRITTEN);
    expect(field()).toHaveFocus();
    expect(api.changes()).toEqual([]);
  });

  it('keeps the text when the comments are closed and opened again', async () => {
    const { user } = open();
    await openComments(user);
    await user.type(field(), 'Chưa viết xong');

    await user.click(await findToggle());
    expect(
      screen.queryByRole('textbox', { name: 'Viết bình luận' }),
    ).not.toBeInTheDocument();
    await openComments(user);

    expect(field()).toHaveValue('Chưa viết xong');
  });

  it('takes a post off Home that was deleted meanwhile', async () => {
    const { api, user } = open();
    await openComments(user);
    await screen.findByText(EMPTY);
    api.posts = [];

    await send(user, 'Vui thật');

    expect(await screen.findByText(GONE)).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('leads to the entry page when the session has ended', async () => {
    const { api, user } = open();
    await openComments(user);
    await screen.findByText(EMPTY);
    api.session = null;

    await send(user, 'Vui thật');

    await waitFor(() =>
      expect(screen.queryByRole('article')).not.toBeInTheDocument(),
    );
  });

  it('leaves the number of comments on Home, also after going back', async () => {
    const { api, user, router } = open([], { path: '/' });
    await user.click(
      within(await screen.findByRole('article')).getByRole('link'),
    );
    await screen.findByRole('heading', { level: 1, name: 'Bài đăng' });
    await screen.findByText(EMPTY);

    await send(user, 'Vui thật');
    await findToggle('Bình luận (1)');
    const listed = api.countOf('GET /api/posts');
    await act(() => router.navigate(-1));

    await screen.findByRole('heading', { name: 'Bài đăng của cả nhà' });
    expect(await findToggle('Bình luận (1)')).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(api.countOf('GET /api/posts')).toBe(listed);
  });
});

describe('deleting a comment', () => {
  const OWN = fakeComment({
    id: 'own',
    author: MEMBER.name,
    text: 'Của tôi',
    canDelete: true,
  });
  const DELETE_OWN = `Xóa bình luận của ${MEMBER.name}`;
  const QUESTION = 'Xóa bình luận này?';

  async function ask(user: User, name = DELETE_OWN) {
    await user.click(await screen.findByRole('button', { name }));
    return screen.findByRole('alertdialog', { name: QUESTION });
  }

  it('asks first, and offers it only where the API allows it', async () => {
    const { api, user } = open([fakeComment({ id: 'other' }), OWN]);
    const area = await openComments(user);

    const dialog = await ask(user);
    expect(within(dialog).getByText('Không lấy lại được.')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Xóa bình luận của Cô Thử' }),
    ).not.toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }));

    expect(await screen.findByText(DELETED)).toBeInTheDocument();
    expect(shownTexts(area)).toEqual(['Ảnh đẹp quá']);
    expect(await findToggle('Bình luận (1)')).toHaveFocus();
    expect(api.changes().map(({ path }) => path)).toEqual([
      '/api/comments/own',
    ]);
  });

  it('lets the Admin delete the comment of another person', async () => {
    const { user } = open([fakeComment({ canDelete: true })], {
      session: ADMIN,
    });
    await openComments(user);

    const dialog = await ask(user, 'Xóa bình luận của Cô Thử');
    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }));

    expect(await screen.findByText(EMPTY)).toBeInTheDocument();
    expect(await findToggle('Bình luận')).toBeInTheDocument();
  });

  it('deletes nothing with "Không", and returns the focus', async () => {
    const { api, user } = open([OWN]);
    await openComments(user);

    const dialog = await ask(user);
    await user.click(within(dialog).getByRole('button', { name: 'Không' }));

    expect(dialog).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: DELETE_OWN })).toHaveFocus();
    expect(api.changes()).toEqual([]);
  });

  it('says in the dialog that it did not work, and tries again', async () => {
    const { api, user } = open([OWN]);
    await openComments(user);
    api.fail('DELETE /api/comments/own', 503);

    const dialog = await ask(user);
    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      NOT_DELETED,
    );
    api.repair();
    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }));

    expect(await screen.findByText(EMPTY)).toBeInTheDocument();
  });

  it('counts a comment that is already gone as deleted', async () => {
    const { api, user } = open([OWN]);
    await openComments(user);
    const dialog = await ask(user);
    api.comments = { trip: [] };

    await user.click(within(dialog).getByRole('button', { name: 'Xóa' }));

    expect(await screen.findByText(DELETED)).toBeInTheDocument();
    expect(await screen.findByText(EMPTY)).toBeInTheDocument();
  });
});

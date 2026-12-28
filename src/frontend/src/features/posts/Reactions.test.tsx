import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import {
  FakeApi,
  type FakePost,
  fakePost,
  type FakeReaction,
  MEMBER,
} from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const SET = 'PUT /api/posts/trip/reaction';
const REMOVE = 'DELETE /api/posts/trip/reaction';
const WHO = 'GET /api/posts/trip/reactions';
const NAMES = ['Yêu thích', 'Thích', 'Haha', 'Ngạc nhiên', 'Buồn'];
const NOT_SAVED = 'Chưa lưu được cảm xúc. Vui lòng kiểm tra mạng rồi thử lại.';
const GONE = 'Bài đăng này không còn nữa.';

function open(
  reactions: FakeReaction[] = [],
  { path = '/', post = {} }: { path?: string; post?: Partial<FakePost> } = {},
) {
  const api = new FakeApi();
  api.session = MEMBER;
  api.posts = [fakePost({ id: 'trip', ...post })];
  api.reactions = { trip: reactions };
  return { api, ...renderApp(path, api) };
}

type User = ReturnType<typeof open>['user'];

/** The button that opens the five, without a reaction or with the person's own. */
function findToggle(own?: string) {
  return screen.findByRole('button', {
    name: own === undefined ? 'Bày tỏ cảm xúc' : `Cảm xúc của bạn: ${own}`,
  });
}

function findAnyToggle() {
  return screen.findByRole('button', {
    name: /^(Bày tỏ cảm xúc|Cảm xúc của bạn: .+)$/,
  });
}

async function choose(user: User, name: string) {
  await user.click(await findAnyToggle());
  const group = screen.getByRole('group', { name: 'Chọn cảm xúc' });
  await user.click(within(group).getByRole('button', { name }));
}

/** The numbers under the post, as a screen reader says them, or `null` without any reaction. */
function counts() {
  return (
    screen
      .queryByRole('button', { name: /^Xem ai đã bày tỏ cảm xúc: / })
      ?.getAttribute('aria-label')
      ?.replace('Xem ai đã bày tỏ cảm xúc: ', '') ?? null
  );
}

function sentKinds(api: FakeApi) {
  return api
    .changes()
    .map(({ body }) => (body as { kind: string } | undefined)?.kind ?? null);
}

describe('reacting to a post', () => {
  it('offers the five by name, and marks the one that was chosen', async () => {
    const { user } = open([{ name: MEMBER.name, kind: 'laugh' }]);

    const toggle = await findToggle('Haha');
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);

    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const group = screen.getByRole('group', { name: 'Chọn cảm xúc' });
    const buttons = within(group).getAllByRole('button');
    // Only the names: a screen reader would read the emoji too, in words of its own
    for (const [index, name] of NAMES.entries()) {
      expect(buttons[index]).toHaveAccessibleName(name);
    }
    expect(
      buttons.map((button) => button.getAttribute('aria-pressed')),
    ).toEqual(['false', 'false', 'true', 'false', 'false']);
  });

  it('chooses, changes and removes a reaction', async () => {
    const { api, user } = open([{ name: 'Cô Thử', kind: 'heart' }]);
    await findToggle();
    expect(counts()).toBe('Yêu thích 1');

    await choose(user, 'Yêu thích');
    expect(await findToggle('Yêu thích')).toHaveFocus();
    expect(screen.queryByRole('group')).not.toBeInTheDocument();
    expect(counts()).toBe('Yêu thích 2');

    await choose(user, 'Buồn');
    await findToggle('Buồn');
    expect(counts()).toBe('Yêu thích 1, Buồn 1');

    // The chosen one again
    await choose(user, 'Buồn');
    expect(await findToggle()).toHaveFocus();
    expect(counts()).toBe('Yêu thích 1');

    await waitFor(() => expect(sentKinds(api)).toEqual(['heart', 'sad', null]));
    await waitFor(() =>
      expect(api.reactions.trip).toEqual([{ name: 'Cô Thử', kind: 'heart' }]),
    );
  });

  it('shows no numbers without a reaction', async () => {
    const { user } = open([{ name: MEMBER.name, kind: 'wow' }]);
    await findToggle('Ngạc nhiên');

    await choose(user, 'Ngạc nhiên');

    await findToggle();
    expect(counts()).toBeNull();
  });

  it('shows the choice before the API answers', async () => {
    const { api, user } = open();
    await findToggle();
    const release = api.hold(SET);

    await choose(user, 'Thích');
    expect(await findToggle('Thích')).toBeInTheDocument();
    expect(counts()).toBe('Thích 1');
    expect(api.reactions.trip).toEqual([]);

    release();
    await waitFor(() => expect(api.reactions.trip).toHaveLength(1));
    expect(await findToggle('Thích')).toBeInTheDocument();
    expect(counts()).toBe('Thích 1');
  });

  it.each([400, 503, 'no connection'] as const)(
    'goes back when the API does not take it (%s)',
    async (failure) => {
      const { api, user } = open([{ name: MEMBER.name, kind: 'heart' }]);
      await findToggle('Yêu thích');
      api.fail(SET, failure);

      await choose(user, 'Buồn');

      expect(await screen.findByText(NOT_SAVED)).toBeInTheDocument();
      expect(await findToggle('Yêu thích')).toBeInTheDocument();
      expect(counts()).toBe('Yêu thích 1');

      api.repair();
      await choose(user, 'Buồn');
      expect(await findToggle('Buồn')).toBeInTheDocument();
      expect(screen.queryByText(NOT_SAVED)).not.toBeInTheDocument();
    },
  );

  it('finds out after a lost answer that the choice was saved', async () => {
    const { api, user } = open();
    await findToggle();
    api.fail(SET, 'lost answer');

    await choose(user, 'Haha');

    await waitFor(() => expect(api.countOf('GET /api/posts/trip')).toBe(1));
    expect(await findToggle('Haha')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText(NOT_SAVED)).not.toBeInTheDocument(),
    );
  });

  it('sends quick taps one after the other, and the last one counts', async () => {
    const { api, user } = open();
    await findToggle();
    const release = api.hold(SET);

    await choose(user, 'Yêu thích');
    await choose(user, 'Thích');
    await choose(user, 'Buồn');

    expect(await findToggle('Buồn')).toBeInTheDocument();
    expect(counts()).toBe('Buồn 1');
    await waitFor(() => expect(sentKinds(api)).toEqual(['heart']));

    release();
    await waitFor(() =>
      expect(sentKinds(api)).toEqual(['heart', 'like', 'sad']),
    );
    await waitFor(() =>
      expect(api.reactions.trip).toEqual([{ name: MEMBER.name, kind: 'sad' }]),
    );
    expect(await findToggle('Buồn')).toBeInTheDocument();
    expect(counts()).toBe('Buồn 1');
  });

  it('keeps to the last tap when an earlier one fails', async () => {
    const { api, user } = open([{ name: MEMBER.name, kind: 'heart' }]);
    await findToggle('Yêu thích');
    api.fail(REMOVE, 503);
    const release = api.hold(REMOVE);

    await choose(user, 'Yêu thích');
    await choose(user, 'Haha');
    release();

    await waitFor(() =>
      expect(api.reactions.trip).toEqual([
        { name: MEMBER.name, kind: 'laugh' },
      ]),
    );
    expect(await findToggle('Haha')).toBeInTheDocument();
    expect(screen.queryByText(NOT_SAVED)).not.toBeInTheDocument();
  });

  it('is not undone by an older answer about the post', async () => {
    // The page asks again for a post while its photo is processed
    const { api, user } = open([], {
      post: {
        photos: [{ id: 'new', state: 'Processing', width: null, height: null }],
      },
    });
    await findToggle();
    const answer = api.answer.bind(api);
    let release = () => {};
    const isReleased = new Promise<void>((resolve) => {
      release = resolve;
    });
    let isAsked = false;
    api.answer = async (request) => {
      const result = await answer(request);
      if (request.method === 'GET' && request.path === '/api/posts/trip') {
        // Answered from before the reaction, and arriving after it
        isAsked = true;
        await isReleased;
      }
      return result;
    };
    await waitFor(() => expect(isAsked).toBe(true), { timeout: 5000 });

    await choose(user, 'Thích');
    await waitFor(() => expect(api.reactions.trip).toHaveLength(1));
    await act(async () => {
      release();
      await new Promise((resolve) => setTimeout(resolve, 100));
    });

    // At once: the next question, 3 seconds later, would repair it
    expect(counts()).toBe('Thích 1');
  }, 10_000);

  it('keeps the choice when the person opens the post before the answer', async () => {
    const { api, user } = open();
    await findToggle();
    const release = api.hold(SET);
    await choose(user, 'Thích');

    await user.click(within(screen.getByRole('article')).getByRole('link'));
    await screen.findByRole('heading', { level: 1, name: 'Bài đăng' });
    expect(await findToggle('Thích')).toBeInTheDocument();

    release();
    await waitFor(() => expect(api.reactions.trip).toHaveLength(1));
    expect(await findToggle('Thích')).toBeInTheDocument();
    expect(counts()).toBe('Thích 1');
  });

  it('takes a post off Home that was deleted meanwhile', async () => {
    const { api, user } = open();
    await findToggle();
    api.posts = [];

    await choose(user, 'Thích');

    expect(await screen.findByText(GONE)).toBeInTheDocument();
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('leads to the entry page when the session has ended', async () => {
    const { api, user } = open();
    await findToggle();
    api.session = null;

    await choose(user, 'Thích');

    await waitFor(() =>
      expect(screen.queryByRole('article')).not.toBeInTheDocument(),
    );
  });
});

describe('who reacted', () => {
  const REACTIONS = [
    { name: 'Bác Thử', kind: 'like' },
    { name: 'Cô Thử', kind: 'heart' },
    { name: 'Chú Thử', kind: 'like' },
  ];

  async function openWho(user: User) {
    await user.click(
      await screen.findByRole('button', { name: /^Xem ai đã bày tỏ/ }),
    );
    return screen.findByRole('dialog', { name: 'Cảm xúc của cả nhà' });
  }

  it('says who chose what, and returns the focus', async () => {
    const { user } = open(REACTIONS);

    const dialog = await openWho(user);
    const hearts = await within(dialog).findByRole('list', {
      name: 'Yêu thích',
    });
    expect(hearts).toHaveTextContent(/^Cô Thử$/);
    const likes = within(dialog).getByRole('list', { name: 'Thích' });
    expect(
      within(likes)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Bác Thử', 'Chú Thử']);
    expect(within(dialog).getAllByRole('list')).toHaveLength(2);

    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(
      screen.getByRole('button', { name: /^Xem ai đã bày tỏ/ }),
    ).toHaveFocus();
  });

  it('explains an error, and loads again with "Thử lại"', async () => {
    const { api, user } = open(REACTIONS);
    api.fail(WHO, 503);

    const dialog = await openWho(user);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      'Chưa tải được cảm xúc.',
    );
    api.repair();
    await user.click(within(dialog).getByRole('button', { name: 'Thử lại' }));

    expect(await within(dialog).findByText('Cô Thử')).toBeInTheDocument();
  });

  it('says that nobody did, when the reactions are gone meanwhile', async () => {
    const { api, user } = open(REACTIONS);
    await findToggle();
    api.reactions = { trip: [] };

    const dialog = await openWho(user);

    expect(
      await within(dialog).findByText('Chưa có ai bày tỏ cảm xúc.'),
    ).toBeInTheDocument();
  });

  it('knows the own new reaction', async () => {
    const { api, user } = open(REACTIONS);
    let dialog = await openWho(user);
    await within(dialog).findByText('Cô Thử');
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));

    await choose(user, 'Yêu thích');
    await waitFor(() => expect(api.reactions.trip).toHaveLength(4));
    dialog = await openWho(user);

    expect(await within(dialog).findByText(MEMBER.name)).toBeInTheDocument();
  });
});

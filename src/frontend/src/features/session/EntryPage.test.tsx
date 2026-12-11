import { act, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { ADMIN, FakeApi, GOOD_CODE, MEMBER } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const ME = 'GET /api/access/me';
const ENTER = 'POST /api/access/enter';
const ENTER_LABEL = 'Vào Family Memories';
const BAD_CODE = 'refused-invented-code';
const HOME = 'Máy chủ đang hoạt động bình thường.';
const REFUSED = /Link này không còn dùng được/;

let api: FakeApi;

beforeEach(() => {
  api = new FakeApi();
});

function findEnterButton() {
  return screen.findByRole('button', { name: ENTER_LABEL });
}

// What a browser does when a link is pasted into a tab that already shows the app: it does not load the page again
function pasteLink(code: string) {
  act(() => {
    window.location.hash = code;
  });
}

describe('EntryPage', () => {
  it('offers no button when the address holds no code', async () => {
    renderApp('/', api);

    expect(
      await screen.findByText(/người quản lý gửi cho bạn một đường link riêng/),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('enters nobody when a link is only opened', async () => {
    renderApp(`/#${GOOD_CODE}`, api);

    expect(await findEnterButton()).toBeInTheDocument();
    // The question that every page asks (T4-301), which changes nothing
    expect(api.requests.map(({ method, path }) => `${method} ${path}`)).toEqual(
      [ME],
    );
    expect(window.location.hash).toBe(`#${GOOD_CODE}`);
  });

  it('enters on the tap, and the code is nowhere afterwards', async () => {
    const { user, readMemory } = renderApp(`/#${GOOD_CODE}`, api);
    const button = await findEnterButton();
    const entriesBefore = window.history.length;

    await user.click(button);

    expect(await screen.findByText(HOME)).toBeInTheDocument();
    expect(screen.getAllByText(MEMBER.name).length).toBeGreaterThan(0);
    expect(api.changes()).toEqual([
      {
        method: 'POST',
        path: '/api/access/enter',
        body: { code: GOOD_CODE },
      },
    ]);
    await waitFor(() => expect(window.location.hash).toBe(''));
    // Replaced, not added: going back must not find the code
    expect(window.history.length).toBe(entriesBefore);
    expect(readMemory()).not.toContain(GOOD_CODE);
  });

  it('enters once when tapped twice', async () => {
    const release = api.hold(ENTER);
    const { user } = renderApp(`/#${GOOD_CODE}`, api);

    await user.dblClick(await findEnterButton());
    release();

    expect(await screen.findByText(HOME)).toBeInTheDocument();
    expect(api.countOf(ENTER)).toBe(1);
  });

  it('says only that the link does not work, and forgets the code', async () => {
    const { user, readMemory } = renderApp(`/#${BAD_CODE}`, api);

    await user.click(await findEnterButton());

    expect(await screen.findByText(REFUSED)).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe(''));
    expect(screen.getByRole('alert')).toHaveTextContent(REFUSED);
    expect(
      screen.queryByRole('button', { name: ENTER_LABEL }),
    ).not.toBeInTheDocument();
    expect(readMemory()).not.toContain(BAD_CODE);
  });

  it('accepts a second link pasted into the same tab', async () => {
    const { user } = renderApp(`/#${BAD_CODE}`, api);
    await user.click(await findEnterButton());
    await screen.findByText(REFUSED);
    await waitFor(() => expect(window.location.hash).toBe(''));

    pasteLink(GOOD_CODE);
    await user.click(await findEnterButton());

    expect(await screen.findByText(HOME)).toBeInTheDocument();
    await waitFor(() => expect(window.location.hash).toBe(''));
  });

  it('keeps a link pasted while the first one is being refused', async () => {
    const release = api.hold(ENTER);
    const { user } = renderApp(`/#${BAD_CODE}`, api);
    await user.click(await findEnterButton());

    pasteLink(GOOD_CODE);
    release();

    expect(await findEnterButton()).toBeEnabled();
    expect(window.location.hash).toBe(`#${GOOD_CODE}`);
    expect(screen.queryByText(REFUSED)).not.toBeInTheDocument();
  });

  it.each([
    [429, /Vui lòng đợi một phút/],
    ['no connection', /Vui lòng kiểm tra mạng/],
    ['not the api', /Vui lòng kiểm tra mạng/],
    [500, /Vui lòng kiểm tra mạng/],
  ] as const)('can be tapped again after "%s"', async (failure, message) => {
    api.fail(ENTER, failure);
    const { user } = renderApp(`/#${GOOD_CODE}`, api);
    await user.click(await findEnterButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText(REFUSED)).not.toBeInTheDocument();

    api.repair();
    await user.click(await findEnterButton());

    expect(await screen.findByText(HOME)).toBeInTheDocument();
  });

  it.each([MEMBER, ADMIN])(
    'leads $role, already signed in, into the app without using the link',
    async (session) => {
      api.session = session;

      const { readMemory } = renderApp(`/#${GOOD_CODE}`, api);

      expect(await screen.findByText(HOME)).toBeInTheDocument();
      await waitFor(() => expect(window.location.hash).toBe(''));
      expect(api.changes()).toEqual([]);
      expect(readMemory()).not.toContain(GOOD_CODE);
    },
  );

  it('removes the code of a link pasted while the app is open', async () => {
    api.session = MEMBER;
    renderApp('/', api);
    await screen.findByText(HOME);

    pasteLink(GOOD_CODE);

    await waitFor(() => expect(window.location.hash).toBe(''));
    expect(api.changes()).toEqual([]);
  });
});

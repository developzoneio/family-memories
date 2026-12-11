import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';

import { ADMIN, FakeApi, GOOD_PASSWORD, MEMBER } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const SIGN_IN = 'POST /api/admin/sign-in';

let api: FakeApi;

beforeEach(() => {
  api = new FakeApi();
});

async function openSignIn() {
  const app = renderApp('/admin', api);
  const username =
    await screen.findByLabelText<HTMLInputElement>('Tên đăng nhập');
  const password = screen.getByLabelText<HTMLInputElement>('Mật khẩu');

  async function submit(values: { username: string; password: string }) {
    await app.user.clear(username);
    await app.user.type(username, values.username);
    await app.user.clear(password);
    await app.user.type(password, values.password);
    await app.user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
  }

  return { ...app, username, password, submit };
}

function findManagementPage() {
  return screen.findByRole('heading', { level: 1, name: 'Thành viên' });
}

describe('AdminSignInPage', () => {
  it('is a form that a password manager recognizes and a phone does not correct', async () => {
    const { username, password } = await openSignIn();

    expect(username).toHaveAttribute('autocomplete', 'username');
    expect(username).toHaveAttribute('autocapitalize', 'none');
    expect(username).toHaveAttribute('autocorrect', 'off');
    expect(username).toHaveAttribute('spellcheck', 'false');
    expect(password).toHaveAttribute('type', 'password');
    expect(password).toHaveAttribute('autocomplete', 'current-password');
    // If the page's script failed, GET would put the password in the address
    expect(username.form).toHaveAttribute('method', 'post');
  });

  it('opens the management page, and keeps the password nowhere', async () => {
    const { submit, readMemory } = await openSignIn();

    await submit({ username: ADMIN.name, password: GOOD_PASSWORD });

    expect(await findManagementPage()).toBeInTheDocument();
    expect(api.changes()).toEqual([
      {
        method: 'POST',
        path: '/api/admin/sign-in',
        body: { username: ADMIN.name, password: GOOD_PASSWORD },
      },
    ]);
    expect(readMemory()).not.toContain(GOOD_PASSWORD);
  });

  it.each([
    { username: ADMIN.name, password: 'wrong password' },
    { username: 'wrong', password: GOOD_PASSWORD },
  ])('says the same whichever was wrong', async (values) => {
    const { submit, username, password, readMemory } = await openSignIn();

    await submit(values);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Tên đăng nhập hoặc mật khẩu không đúng.',
    );
    expect(username).toHaveValue(values.username);
    expect(password).toHaveValue('');
    expect(password).toHaveFocus();
    expect(readMemory()).not.toContain(values.password);
  });

  it('can be tried again after a refusal', async () => {
    const { submit } = await openSignIn();
    await submit({ username: ADMIN.name, password: 'wrong password' });
    await screen.findByRole('alert');

    await submit({ username: ADMIN.name, password: GOOD_PASSWORD });

    expect(await findManagementPage()).toBeInTheDocument();
  });

  it.each([
    [429, /Vui lòng đợi một phút/],
    ['no connection', /Vui lòng kiểm tra mạng/],
    [500, /Vui lòng kiểm tra mạng/],
  ] as const)('explains "%s"', async (failure, message) => {
    api.fail(SIGN_IN, failure);
    const { submit } = await openSignIn();

    await submit({ username: ADMIN.name, password: GOOD_PASSWORD });

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(api.countOf(SIGN_IN)).toBe(1);
  });

  it('sends nothing while a field is empty', async () => {
    const { user, username } = await openSignIn();

    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));

    expect(
      await screen.findByText('Vui lòng nhập tên đăng nhập.'),
    ).toBeInTheDocument();
    expect(screen.getByText('Vui lòng nhập mật khẩu.')).toBeInTheDocument();
    expect(username).toHaveAccessibleDescription(
      'Vui lòng nhập tên đăng nhập.',
    );
    expect(username).toBeInvalid();
    expect(username).toHaveFocus();
    expect(api.changes()).toEqual([]);
  });

  it('leads a member home', async () => {
    api.session = MEMBER;

    renderApp('/admin', api);

    expect(
      await screen.findByText('Máy chủ đang hoạt động bình thường.'),
    ).toBeInTheDocument();
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(screen.queryByLabelText('Mật khẩu')).not.toBeInTheDocument();
  });
});

import { onlineManager } from '@tanstack/react-query';
import { act, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, onTestFinished } from 'vitest';

import { ADMIN, FakeApi, type FakePerson, MEMBER } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const ME = 'GET /api/access/me';
const PEOPLE = 'GET /api/admin/people';
const ASK_FOR_LINK = /người quản lý gửi cho bạn một đường link riêng/;
const HOME = 'Máy chủ đang hoạt động bình thường.';
const OFFLINE = 'Chưa kết nối được';
const PERSON: FakePerson = {
  id: 'a',
  name: 'Chú Mẫu',
  state: 'Active',
  lastUsedAt: null,
};

let api: FakeApi;

beforeEach(() => {
  api = new FakeApi();
  api.people = [PERSON];
});

// What TanStack Query listens to when a person comes back to the tab
function returnToTab() {
  act(() => {
    window.dispatchEvent(new Event('visibilitychange'));
  });
}

async function findAppOf(name: string) {
  expect(await screen.findByText(HOME)).toBeInTheDocument();
  expect(screen.getAllByText(name).length).toBeGreaterThan(0);
}

describe('who is signed in', () => {
  it('shows nothing of the app before the API has answered', async () => {
    api.session = MEMBER;
    const release = api.hold(ME);

    renderApp('/', api);

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Đang mở Family Memories…',
    );
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
    expect(screen.queryByText(ASK_FOR_LINK)).not.toBeInTheDocument();

    release();
    await findAppOf(MEMBER.name);
  });

  it('shows the entry page to a person who is signed out', async () => {
    renderApp('/', api);

    expect(await screen.findByText(ASK_FOR_LINK)).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();
  });

  it('shows a member the app, without anything of the Admin', async () => {
    api.session = MEMBER;

    renderApp('/', api);

    await findAppOf(MEMBER.name);
    expect(screen.queryByText('Thành viên')).not.toBeInTheDocument();
    expect(api.countOf(PEOPLE)).toBe(0);
  });

  it('shows the Admin the app, with the way to the management page', async () => {
    api.session = ADMIN;
    const { user } = renderApp('/', api);
    await findAppOf(ADMIN.name);

    const sidebar = screen.getByRole('navigation', {
      name: 'Điều hướng chính',
    });
    await user.click(within(sidebar).getByRole('link', { name: 'Thành viên' }));

    expect(await screen.findByText(PERSON.name)).toBeInTheDocument();
    expect(window.location.pathname).toBe('/admin');
    expect(api.countOf(ME)).toBe(1);
  });

  it('leads an unknown address home', async () => {
    api.session = MEMBER;

    renderApp('/albums', api);

    await findAppOf(MEMBER.name);
    expect(window.location.pathname).toBe('/');
  });
});

describe('no connection', () => {
  it.each([
    'no connection',
    'not the api',
    'not a person',
    500,
    502,
    403,
    429,
  ] as const)('does not mistake "%s" for being signed out', async (failure) => {
    api.session = MEMBER;
    api.fail(ME, failure);
    const { user } = renderApp('/', api);

    expect(
      await screen.findByRole('heading', { name: OFFLINE }),
    ).toBeInTheDocument();
    expect(screen.queryByText(ASK_FOR_LINK)).not.toBeInTheDocument();
    expect(screen.queryByRole('navigation')).not.toBeInTheDocument();

    api.repair();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    await findAppOf(MEMBER.name);
  });

  it('says so even when the browser itself knows it is offline', async () => {
    onTestFinished(() => onlineManager.setOnline(true));
    onlineManager.setOnline(false);
    api.fail(ME, 'no connection');

    renderApp('/', api);

    expect(
      await screen.findByRole('heading', { name: OFFLINE }),
    ).toBeInTheDocument();
  });

  it('keeps the app open when a later check fails', async () => {
    api.session = MEMBER;
    renderApp('/', api);
    await findAppOf(MEMBER.name);
    const before = api.countOf(ME);

    api.fail(ME, 'no connection');
    returnToTab();

    // The check and its one repetition
    await waitFor(() => expect(api.countOf(ME)).toBe(before + 2));
    expect(screen.getByText(HOME)).toBeInTheDocument();
    expect(screen.queryByText(OFFLINE)).not.toBeInTheDocument();
  });
});

describe('losing the session', () => {
  it('returns a revoked member to the entry page', async () => {
    api.session = MEMBER;
    renderApp('/', api);
    await findAppOf(MEMBER.name);

    api.session = null;
    returnToTab();

    expect(await screen.findByText(ASK_FOR_LINK)).toBeInTheDocument();
    expect(screen.queryByText(MEMBER.name)).not.toBeInTheDocument();
  });

  it('returns the Admin to the sign-in page when a change is refused', async () => {
    api.session = ADMIN;
    const { user, readMemory } = renderApp('/admin', api);
    await screen.findByText(PERSON.name);

    api.session = null;
    await user.type(screen.getByLabelText('Tên'), 'Cô Mẫu');
    await user.click(screen.getByRole('button', { name: 'Thêm và tạo link' }));

    expect(await screen.findByLabelText('Mật khẩu')).toBeInTheDocument();
    expect(readMemory()).not.toContain(PERSON.name);
    expect(api.countOf('POST /api/admin/people')).toBe(1);
  });

  it('returns the Admin to the sign-in page when the list is refused', async () => {
    api.session = ADMIN;
    api.fail(PEOPLE, 401);

    renderApp('/admin', api);

    expect(await screen.findByLabelText('Mật khẩu')).toBeInTheDocument();
    expect(api.countOf(PEOPLE)).toBe(1);
  });

  it('closes the management page when the device now belongs to a member', async () => {
    api.session = ADMIN;
    const { readMemory } = renderApp('/admin', api);
    await screen.findByText(PERSON.name);

    api.session = MEMBER;
    returnToTab();

    await findAppOf(MEMBER.name);
    await waitFor(() => expect(window.location.pathname).toBe('/'));
    expect(readMemory()).not.toContain(PERSON.name);
  });

  it('asks again who is signed in when the Admin is told they are not', async () => {
    api.session = ADMIN;
    const { user } = renderApp('/admin', api);
    await screen.findByText(PERSON.name);

    api.session = MEMBER;
    await user.type(screen.getByLabelText('Tên'), 'Cô Mẫu');
    await user.click(screen.getByRole('button', { name: 'Thêm và tạo link' }));

    await findAppOf(MEMBER.name);
  });

  it('does not repeat a request that was forbidden', async () => {
    api.session = ADMIN;
    api.fail(PEOPLE, 403);
    renderApp('/admin', api);

    expect(
      await screen.findByText(/Chưa tải được danh sách/),
    ).toBeInTheDocument();
    expect(api.countOf(PEOPLE)).toBe(1);
  });
});

describe('signing out', () => {
  it('forgets everything the Admin saw', async () => {
    api.session = ADMIN;
    const { user, readMemory } = renderApp('/admin', api);
    await screen.findByText(PERSON.name);

    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(await screen.findByLabelText('Mật khẩu')).toBeInTheDocument();
    expect(readMemory()).not.toContain(PERSON.name);
    expect(readMemory()).not.toContain(ADMIN.name);
  });

  it('counts as done when the session had already ended', async () => {
    api.session = MEMBER;
    const { user } = renderApp('/', api);
    await findAppOf(MEMBER.name);

    api.session = null;
    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(await screen.findByText(ASK_FOR_LINK)).toBeInTheDocument();
  });

  it('does not pretend when there is no connection', async () => {
    api.session = MEMBER;
    api.fail('POST /api/access/sign-out', 'no connection');
    const { user } = renderApp('/', api);
    await findAppOf(MEMBER.name);

    await user.click(screen.getByRole('button', { name: 'Đăng xuất' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa đăng xuất được.',
    );
    expect(screen.getByText(HOME)).toBeInTheDocument();
  });
});

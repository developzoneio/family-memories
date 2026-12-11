import { screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ADMIN, FakeApi, type FakePerson } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const LIST = 'GET /api/admin/people';

const NEW: FakePerson = {
  id: 'new',
  name: 'Chú Mẫu',
  state: 'NeverEntered',
  lastUsedAt: null,
};
const ACTIVE: FakePerson = {
  id: 'active',
  name: 'Cô Mẫu',
  state: 'Active',
  // Local time, so that the test passes in every time zone. The API writes more digits than JavaScript does.
  lastUsedAt: new Date(2026, 11, 5, 20, 14)
    .toISOString()
    .replace('.000Z', '.1234567+00:00'),
};
const REVOKED: FakePerson = {
  id: 'revoked',
  name: 'Dì Mẫu',
  state: 'Revoked',
  lastUsedAt: null,
};

let api: FakeApi;

beforeEach(() => {
  api = new FakeApi();
  api.session = ADMIN;
  api.people = [NEW, ACTIVE, REVOKED];
});

async function openPage() {
  const app = renderApp('/admin', api);
  await screen.findByText(NEW.name);

  async function add(name: string) {
    await app.user.type(screen.getByLabelText('Tên'), name);
    await app.user.click(
      screen.getByRole('button', { name: 'Thêm và tạo link' }),
    );
  }

  async function press(name: string) {
    await app.user.click(screen.getByRole('button', { name }));
  }

  return { ...app, add, press };
}

// The list is hidden from assistive technology while a dialog is shown over it
function getPerson(name: string) {
  return screen.getByRole('listitem', { name, hidden: true });
}

function findLinkDialog(name: string) {
  return screen.findByRole('dialog', { name: `Link của ${name}` });
}

function getFullLink() {
  return `${window.location.origin}/#${api.lastCode()}`;
}

describe('the list', () => {
  it('shows each person, their state and when they last used the app', async () => {
    await openPage();

    expect(getPerson(NEW.name)).toHaveTextContent('Chưa vào lần nào');
    expect(getPerson(NEW.name)).not.toHaveTextContent('Dùng lần cuối');
    expect(getPerson(ACTIVE.name)).toHaveTextContent('Đang dùng');
    expect(getPerson(ACTIVE.name)).toHaveTextContent(
      'Dùng lần cuối: 20:14 05/12/2026',
    );
    expect(getPerson(REVOKED.name)).toHaveTextContent('Đã thu hồi');
  });

  it('offers only what applies to each person', async () => {
    await openPage();

    const actionsOf = (name: string) =>
      within(getPerson(name))
        .getAllByRole('button')
        .map((button) => button.textContent);

    expect(actionsOf(NEW.name)).toEqual(['Đổi tên', 'Đổi link', 'Thu hồi']);
    expect(actionsOf(ACTIVE.name)).toEqual(['Đổi tên', 'Đổi link', 'Thu hồi']);
    expect(actionsOf(REVOKED.name)).toEqual(['Đổi tên', 'Cho vào lại']);
  });

  it('says when it is empty', async () => {
    api.people = [];
    renderApp('/admin', api);

    expect(
      await screen.findByText('Chưa có ai trong danh sách.'),
    ).toBeInTheDocument();
  });

  it('can be loaded again after a failure', async () => {
    api.fail(LIST, 'no connection');
    const { user } = renderApp('/admin', api);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Chưa tải được danh sách/,
    );
    expect(screen.queryByText('Chưa có ai trong danh sách.')).toBeNull();

    api.repair();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));

    expect(await screen.findByText(NEW.name)).toBeInTheDocument();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});

describe('adding a person', () => {
  it('shows the link once, with a copy button and a warning', async () => {
    const { user, add, readMemory } = await openPage();

    await add('  Ông Mẫu ');

    const dialog = await findLinkDialog('Ông Mẫu');
    const link = getFullLink();
    expect(within(dialog).getByLabelText('Đường link')).toHaveValue(link);
    expect(dialog).toHaveTextContent('Link này chỉ hiện một lần.');
    expect(api.changes()).toEqual([
      { method: 'POST', path: '/api/admin/people', body: { name: 'Ông Mẫu' } },
    ]);

    await user.click(within(dialog).getByRole('button', { name: 'Chép link' }));
    expect(await within(dialog).findByText(/^Đã chép/)).toBeInTheDocument();
    expect(await navigator.clipboard.readText()).toBe(link);

    await user.click(within(dialog).getByRole('button', { name: 'Xong' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readMemory()).not.toContain(api.lastCode());
    expect(await screen.findByText('Ông Mẫu')).toBeInTheDocument();
    expect(screen.getByLabelText('Tên')).toHaveValue('');
  });

  it.each(['refuses', 'cannot'])(
    'selects the link when the browser %s to copy',
    async (way) => {
      const { user, add } = await openPage();
      if (way === 'refuses') {
        vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(
          new DOMException('refused', 'NotAllowedError'),
        );
      } else {
        vi.spyOn(navigator, 'clipboard', 'get').mockReturnValue(
          undefined as unknown as Clipboard,
        );
      }
      await add('Ông Mẫu');
      const dialog = await findLinkDialog('Ông Mẫu');

      await user.click(
        within(dialog).getByRole('button', { name: 'Chép link' }),
      );

      expect(
        await within(dialog).findByText(/bạn hãy tự chép/),
      ).toBeInTheDocument();
      const field =
        within(dialog).getByLabelText<HTMLTextAreaElement>('Đường link');
      expect(field).toHaveFocus();
      expect(field.value.slice(field.selectionStart, field.selectionEnd)).toBe(
        getFullLink(),
      );
      expect(within(dialog).queryByText(/^Đã chép/)).toBeNull();
    },
  );

  it('keeps the link when the page around it is tapped', async () => {
    const { user, add } = await openPage();
    await add('Ông Mẫu');
    await findLinkDialog('Ông Mẫu');

    const overlay = document.querySelector('[data-slot="dialog-overlay"]');
    expect(overlay).not.toBeNull();
    await user.click(overlay as Element);

    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it.each(['   ', 'x'.repeat(61)])('refuses the name "%s"', async (name) => {
    const { add } = await openPage();

    await add(name);

    expect(
      await screen.findByText('Tên phải có từ 1 đến 60 ký tự.'),
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Tên')).toBeInvalid();
    expect(api.changes()).toEqual([]);
  });

  it.each([
    ['no connection', /Vui lòng kiểm tra mạng/],
    [400, /từ 1 đến 60 ký tự/],
  ] as const)('explains "%s" and keeps the name', async (failure, message) => {
    api.fail('POST /api/admin/people', failure);
    const { add } = await openPage();

    await add('Ông Mẫu');

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.getByLabelText('Tên')).toHaveValue('Ông Mẫu');
    // The person may have been added all the same
    await waitFor(() => expect(api.countOf(LIST)).toBe(2));
  });
});

describe('renaming a person', () => {
  it('changes the name', async () => {
    const { user, press } = await openPage();

    await press('Đổi tên Chú Mẫu');
    const dialog = screen.getByRole('dialog', { name: 'Đổi tên Chú Mẫu' });
    const field = within(dialog).getByLabelText('Tên');
    expect(field).toHaveValue('Chú Mẫu');
    await user.clear(field);
    await user.type(field, 'Chú Mới{Enter}');

    expect(await screen.findByText('Chú Mới')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByText('Đã đổi tên thành Chú Mới.')).toBeInTheDocument();
    expect(api.changes()).toEqual([
      {
        method: 'PATCH',
        path: '/api/admin/people/new',
        body: { name: 'Chú Mới' },
      },
    ]);
  });

  it.each([
    [404, /Không tìm thấy người này/],
    [409, /vừa được thay đổi ở nơi khác/],
    ['no connection', /Vui lòng kiểm tra mạng/],
  ] as const)('explains "%s"', async (failure, message) => {
    api.fail('PATCH /api/admin/people/new', failure);
    const { user, press } = await openPage();
    await press('Đổi tên Chú Mẫu');
    const dialog = screen.getByRole('dialog');

    await user.type(within(dialog).getByLabelText('Tên'), ' A{Enter}');

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(message);
    await waitFor(() => expect(api.countOf(LIST)).toBe(2));
  });
});

describe.each([
  {
    title: 'replacing a link',
    button: 'Đổi link của Cô Mẫu',
    question: 'Đổi link của Cô Mẫu?',
    confirm: 'Đổi link',
    path: '/api/admin/people/active/link',
  },
  {
    title: 'revoking access',
    button: 'Thu hồi quyền vào của Cô Mẫu',
    question: 'Thu hồi quyền vào của Cô Mẫu?',
    confirm: 'Thu hồi',
    path: '/api/admin/people/active/revoke',
  },
])('$title', ({ button, question, confirm, path }) => {
  it('asks first, and changes nothing on "Không"', async () => {
    const { user, press } = await openPage();

    await press(button);

    const dialog = screen.getByRole('alertdialog', { name: question });
    expect(api.changes()).toEqual([]);
    // The harmless answer has the focus, so pressing Enter twice changes nothing
    const no = within(dialog).getByRole('button', { name: 'Không' });
    expect(no).toHaveFocus();
    await user.click(no);

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(api.changes()).toEqual([]);
  });

  it('changes it after the confirmation', async () => {
    const { user, press } = await openPage();

    await press(button);
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: confirm,
      }),
    );

    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    expect(api.changes()).toEqual([{ method: 'POST', path, body: undefined }]);
    await waitFor(() =>
      expect(getPerson(ACTIVE.name)).not.toHaveTextContent('Đang dùng'),
    );
  });

  it('keeps asking and explains when it fails', async () => {
    api.fail(`POST ${path}`, 409);
    const { user, press } = await openPage();

    await press(button);
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: confirm }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      /vừa được thay đổi ở nơi khác/,
    );
    await waitFor(() => expect(api.countOf(LIST)).toBe(2));
  });
});

describe('after a change of access', () => {
  it('shows the new link', async () => {
    const { user, press } = await openPage();

    await press('Đổi link của Cô Mẫu');
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Đổi link',
      }),
    );

    const dialog = await findLinkDialog('Cô Mẫu');
    expect(within(dialog).getByLabelText('Đường link')).toHaveValue(
      getFullLink(),
    );
  });

  it('says that access was revoked', async () => {
    const { user, press } = await openPage();

    await press('Thu hồi quyền vào của Cô Mẫu');
    await user.click(
      within(screen.getByRole('alertdialog')).getByRole('button', {
        name: 'Thu hồi',
      }),
    );

    expect(
      await screen.findByText('Đã thu hồi quyền vào của Cô Mẫu.'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(getPerson('Cô Mẫu')).toHaveTextContent('Cho vào lại'),
    );
  });

  it('gives access back with a new link', async () => {
    const { press } = await openPage();

    await press('Cho vào lại: Dì Mẫu');

    const dialog = await findLinkDialog('Dì Mẫu');
    expect(within(dialog).getByLabelText('Đường link')).toHaveValue(
      getFullLink(),
    );
    expect(api.changes()).toEqual([
      {
        method: 'POST',
        path: '/api/admin/people/revoked/link',
        body: undefined,
      },
    ]);
  });

  it('explains when access could not be given back', async () => {
    api.fail('POST /api/admin/people/revoked/link', 'no connection');
    const { press } = await openPage();

    await press('Cho vào lại: Dì Mẫu');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      /Vui lòng kiểm tra mạng/,
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });
});

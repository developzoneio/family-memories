import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { AppShell } from './AppShell';

const PLACEHOLDERS = ['Album'];

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

function renderShell({ isAdmin = false } = {}) {
  return render(
    <MemoryRouter>
      <AppShell
        isAdmin={isAdmin}
        userName="Bà Thử"
        account={<button type="button">Đăng xuất</button>}
      >
        <p>Nội dung</p>
      </AppShell>
    </MemoryRouter>,
  );
}

// Both navigation patterns are in the document; CSS breakpoints, which jsdom does not apply, hide one of them.
function getPlaceholders(label: string) {
  const buttons = screen.getAllByRole('button', { name: new RegExp(label) });
  expect(buttons).toHaveLength(2);

  return buttons;
}

describe('AppShell', () => {
  it.each(PLACEHOLDERS)('disables %s and labels it as coming soon', (label) => {
    renderShell();

    for (const button of getPlaceholders(label)) {
      expect(button).toBeDisabled();
      expect(within(button).getByText('Sắp ra mắt')).toBeInTheDocument();
    }
  });

  it.each(PLACEHOLDERS)('does nothing when %s is activated', async (label) => {
    const user = userEvent.setup();
    const { container } = renderShell();
    const htmlBefore = container.innerHTML;

    for (const button of getPlaceholders(label)) {
      await user.click(button);
    }

    expect(container.innerHTML).toBe(htmlBefore);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('labels the placeholders in the drawer too', async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole('button', { name: 'Mở menu' }));

    const drawer = screen.getByRole('dialog', { name: 'Menu điều hướng' });
    for (const label of PLACEHOLDERS) {
      const button = within(drawer).getByRole('button', {
        name: new RegExp(label),
      });
      expect(button).toBeDisabled();
      expect(within(button).getByText('Sắp ra mắt')).toBeInTheDocument();
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('shows the name and the account', async () => {
    const user = userEvent.setup();
    renderShell();

    expect(screen.getByText('Bà Thử')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Đăng xuất' })).toHaveLength(
      1,
    );
    await user.click(screen.getByRole('button', { name: 'Mở menu' }));
    expect(
      within(screen.getByRole('dialog')).getByRole('button', {
        name: 'Đăng xuất',
      }),
    ).toBeInTheDocument();
  });

  it.each([{ isAdmin: false }, { isAdmin: true }])(
    'opens the drawer with the focus on the drawer, not on "Đăng xuất" ($isAdmin)',
    async ({ isAdmin }) => {
      const user = userEvent.setup();
      renderShell({ isAdmin });

      await user.click(screen.getByRole('button', { name: 'Mở menu' }));

      const drawer = screen.getByRole('dialog', { name: 'Menu điều hướng' });
      expect(drawer).toHaveFocus();
      await user.tab();
      expect(
        within(drawer).getByRole('link', { name: 'Trang chủ' }),
      ).toHaveFocus();
    },
  );

  it('shows the management page to the Admin', async () => {
    const user = userEvent.setup();
    renderShell({ isAdmin: true });

    const links = screen.getAllByRole('link', { name: 'Thành viên' });
    expect(links).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Mở menu' }));
    links.push(
      within(screen.getByRole('dialog')).getByRole('link', {
        name: 'Thành viên',
      }),
    );
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/admin');
    }
  });

  it('does not show the management page to a member', async () => {
    const user = userEvent.setup();
    renderShell();

    await user.click(screen.getByRole('button', { name: 'Mở menu' }));

    expect(document.body).not.toHaveTextContent('Thành viên');
  });

  it('opens the timeline from the sidebar and the tab bar, and from the drawer', async () => {
    const user = userEvent.setup();
    renderShell();

    const links = screen.getAllByRole('link', { name: 'Dòng thời gian' });
    expect(links).toHaveLength(2);
    await user.click(screen.getByRole('button', { name: 'Mở menu' }));
    links.push(
      within(screen.getByRole('dialog')).getByRole('link', {
        name: 'Dòng thời gian',
      }),
    );
    for (const link of links) {
      expect(link).toHaveAttribute('href', '/timeline');
    }
    expect(
      screen.queryByRole('button', { name: /Dòng thời gian/ }),
    ).not.toBeInTheDocument();
  });

  it.each([
    { isAdmin: false, last: 'Ảnh của tôi' },
    { isAdmin: true, last: 'Thành viên' },
  ])('has four tabs around "+", the last being $last', ({ isAdmin, last }) => {
    renderShell({ isAdmin });

    const tabs = within(
      screen.getByRole('navigation', { name: 'Thanh điều hướng' }),
    )
      .getAllByRole('listitem')
      .map((tab) =>
        within(tab).getByRole(
          /Album/.test(tab.textContent) ? 'button' : 'link',
        ),
      );

    expect(tabs).toHaveLength(5);
    for (const [index, name] of [
      'Trang chủ',
      /Album/,
      'Đăng bài mới',
      'Dòng thời gian',
      last,
    ].entries()) {
      expect(tabs[index]).toHaveAccessibleName(
        typeof name === 'string' ? name : expect.stringMatching(name),
      );
    }
  });

  it('gives the Admin "Ảnh của tôi" in the drawer', async () => {
    const user = userEvent.setup();
    renderShell({ isAdmin: true });

    await user.click(screen.getByRole('button', { name: 'Mở menu' }));

    expect(
      within(screen.getByRole('dialog')).getByRole('link', {
        name: 'Ảnh của tôi',
      }),
    ).toHaveAttribute('href', '/my-photos');
  });

  it('offers the home, photo and timeline pages without adding unfinished features', () => {
    const { container } = renderShell();

    const enabledButtons = screen
      .getAllByRole('button')
      .filter((button) => button.hasAttribute('disabled') === false);
    expect(enabledButtons).toEqual([
      screen.getByRole('button', { name: 'Đăng xuất' }),
      screen.getByRole('button', { name: 'Mở menu' }),
    ]);
    const destinations = screen
      .getAllByRole('link')
      .map((link) => link.getAttribute('href'));
    expect(new Set(destinations)).toEqual(
      new Set(['/', '/my-photos', '/timeline']),
    );
    for (const link of screen.getAllByRole('link', { name: 'Ảnh của tôi' })) {
      expect(link).toHaveAttribute('href', '/my-photos');
    }
    expect(
      container.querySelector('input, textarea, select, form, img'),
    ).toBeNull();
    expect(container).not.toHaveTextContent(
      /tìm|thông báo|tải ảnh|thêm ảnh|đăng(?! xuất)|mời|dung lượng|đã lưu|thùng rác|cài đặt/i,
    );
  });
});

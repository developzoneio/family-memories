import { act, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { FakeApi, fakePost, MEMBER } from '@/test/fake-api';
import { renderApp } from '@/test/render-app';

const LIST = 'GET /api/posts';

function manyPosts(count: number) {
  return Array.from({ length: count }, (_, index) =>
    fakePost({
      id: `post-${index + 1}`,
      author: `Người Thử ${index + 1}`,
      createdAt: new Date(Date.now() - index * 60_000).toISOString(),
    }),
  );
}

describe('one post', () => {
  it('shows the post at its own address', async () => {
    const api = new FakeApi();
    api.session = MEMBER;
    api.posts = [fakePost({ id: 'trip', caption: 'Chuyến đi biển' })];
    renderApp('/posts/trip', api);

    const post = await screen.findByRole('article', {
      name: 'Bài đăng của Cô Thử',
    });
    expect(within(post).getByText('Chuyến đi biển')).toBeInTheDocument();
    expect(api.countOf('GET /api/posts/trip')).toBe(1);
    expect(api.countOf(LIST)).toBe(0);
  });

  it('says that a post is gone, and leads home', async () => {
    const api = new FakeApi();
    api.session = MEMBER;
    renderApp('/posts/gone', api);

    expect(
      await screen.findByText('Bài đăng này không còn nữa.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Về Trang chủ' })).toHaveAttribute(
      'href',
      '/',
    );
    expect(screen.queryByRole('article')).not.toBeInTheDocument();
  });

  it('explains an error, and loads again with "Thử lại"', async () => {
    const api = new FakeApi();
    api.session = MEMBER;
    api.posts = [fakePost({ id: 'trip' })];
    api.fail('GET /api/posts/trip', 503);
    const { user } = renderApp('/posts/trip', api);

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Chưa tải được bài đăng.',
    );
    api.repair();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('article')).toBeInTheDocument();
  });

  it('keeps the loaded posts when going back to Home, and starts again from the menu', async () => {
    const api = new FakeApi();
    api.session = MEMBER;
    api.posts = manyPosts(12);
    const { user, router } = renderApp('/', api);

    await screen.findByRole('article', { name: 'Bài đăng của Người Thử 10' });
    await user.click(screen.getByRole('button', { name: 'Xem thêm bài đăng' }));
    const last = await screen.findByRole('article', {
      name: 'Bài đăng của Người Thử 12',
    });
    await user.click(within(last).getByRole('link'));
    expect(
      await screen.findByRole('heading', { level: 1, name: 'Bài đăng' }),
    ).toBeInTheDocument();
    expect(window.location.pathname).toBe('/posts/post-12');

    const listed = api.countOf(LIST);
    await act(() => router.navigate(-1));
    expect(
      await screen.findByRole('article', { name: 'Bài đăng của Người Thử 12' }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(12);
    expect(api.countOf(LIST)).toBe(listed);

    // From the menu, Home starts again with the newest posts
    await act(() => router.navigate('/posts/post-12'));
    await screen.findByRole('heading', { level: 1, name: 'Bài đăng' });
    const home = screen
      .getAllByRole('link', { name: 'Trang chủ' })
      .find((link) => link.closest('nav') !== null);
    await user.click(home!);
    await screen.findByRole('article', { name: 'Bài đăng của Người Thử 10' });
    expect(screen.getAllByRole('article')).toHaveLength(10);
    expect(api.countOf(LIST)).toBe(listed + 1);
  });
});

import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiStatus } from './ApiStatus';

const AVAILABLE = 'Máy chủ đang hoạt động bình thường.';
const UNAVAILABLE = 'Chưa kết nối được máy chủ. Vui lòng thử lại sau.';
const BODY_MARKER = 'body-marker-that-must-not-be-displayed';

const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('ApiStatus', () => {
  it('says that the server is being checked while the request is pending', () => {
    fetchMock.mockReturnValue(new Promise(() => {}));

    render(<ApiStatus />);

    expect(screen.getByRole('status')).toHaveTextContent(
      'Đang kiểm tra kết nối máy chủ…',
    );
  });

  it('shows the available message when the API is ready', async () => {
    fetchMock.mockResolvedValue(new Response(BODY_MARKER, { status: 200 }));

    const { container } = render(<ApiStatus />);

    expect(await screen.findByText(AVAILABLE)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(BODY_MARKER);
  });

  it.each([500, 502, 503])(
    'shows a safe message when the API answers %i',
    async (status) => {
      fetchMock.mockResolvedValue(new Response(BODY_MARKER, { status }));

      const { container } = render(<ApiStatus />);

      expect(await screen.findByText(UNAVAILABLE)).toBeInTheDocument();
      expect(container).not.toHaveTextContent(BODY_MARKER);
    },
  );

  it('shows a safe message when the network fails', async () => {
    fetchMock.mockRejectedValue(new TypeError(BODY_MARKER));

    const { container } = render(<ApiStatus />);

    expect(await screen.findByText(UNAVAILABLE)).toBeInTheDocument();
    expect(container).not.toHaveTextContent(BODY_MARKER);
  });

  it('sends one read-only request to the readiness endpoint', async () => {
    fetchMock.mockResolvedValue(new Response(null, { status: 200 }));

    render(<ApiStatus />);
    await screen.findByText(AVAILABLE);

    expect(fetchMock).toHaveBeenCalledOnce();
    const [path, init] = fetchMock.mock.calls[0] ?? [];
    expect(path).toBe('/api/health/ready');
    expect(init?.method).toBe('GET');
  });
});

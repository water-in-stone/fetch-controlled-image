/** @jest-environment jsdom */
import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { FetchControlledImage } from '../index';

// Mock URL.createObjectURL and URL.revokeObjectURL
const mockCreateObjectURL = jest.fn();
const mockRevokeObjectURL = jest.fn();
global.URL.createObjectURL = mockCreateObjectURL;
global.URL.revokeObjectURL = mockRevokeObjectURL;

// Mock fetch
const mockFetch = jest.fn();
global.fetch = mockFetch as any;

// Helper to create a mock image blob
const createImageBlob = () => {
  return new Blob(['fake-image-data'], { type: 'image/png' });
};

// Helper to create a mock response
const createMockResponse = (blob: Blob, ok = true, status = 200) => {
  return {
    ok,
    status,
    blob: async () => blob,
  } as Response;
};

beforeEach(() => {
  mockCreateObjectURL.mockReset();
  mockRevokeObjectURL.mockReset();
  mockFetch.mockReset();
  mockCreateObjectURL.mockReturnValue('blob:mock-url');
});

describe('FetchControlledImage', () => {
  it('should render fallback when src is empty', () => {
    render(<FetchControlledImage src="" fallback="fallback.png" />);
    const img = screen.getByRole('img');
    expect(img.getAttribute('src')).toBe('fallback.png');
  });

  it('should load image successfully', async () => {
    const imageBlob = createImageBlob();
    mockFetch.mockResolvedValue(createMockResponse(imageBlob));
    mockCreateObjectURL.mockReturnValue('blob:valid-url');

    render(<FetchControlledImage src="http://example.com/valid.png" fallback="fallback.png" />);
    const img = screen.getByRole('img');

    // Initially fallback
    expect(img.getAttribute('src')).toBe('fallback.png');

    // Wait for blob url
    await waitFor(() => {
      expect(img.getAttribute('src')).toBe('blob:valid-url');
    });

    expect(mockFetch).toHaveBeenCalledWith(
      'http://example.com/valid.png',
      expect.objectContaining({
        credentials: 'omit',
      })
    );
  });

  it('should cleanup object URL on unmount', async () => {
    const imageBlob = createImageBlob();
    mockFetch.mockResolvedValue(createMockResponse(imageBlob));
    mockCreateObjectURL.mockReturnValue('blob:to-revoke');

    const { unmount } = render(<FetchControlledImage src="http://example.com/valid.png" fallback="fallback.png" />);

    await waitFor(() => {
      expect(screen.getByRole('img').getAttribute('src')).toBe('blob:to-revoke');
    });

    unmount();
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:to-revoke');
  });

  it('should fallback to src on fetch error (non-ok response)', async () => {
    const imageBlob = createImageBlob();
    mockFetch.mockResolvedValue(createMockResponse(imageBlob, false, 500));

    render(<FetchControlledImage src="http://example.com/error.png" fallback="fallback.png" />);

    await waitFor(() => {
      // Logic: fetch fails (response.ok = false) -> tryFallback -> sets 'displaySrc' to 'src'
      expect(screen.getByRole('img').getAttribute('src')).toBe('http://example.com/error.png');
    });
  });

  it('should fallback to src on network error', async () => {
    mockFetch.mockRejectedValue(new TypeError('Failed to fetch'));

    render(<FetchControlledImage src="http://example.com/network-error.png" fallback="fallback.png" />);

    await waitFor(() => {
      expect(screen.getByRole('img').getAttribute('src')).toBe('http://example.com/network-error.png');
    });
  });

  it('should reset to fallback immediately when switching src (race condition test)', async () => {
    // 1. Start with a loaded image
    const imageBlob1 = createImageBlob();
    mockFetch.mockResolvedValue(createMockResponse(imageBlob1));
    mockCreateObjectURL.mockReturnValue('blob:first-url');

    const { rerender } = render(<FetchControlledImage src="http://example.com/valid.png" fallback="fallback.png" />);

    await waitFor(() => {
      expect(screen.getByRole('img').getAttribute('src')).toBe('blob:first-url');
    });

    // 2. Switch to slow image (simulate slow loading)
    const imageBlob2 = createImageBlob();
    mockFetch.mockImplementation(
      () =>
        new Promise((resolve) => {
          setTimeout(() => resolve(createMockResponse(imageBlob2)), 100);
        })
    );
    mockCreateObjectURL.mockReturnValue('blob:second-url');

    rerender(<FetchControlledImage src="http://example.com/slow.png" fallback="fallback.png" />);

    // 3. IMPORTANT: Should immediately show fallback, NOT the old blob (which is revoked)
    // This is the key test for the race condition fix
    expect(screen.getByRole('img').getAttribute('src')).toBe('fallback.png');

    // 4. Eventually shows new image
    await waitFor(
      () => {
        expect(screen.getByRole('img').getAttribute('src')).toBe('blob:second-url');
      },
      { timeout: 200 }
    );

    // 5. Verify old blob was revoked
    expect(mockRevokeObjectURL).toHaveBeenCalledWith('blob:first-url');
  });

  it('should abort fetch when component unmounts', async () => {
    let abortSignal: AbortSignal | undefined;
    mockFetch.mockImplementation((url, options) => {
      abortSignal = options?.signal;
      return new Promise(() => {
        // Never resolve - simulating slow request
      });
    });

    const { unmount } = render(<FetchControlledImage src="http://example.com/slow.png" fallback="fallback.png" />);

    // Wait a bit for fetch to be called
    await new Promise((resolve) => setTimeout(resolve, 10));

    expect(mockFetch).toHaveBeenCalled();
    expect(abortSignal).toBeDefined();
    expect(abortSignal?.aborted).toBe(false);

    unmount();

    // After unmount, the signal should be aborted
    expect(abortSignal?.aborted).toBe(true);
  });

  it('should abort previous fetch when src changes', async () => {
    let firstAbortSignal: AbortSignal | undefined;
    let secondAbortSignal: AbortSignal | undefined;

    // First request
    mockFetch.mockImplementationOnce((url, options) => {
      firstAbortSignal = options?.signal;
      return new Promise(() => {
        // Never resolve
      });
    });

    const { rerender } = render(<FetchControlledImage src="http://example.com/first.png" fallback="fallback.png" />);

    await new Promise((resolve) => setTimeout(resolve, 10));
    expect(firstAbortSignal).toBeDefined();
    expect(firstAbortSignal?.aborted).toBe(false);

    // Second request
    mockFetch.mockImplementationOnce((url, options) => {
      secondAbortSignal = options?.signal;
      return new Promise(() => {
        // Never resolve
      });
    });

    rerender(<FetchControlledImage src="http://example.com/second.png" fallback="fallback.png" />);

    await new Promise((resolve) => setTimeout(resolve, 10));

    // First signal should be aborted
    expect(firstAbortSignal?.aborted).toBe(true);
    // Second signal should still be active
    expect(secondAbortSignal?.aborted).toBe(false);
  });
});

import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  createServerClient: vi.fn(),
}))

vi.mock('@supabase/ssr', () => ({
  createServerClient: mocks.createServerClient,
}))

vi.mock('next/server', () => ({
  NextResponse: {
    next: vi.fn((init?: unknown) => ({ kind: 'next', init })),
    redirect: vi.fn((url: URL) => ({ kind: 'redirect', url: url.toString() })),
  },
}))

import { proxy } from './proxy'

function makeRequest(pathname: string) {
  return {
    cookies: {
      getAll: vi.fn(() => []),
      set: vi.fn(),
    },
    nextUrl: {
      pathname,
      clone: () => new URL(`http://localhost${pathname}`),
    },
  }
}

describe('proxy', () => {
  beforeEach(() => {
    mocks.getUser.mockReset()
    mocks.createServerClient.mockReset()
    mocks.createServerClient.mockReturnValue({
      auth: { getUser: mocks.getUser },
    })
  })

  it.each(['/orders', '/stock', '/reports'])(
    'redirects an unauthenticated request from %s to /login',
    async (pathname) => {
      mocks.getUser.mockResolvedValue({ data: { user: null } })

      const response = await proxy(makeRequest(pathname) as never)

      expect(response).toEqual({
        kind: 'redirect',
        url: 'http://localhost/login',
      })
    },
  )

  it('does not redirect unauthenticated visitors when they are already on /login', async () => {
    mocks.getUser.mockResolvedValue({ data: { user: null } })

    const response = await proxy(makeRequest('/login') as never)

    expect(response).toMatchObject({ kind: 'next' })
  })
})

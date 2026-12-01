import { redirect } from 'next/navigation'

/** Redirect back to a page with a message shown by <Flash />. */
export function go(path: string, kind: 'error' | 'ok', message: string): never {
  redirect(`${path}?${kind}=${encodeURIComponent(message)}`)
}

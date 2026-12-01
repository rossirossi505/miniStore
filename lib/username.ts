// Staff sign in with a username. Supabase Auth wants an email, so we map one to the other.
export function usernameToEmail(username: string): string {
  const domain = process.env.NEXT_PUBLIC_LOGIN_DOMAIN ?? 'mini-ops.local'
  return `${username.trim().toLowerCase()}@${domain}`
}

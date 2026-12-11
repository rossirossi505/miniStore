import { Flash } from '@/components/flash'
import { login } from './actions'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams
  return (
    <div className="login card">
      <h1>Mini Ops</h1>
      <Flash error={error} />
      <form action={login}>
        <label>Username<input name="username" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button type="submit">Sign in</button>
        
      </form>
      <p>vesron: 1.1.5 error </p>
    </div>
  )
}

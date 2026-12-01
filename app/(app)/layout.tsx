import Link from 'next/link'
import { getProfile } from '@/lib/auth'
import { logout } from '@/app/login/actions'
import { createClient } from '@/lib/supabase/server'

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const profile = await getProfile()
  //  console.log(profile)
   const supabase = await createClient()
   const { data: { user }, error } =
   await supabase.auth.getUser()
 
//  console.log('Authenticated user:', user)
//  console.log('Auth error:', error)
  if (!profile) {
    return (
      <main>
        <h1>No active profile</h1>
        <p className="muted">You are signed in, but this account has no active profile. Ask an admin to set one up.</p>
        <form action={logout}><button className="secondary">Sign out</button></form>
      </main>
    )
  }

  return (
    <>
      <header>
        <strong>Mini Ops</strong>
        <nav>
          <Link href="/stock">Stock</Link>
          <Link href="/orders">Orders</Link>
          <Link href="/reports">Reports</Link>
        </nav>
        <form action={logout}>
          <span className="muted">{profile.full_name} <span className="badge">{profile.role}</span></span>
          <button className="secondary">Sign out</button>
        </form>
      </header>
      <main>{children}</main>
    </>
  )
}

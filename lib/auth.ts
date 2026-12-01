import { cache } from 'react'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import type { Profile } from '@/lib/types'

/** The signed-in user's active profile, or null. Cached per request. */

export const getProfile = cache(async (): Promise<Profile | null> => {
  const supabase = await createClient()

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser()

  // console.log('USER:', user?.id)
  // console.log('AUTH ERROR:', authError)

  if (!user) return null

  const { data, error } = await supabase
    .from('profiles')
    .select('id, username, full_name, role, active')
    .eq('id', user.id)
    .maybeSingle()

  console.log('PROFILE DATA:', data)
  console.log('PROFILE ERROR:', error)

  if (error) {
    console.error('Profile query failed:', error.message)
    return null
  }

  if (!data) {
    console.log('No profile found for:', user.id)
    return null
  }

  console.log('PROFILE ACTIVE:', data.active)

  return data.active ? (data as Profile) : null
})


export async function requireProfile(): Promise<Profile> {
  const profile = await getProfile()
  if (!profile) redirect('/login')
  return profile
}

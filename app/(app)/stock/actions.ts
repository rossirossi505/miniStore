'use server'

import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { go } from '@/lib/flash'
import { firstError, unitSchema } from '@/lib/validation'

export async function createUnit(formData: FormData) {
  const parsed = unitSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) go('/stock', 'error', firstError(parsed.error))
  const d = parsed.data

  const supabase = await createClient()
  // create_unit() writes the unit, its (admin-only) cost and the audit event in one transaction.
  const { error } = await supabase.rpc('create_unit', {
    p_title: d.title,
    p_description: d.description || null,
    p_category: d.category || null,
    p_location: d.location || null,
    p_price_pence: d.price,
    p_cost_pence: d.cost,
    p_supplier: d.supplier || null,
  })
  if (error) go('/stock', 'error', error.message)

  revalidatePath('/stock')
  go('/stock', 'ok', 'Unit added')
}

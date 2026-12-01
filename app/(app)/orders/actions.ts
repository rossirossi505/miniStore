'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import { go } from '@/lib/flash'
import { firstError, orderSchema, paymentSchema, uuid } from '@/lib/validation'

function id(formData: FormData, key: string): string {
  const parsed = uuid.safeParse(formData.get(key))
  if (!parsed.success) go('/orders', 'error', 'Invalid request')
  return parsed.data
}

// Every state change calls a database function, which enforces the business rules.
async function call(orderId: string, fn: string, args: Record<string, unknown>, okMessage: string): Promise<never> {
  const supabase = await createClient()
  const { error } = await supabase.rpc(fn, args)
  revalidatePath('/orders')
  revalidatePath(`/orders/${orderId}`)
  revalidatePath('/stock')
  if (error) go(`/orders/${orderId}`, 'error', error.message)
  return go(`/orders/${orderId}`, 'ok', okMessage)
}

export async function createOrder(formData: FormData) {
  const parsed = orderSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) go('/orders', 'error', firstError(parsed.error))
  const d = parsed.data

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) go('/login', 'error', 'Please sign in')

  const { data, error } = await supabase
    .from('orders')
    .insert({
      customer_name: d.customer_name,
      customer_phone: d.customer_phone || null,
      customer_email: d.customer_email || null,
      delivery_address: d.delivery_address || null,
      created_by: user.id,
    })
    .select('id')
    .single()
  if (error) go('/orders', 'error', error.message)

  revalidatePath('/orders')
  redirect(`/orders/${data.id}`)
}

export async function addUnit(formData: FormData) {
  const orderId = id(formData, 'orderId')
  const unitId = id(formData, 'unitId')
  return call(orderId, 'add_unit_to_order', { p_order_id: orderId, p_unit_id: unitId }, 'Unit added')
}

export async function removeLine(formData: FormData) {
  const orderId = id(formData, 'orderId')
  return call(orderId, 'remove_unit_from_order', { p_line_id: id(formData, 'lineId') }, 'Unit removed')
}

export async function commitOrder(formData: FormData) {
  const orderId = id(formData, 'orderId')
  return call(orderId, 'commit_order', { p_order_id: orderId }, 'Order committed')
}

export async function markDelivered(formData: FormData) {
  const orderId = id(formData, 'orderId')
  return call(orderId, 'mark_delivered', { p_order_id: orderId }, 'Marked as delivered')
}

export async function cancelOrder(formData: FormData) {
  const orderId = id(formData, 'orderId')
  return call(orderId, 'cancel_order', { p_order_id: orderId }, 'Order cancelled')
}

export async function addPayment(formData: FormData) {
  const parsed = paymentSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success) go('/orders', 'error', firstError(parsed.error))
  const d = parsed.data

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) go('/login', 'error', 'Please sign in')

  // Append-only ledger: RLS only lets this insert against committed or delivered orders.
  const { error } = await supabase.from('payments').insert({
    order_id: d.orderId,
    method: d.method,
    amount_pence: d.amount,
    reference: d.reference || null,
    created_by: user.id,
  })
  revalidatePath(`/orders/${d.orderId}`)
  if (error) go(`/orders/${d.orderId}`, 'error', error.message)
  go(`/orders/${d.orderId}`, 'ok', 'Payment recorded')
}

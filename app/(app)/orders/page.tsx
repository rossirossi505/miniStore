import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { formatPence } from '@/lib/money'
import { Flash } from '@/components/flash'
import { createOrder } from './actions'

type Order = { id: string; order_number: number; status: string; customer_name: string; created_at: string }
type Totals = { order_id: string; total_pence: number; paid_pence: number }

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; ok?: string }>
}) {
  const sp = await searchParams
  const supabase = await createClient()

  const { data } = await supabase
    .from('orders')
    .select('id, order_number, status, customer_name, created_at')
    .order('order_number', { ascending: false })
    .limit(100)
  const orders = (data ?? []) as Order[]

  const { data: t } = orders.length
    ? await supabase.from('order_totals').select('order_id, total_pence, paid_pence').in('order_id', orders.map((o) => o.id))
    : { data: [] }
  const totals = new Map(((t ?? []) as Totals[]).map((x) => [x.order_id, x]))

  return (
    <>
      <h1>Orders</h1>
      <Flash error={sp.error} ok={sp.ok} />

      <table>
        <thead>
          <tr><th>#</th><th>Customer</th><th>Status</th><th className="num">Total</th><th className="num">Paid</th><th></th></tr>
        </thead>
        <tbody>
          {orders.map((o) => {
            const x = totals.get(o.id)
            return (
              <tr key={o.id}>
                <td>{o.order_number}</td>
                <td>{o.customer_name}</td>
                <td><span className="badge">{o.status}</span></td>
                <td className="num">{formatPence(x?.total_pence ?? 0)}</td>
                <td className="num">{formatPence(x?.paid_pence ?? 0)}</td>
                <td><Link href={`/orders/${o.id}`}>Open</Link></td>
              </tr>
            )
          })}
          {orders.length === 0 && <tr><td colSpan={6} className="muted">No orders yet.</td></tr>}
        </tbody>
      </table>

      <h2>New order</h2>
      <form action={createOrder} className="card grid">
        <label>Customer name<input name="customer_name" required /></label>
        <label>Phone<input name="customer_phone" /></label>
        <label>Email<input name="customer_email" type="email" /></label>
        <label>Delivery address<input name="delivery_address" /></label>
        <button type="submit">Create draft order</button>
      </form>
    </>
  )
}

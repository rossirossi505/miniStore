import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { getProfile } from '@/lib/auth'
import { formatPence } from '@/lib/money'
import { Flash } from '@/components/flash'
import { addPayment, addUnit, cancelOrder, commitOrder, markDelivered, removeLine } from '../actions'

type Line = { id: string; price_pence: number; units: { sku: string; title: string } | null }
type Payment = { id: string; method: string; amount_pence: number; reference: string | null; created_at: string }
type Available = { id: string; sku: string; title: string; price_pence: number }

export default async function OrderPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string; ok?: string }>
}) {
  const { id } = await params
  const sp = await searchParams
  const profile = await getProfile()
  const supabase = await createClient()

  const { data: order } = await supabase
    .from('orders')
    .select('id, order_number, status, customer_name, customer_phone, customer_email, delivery_address')
    .eq('id', id)
    .maybeSingle()
  if (!order) notFound()

  const [{ data: lines }, { data: payments }, { data: totals }, { data: available }] = await Promise.all([
    supabase.from('order_lines').select('id, price_pence, units(sku, title)').eq('order_id', id).is('released_at', null),
    supabase.from('payments').select('id, method, amount_pence, reference, created_at').eq('order_id', id).order('created_at'),
    supabase.from('order_totals').select('total_pence, paid_pence').eq('order_id', id).maybeSingle(),
    order.status === 'draft'
      ? supabase.from('units').select('id, sku, title, price_pence').eq('status', 'in_stock').order('title').limit(200)
      : Promise.resolve({ data: [] as Available[] }),
  ])

  const orderLines = (lines ?? []) as unknown as Line[]
  const orderPayments = (payments ?? []) as Payment[]
  const total = totals?.total_pence ?? 0
  const paid = totals?.paid_pence ?? 0
  const canPay = order.status === 'committed' || order.status === 'delivered'
  const canCancel = order.status === 'draft' || (order.status === 'committed' && profile?.role === 'admin')

  return (
    <>
      <p><Link href="/orders">← Orders</Link></p>
      <h1>Order #{order.order_number} <span className="badge">{order.status}</span></h1>
      <Flash error={sp.error} ok={sp.ok} />

      <div className="card">
        <strong>{order.customer_name}</strong>
        <div className="muted">{[order.customer_phone, order.customer_email, order.delivery_address].filter(Boolean).join(' · ')}</div>
      </div>

      <h2>Items</h2>
      <table>
        <thead><tr><th>SKU</th><th>Title</th><th className="num">Price</th><th></th></tr></thead>
        <tbody>
          {orderLines.map((l) => (
            <tr key={l.id}>
              <td>{l.units?.sku}</td><td>{l.units?.title}</td>
              <td className="num">{formatPence(l.price_pence)}</td>
              <td>
                {order.status === 'draft' && (
                  <form action={removeLine}>
                    <input type="hidden" name="orderId" value={order.id} />
                    <input type="hidden" name="lineId" value={l.id} />
                    <button className="secondary">Remove</button>
                  </form>
                )}
              </td>
            </tr>
          ))}
          {orderLines.length === 0 && <tr><td colSpan={4} className="muted">No items yet.</td></tr>}
        </tbody>
      </table>

      {order.status === 'draft' && (
        <form action={addUnit} className="row" style={{ marginTop: 12 }}>
          <input type="hidden" name="orderId" value={order.id} />
          <label>Add a unit
            <select name="unitId" required>
              {(available ?? []).map((u) => (
                <option key={u.id} value={u.id}>{u.sku} · {u.title} · {formatPence(u.price_pence)}</option>
              ))}
            </select>
          </label>
          <button type="submit">Add</button>
        </form>
      )}

      <p style={{ marginTop: 16 }}>
        <strong>Total {formatPence(total)}</strong> · Paid {formatPence(paid)} · Balance {formatPence(total - paid)}
      </p>

      <div className="row">
        {order.status === 'draft' && (
          <form action={commitOrder}><input type="hidden" name="orderId" value={order.id} /><button>Commit order</button></form>
        )}
        {order.status === 'committed' && (
          <form action={markDelivered}><input type="hidden" name="orderId" value={order.id} /><button>Mark delivered</button></form>
        )}
        {canCancel && (
          <form action={cancelOrder}><input type="hidden" name="orderId" value={order.id} /><button className="danger">Cancel order</button></form>
        )}
      </div>

      <h2>Payments</h2>
      <table>
        <thead><tr><th>When</th><th>Method</th><th>Reference</th><th className="num">Amount</th></tr></thead>
        <tbody>
          {orderPayments.map((p) => (
            <tr key={p.id}>
              <td>{new Date(p.created_at).toLocaleString('en-GB')}</td><td>{p.method.replace('_', ' ')}</td>
              <td>{p.reference}</td><td className="num">{formatPence(p.amount_pence)}</td>
            </tr>
          ))}
          {orderPayments.length === 0 && <tr><td colSpan={4} className="muted">No payments.</td></tr>}
        </tbody>
      </table>

      {canPay && (
        <form action={addPayment} className="card grid" style={{ marginTop: 12 }}>
          <input type="hidden" name="orderId" value={order.id} />
          <label>Method
            <select name="method">
              <option value="card">Card</option><option value="cash">Cash</option>
              <option value="bank_transfer">Bank transfer</option><option value="finance">Finance</option>
            </select>
          </label>
          <label>Amount (£, negative = refund)<input name="amount" inputMode="decimal" required /></label>
          <label>Reference<input name="reference" /></label>
          <button type="submit">Record payment</button>
        </form>
      )}
    </>
  )
}

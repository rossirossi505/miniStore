import { createClient } from '@/lib/supabase/server'
import { getProfile } from '@/lib/auth'
import { formatPence } from '@/lib/money'

type Margin = { unit_id: string; sku: string; title: string; sold_price_pence: number; cost_pence: number; margin_pence: number }

export default async function ReportsPage() {
  const profile = await getProfile()
  const supabase = await createClient()

  const { data: statuses } = await supabase.from('units').select('status')
  const counts: Record<string, number> = {}
  for (const u of (statuses ?? []) as { status: string }[]) counts[u.status] = (counts[u.status] ?? 0) + 1

  const isAdmin = profile?.role === 'admin'
  // Under RLS, staff get zero rows here: unit_costs is admin-only.
  const { data } = isAdmin
    ? await supabase.from('unit_margins').select('*').order('margin_pence', { ascending: false })
    : { data: [] }
  const rows = (data ?? []) as Margin[]
  const revenue = rows.reduce((s, r) => s + r.sold_price_pence, 0)
  const cost = rows.reduce((s, r) => s + r.cost_pence, 0)

  return (
    <>
      <h1>Reports</h1>

      <h2>Stock by status</h2>
      <div className="row">
        {['in_stock', 'reserved', 'sold', 'written_off'].map((s) => (
          <div className="card" key={s}><div className="muted">{s.replace('_', ' ')}</div><strong>{counts[s] ?? 0}</strong></div>
        ))}
      </div>

      <h2>Margin on sold units</h2>
      {!isAdmin ? (
        <p className="muted">Margin is visible to admins only.</p>
      ) : (
        <>
          <p>Revenue {formatPence(revenue)} · Cost {formatPence(cost)} · <strong>Margin {formatPence(revenue - cost)}</strong></p>
          <table>
            <thead><tr><th>SKU</th><th>Title</th><th className="num">Sold</th><th className="num">Cost</th><th className="num">Margin</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.unit_id}>
                  <td>{r.sku}</td><td>{r.title}</td>
                  <td className="num">{formatPence(r.sold_price_pence)}</td>
                  <td className="num">{formatPence(r.cost_pence)}</td>
                  <td className="num">{formatPence(r.margin_pence)}</td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={5} className="muted">No sold units yet. Commit an order to see margin.</td></tr>}
            </tbody>
          </table>
        </>
      )}
    </>
  )
}

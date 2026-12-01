import { createClient } from '@/lib/supabase/server'
import { getProfile } from '@/lib/auth'
import { formatPence } from '@/lib/money'
import { Flash } from '@/components/flash'
import { createUnit } from './actions'

const STATUSES = ['in_stock', 'reserved', 'sold', 'written_off'] as const

type Row = {
  id: string
  sku: string
  title: string
  category: string | null
  location: string | null
  price_pence: number
  status: string
  unit_costs: { cost_pence: number; supplier: string | null } | null
}

export default async function StockPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; status?: string; error?: string; ok?: string }>
}) {
  const sp = await searchParams
  const profile = await getProfile()
  const isAdmin = profile?.role === 'admin'
  const supabase = await createClient()

  let query = supabase
    .from('units')
    .select('id, sku, title, category, location, price_pence, status, unit_costs(cost_pence, supplier)')
    .order('created_at', { ascending: false })
    .limit(200)
  
  
  if (sp.status && (STATUSES as readonly string[]).includes(sp.status)) query = query.eq('status', sp.status)
  const q = (sp.q ?? '').replace(/[,()%*\\]/g, ' ').trim()
  if (q) query = query.or(`title.ilike.%${q}%,sku.ilike.%${q}%`)

  const { data, error } = await query
  const units = (data ?? []) as unknown as Row[]

  return (
    <>
      <h1>Stock</h1>
      <Flash error={sp.error ?? error?.message} ok={sp.ok} />

      <form className="row" method="get" style={{ marginBottom: 16 }}>
        <label>Search<input name="q" defaultValue={sp.q ?? ''} placeholder="Title or SKU" /></label>
        <label>Status
          <select name="status" defaultValue={sp.status ?? ''}>
            <option value="">All</option>
            {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
          </select>
        </label>
        <button type="submit" className="secondary">Filter</button>
      </form>

      <table>
        <thead>
          <tr>
            <th>SKU</th><th>Title</th><th>Category</th><th>Location</th><th>Status</th>
            <th className="num">Price</th>{isAdmin && <th className="num">Cost</th>}
          </tr>
        </thead>
        <tbody>
          {units.map((u) => (
            <tr key={u.id}>
              <td>{u.sku}</td><td>{u.title}</td><td>{u.category}</td><td>{u.location}</td>
              <td><span className="badge">{u.status.replace('_', ' ')}</span></td>
              <td className="num">{formatPence(u.price_pence)}</td>
              {isAdmin && <td className="num">{u.unit_costs ? formatPence(u.unit_costs.cost_pence) : '–'}</td>}
            </tr>
          ))}
          {units.length === 0 && <tr><td colSpan={7} className="muted">No units found.</td></tr>}
        </tbody>
      </table>

      <h2>Add a unit</h2>
      <form action={createUnit} className="card grid">
        <label>Title<input name="title" required /></label>
        <label>Category<input name="category" /></label>
        <label>Location<input name="location" placeholder="e.g. Stockport" /></label>
        <label>Price (£)<input name="price" inputMode="decimal" placeholder="249.99" required /></label>
        <label>Cost (£)<input name="cost" inputMode="decimal" placeholder="110.00" required /></label>
        <label>Supplier<input name="supplier" /></label>
        <label>Description<input name="description" /></label>
        <button type="submit">Add unit</button>
      </form>
    </>
  )
}

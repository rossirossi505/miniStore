// Creates demo users and sample stock. Uses the service-role key, so run it locally only:
//   npm run seed
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.SUPABASE_SERVICE_ROLE_KEY
const domain = process.env.NEXT_PUBLIC_LOGIN_DOMAIN ?? 'mini-ops.local'
const password = process.env.SEED_PASSWORD ?? 'MiniOps-demo-1'

if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local')
  process.exit(1)
}

const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })

async function ensureUser(username, fullName, role) {
  const email = `${username}@${domain}`
  let id
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) {
    const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 })
    if (listError) throw listError
    id = list.users.find((u) => u.email === email)?.id
    if (!id) throw error
  } else {
    id = data.user.id
  }
  const { error: profileError } = await admin
    .from('profiles')
    .upsert({ id, username, full_name: fullName, role, active: true })
  if (profileError) throw profileError
  return id
}

const adminId = await ensureUser('admin', 'Alex Admin', 'admin')
await ensureUser('sam', 'Sam Staff', 'staff')

const { count } = await admin.from('units').select('*', { count: 'exact', head: true })
if (count === 0) {
  // title, category, location, price (pence), cost (pence), supplier
  const items = [
    ['Oak 3-drawer chest', 'Bedroom', 'Stockport', 24900, 11000, 'Northern Timber Co'],
    ['Grey 3-seater fabric sofa (ex-display)', 'Living room', 'St Helens', 49900, 21000, 'Hartley Contracts'],
    ['Glass-top dining table, 6 seats', 'Dining', 'Warrington', 34900, 15500, 'Hartley Contracts'],
    ['Set of 4 velvet dining chairs', 'Dining', 'Warrington', 18900, 8000, 'Mill Lane Imports'],
    ['King-size bed frame, walnut', 'Bedroom', 'Stretford', 29900, 13000, 'Northern Timber Co'],
    ['Corner TV unit, white gloss', 'Living room', 'Stockport', 7900, 2900, 'Mill Lane Imports'],
    ['Leather recliner armchair', 'Living room', 'St Helens', 22900, 9800, 'Hartley Contracts'],
    ['Pine bookcase, 5 shelf', 'Storage', 'Stretford', 6900, 2400, 'Northern Timber Co'],
  ]
  for (const [title, category, location, price, cost, supplier] of items) {
    const { data: unit, error } = await admin
      .from('units')
      .insert({ title, category, location, price_pence: price, created_by: adminId })
      .select('id')
      .single()
    if (error) throw error
    const { error: costError } = await admin.from('unit_costs').insert({ unit_id: unit.id, cost_pence: cost, supplier })
    if (costError) throw costError
  }
  console.log(`Seeded ${items.length} units.`)
} else {
  console.log('Units already exist, skipping stock seed.')
}

console.log(`Users ready: admin / sam   password: ${password}`)

export type Role = 'staff' | 'admin'
export type UnitStatus = 'in_stock' | 'reserved' | 'sold' | 'written_off'
export type OrderStatus = 'draft' | 'committed' | 'delivered' | 'cancelled'

export interface Profile {
  id: string
  username: string
  full_name: string
  role: Role
  active: boolean
}

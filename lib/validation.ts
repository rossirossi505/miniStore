import { z } from 'zod'
import { parsePoundsToPence } from './money'

const money = (allowNegative = false) =>
  z.string().transform((v, ctx) => {
    const p = parsePoundsToPence(v)
    if (p === null || (!allowNegative && p < 0)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: 'enter an amount like 249.99' })
      return z.NEVER
    }
    return p
  })

const text = (max: number) => z.string().trim().max(max).optional()

export const unitSchema = z.object({
  title: z.string().trim().min(1, 'required').max(200),
  description: text(2000),
  category: text(60),
  location: text(60),
  price: money(),
  cost: money(),
  supplier: text(100),
})

export const orderSchema = z.object({
  customer_name: z.string().trim().min(1, 'required').max(120),
  customer_phone: text(40),
  customer_email: z.string().trim().email('not a valid email').optional().or(z.literal('')),
  delivery_address: text(300),
})

export const paymentSchema = z.object({
  orderId: z.string().uuid(),
  method: z.enum(['cash', 'card', 'bank_transfer', 'finance']),
  amount: money(true).refine((n) => n !== 0, 'amount cannot be zero'),
  reference: text(100),
})

export const uuid = z.string().uuid()

export function firstError(err: z.ZodError): string {
  const i = err.issues[0]
  return `${i.path.join('.') || 'input'}: ${i.message}`
}

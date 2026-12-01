import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = { title: 'Mini Ops', description: 'Unit-level stock and orders demo' }

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>{children}</body>
    </html>
  )
}

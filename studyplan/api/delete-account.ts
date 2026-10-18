import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'DELETE') return res.status(405).json({ error: 'Method not allowed.' })
  const origin = req.headers.origin
  const allowedOrigins = new Set((process.env.APP_ALLOWED_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean))
  if (origin && allowedOrigins.size && !allowedOrigins.has(origin)) return res.status(403).json({ error: 'Origin not allowed.' })
  const token = (req.headers.authorization || '').replace(/^Bearer\s+/i, '')
  if (!token) return res.status(401).json({ error: 'Sign in before deleting your account.' })
  const url = process.env.VITE_SUPABASE_URL
  const anon = process.env.VITE_SUPABASE_ANON_KEY
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !anon || !serviceRole) return res.status(503).json({ error: 'Secure account deletion is not configured. Ask the site administrator to set SUPABASE_SERVICE_ROLE_KEY on the server.' })
  const userClient = createClient(url, anon, { auth: { persistSession: false, autoRefreshToken: false }, global: { headers: { Authorization: `Bearer ${token}` } } })
  const { data: { user }, error } = await userClient.auth.getUser(token)
  if (error || !user) return res.status(401).json({ error: 'Your session expired. Sign in again.' })
  const admin = createClient(url, serviceRole, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id)
  if (deleteError) { console.error('Account deletion failed:', deleteError.message); return res.status(500).json({ error: 'The account could not be deleted. Please try again or contact support.' }) }
  return res.status(200).json({ success: true })
}

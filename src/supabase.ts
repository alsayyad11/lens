import { createClient } from '@supabase/supabase-js'
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
export const supabaseUrl = url
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const supabaseConfigured = Boolean(url && key)
export const sb = supabaseConfigured ? createClient(url!, key!, { auth: { persistSession: true, autoRefreshToken: true } }) : null

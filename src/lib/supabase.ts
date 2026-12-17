// Client Supabase configurabile da .env (VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY) oppure dalla UI.
// La configurazione inserita nella UI (localStorage) ha la precedenza su quella del .env.
import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const CFG_KEY = 'thebees:supabase'

export interface SbConfig {
  url: string
  anonKey: string
}

export function getStoredConfig(): SbConfig | null {
  try {
    const c = JSON.parse(localStorage.getItem(CFG_KEY) || 'null') as SbConfig | null
    return c?.url && c?.anonKey ? c : null
  } catch {
    return null
  }
}

export function getEnvConfig(): SbConfig | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
  return url && anonKey ? { url, anonKey } : null
}

export const getConfig = (): SbConfig | null => getStoredConfig() ?? getEnvConfig()

export function saveConfig(c: SbConfig | null) {
  if (c) localStorage.setItem(CFG_KEY, JSON.stringify({ url: c.url.trim(), anonKey: c.anonKey.trim() }))
  else localStorage.removeItem(CFG_KEY)
  client = null
}

let client: SupabaseClient | null = null
let clientKey = ''

export function getClient(): SupabaseClient | null {
  const cfg = getConfig()
  if (!cfg) return null
  const key = `${cfg.url}|${cfg.anonKey}`
  if (!client || key !== clientKey) {
    client = createClient(cfg.url, cfg.anonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    })
    clientKey = key
  }
  return client
}

import { exportAllData, importAllData } from '../hooks/useLocalStorage.js'

function apiHeaders(key) {
  return {
    'apikey': key,
    'Authorization': `Bearer ${key}`,
    'Content-Type': 'application/json',
    'Prefer': 'resolution=merge-duplicates,return=minimal'
  }
}

export async function pushToSupabase(url, key) {
  const data = exportAllData()
  const rows = Object.entries(data).map(([k, v]) => ({
    key: k,
    value: typeof v === 'string' ? v : JSON.stringify(v),
    updated_at: new Date().toISOString()
  }))

  const res = await fetch(`${url}/rest/v1/pentest_arsenal_sync`, {
    method: 'POST',
    headers: apiHeaders(key),
    body: JSON.stringify(rows)
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message || err.hint || `HTTP ${res.status}`)
  }

  return rows.length
}

export async function pullFromSupabase(url, key) {
  const res = await fetch(`${url}/rest/v1/pentest_arsenal_sync?select=key,value`, {
    headers: { 'apikey': key, 'Authorization': `Bearer ${key}` }
  })

  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.message || err.hint || `HTTP ${res.status}`)
  }

  const rows = await res.json()
  if (!rows.length) throw new Error('Nenhum dado encontrado no Supabase. Faça um Push primeiro.')

  const dump = {}
  for (const row of rows) {
    try { dump[row.key] = JSON.parse(row.value) } catch { dump[row.key] = row.value }
  }

  return importAllData(dump)
}

export const SETUP_SQL = `-- Execute no SQL Editor do seu projeto Supabase:

CREATE TABLE IF NOT EXISTS pentest_arsenal_sync (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE pentest_arsenal_sync ENABLE ROW LEVEL SECURITY;

-- Política permissiva (uso pessoal — apenas você acessa com sua anon key)
CREATE POLICY "allow_all" ON pentest_arsenal_sync
  FOR ALL USING (true) WITH CHECK (true);`

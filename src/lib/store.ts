// Tanpa .env aplikasi berjalan dalam mode demo (localStorage).
// Dengan .env, data dibaca dan ditulis ke Supabase.
import { createClient } from '@supabase/supabase-js'
import { seed } from './seed'
import type { AuditEntry, Order, Plan, State } from './types'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase = url && key ? createClient(url, key) : null

const KEY = 'agent-scheduler'
type Local = { state: State; audit: AuditEntry[] }
let memory: Local | null = null

function readLocal(): Local {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw)
  } catch { /* penyimpanan diblokir */ }
  return memory ?? { state: seed(), audit: [] }
}
function writeLocal(data: Local) {
  memory = data
  try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* abaikan */ }
}

function check<T>({ data, error }: { data: T; error: { message: string } | null }): T {
  if (error) throw new Error(error.message)
  return data
}

export async function load(): Promise<Local> {
  if (!supabase) return readLocal()
  const [settings, lines, material, orders, allocations, audit] = await Promise.all([
    supabase.from('settings').select('*').single().then(check),
    supabase.from('lines').select('*').order('id').then(check),
    supabase.from('material').select('*').single().then(check),
    supabase.from('orders').select('*').order('code').then(check),
    supabase.from('allocations').select('*').then(check),
    supabase.from('audit_log').select('*').order('at', { ascending: false }).limit(50).then(check),
  ])
  return {
    state: {
      version: settings!.version,
      planStart: settings!.plan_start,
      lines: lines!.map(l => ({ id: l.id, name: l.name, capacity: l.capacity, overtime: l.overtime, downDays: l.down_days })),
      material: {
        name: material!.name, stock: material!.stock, inboundQty: material!.inbound_qty,
        inboundDay: material!.inbound_day, expediteDay: material!.expedite_day,
      },
      orders: orders!.map(o => ({ code: o.code, customer: o.customer, qty: o.qty, dueDay: o.due_day, locked: o.locked })),
      allocations: allocations!.map(a => ({ orderCode: a.order_code, lineId: a.line_id, day: a.day, qty: a.qty, overtime: a.overtime })),
    },
    audit: audit as AuditEntry[],
  }
}

export async function approve(state: State, order: Order, plan: Plan, input: string, reasoning: string[]) {
  const result = `Opsi ${plan.id} dijalankan. ${plan.summary}.`
  if (supabase) {
    check(await supabase.rpc('approve_plan', {
      p_version: state.version, p_order: order, p_allocations: plan.allocations,
      p_expedite: plan.expedite, p_input: input, p_reasoning: reasoning, p_result: result,
    }))
    return
  }
  const data = readLocal()
  const m = data.state.material
  writeLocal({
    state: {
      ...data.state,
      version: data.state.version + 1,
      orders: [...data.state.orders, order],
      allocations: plan.allocations,
      material: plan.expedite ? { ...m, inboundDay: m.expediteDay } : m,
    },
    audit: [{
      id: crypto.randomUUID(), at: new Date().toISOString(), actor: 'Mode demo',
      action: 'Setujui rencana', input, reasoning, result,
    }, ...data.audit],
  })
}

export async function setDowntime(lineId: string, days: number) {
  if (supabase) {
    check(await supabase.rpc('report_downtime', { p_line: lineId, p_days: days }))
    return
  }
  const data = readLocal()
  data.state.lines = data.state.lines.map(l => (l.id === lineId ? { ...l, downDays: days } : l))
  data.state.version++
  data.audit.unshift({
    id: crypto.randomUUID(), at: new Date().toISOString(), actor: 'Mode demo',
    action: 'Status mesin', input: { lineId, days }, reasoning: [],
    result: days ? `${lineId} berhenti ${days} hari` : `${lineId} kembali normal`,
  })
  writeLocal(data)
}

export function resetDemo() {
  memory = null
  try { localStorage.removeItem(KEY) } catch { /* abaikan */ }
}

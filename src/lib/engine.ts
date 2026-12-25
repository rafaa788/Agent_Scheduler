// Mesin penjadwalan deterministik. Semua opsi wajib lolos validate()
// sebelum boleh disetujui ("kognisi boleh probabilistik, eksekusi harus terkendali").
import type { Allocation, Impact, Order, Plan, State } from './types'

export const HORIZON = 30
export const COST = { latePerUnitDay: 15_000, overtimePerUnit: 60_000, expedite: 7_500_000 }
const OVERTIME_FROM_DAY = 3 // jeda untuk pemeriksaan mesin sebelum tambah shift

/** Agen Pemahaman Pesanan (berbasis aturan, bisa diganti LLM). */
export function parseOrder(text: string) {
  const qty = text.match(/(\d[\d.]*)\s*(unit|pcs|buah)/i)
  const days = [...text.matchAll(/(\d+)\s*hari/gi)]
  const customer = text.match(/\b(PT|CV)\s+[A-Z][\w]*(\s+[A-Z][\w]*)*/)
  if (!qty || days.length === 0) return null
  const parsed = {
    qty: Number(qty[1].replace(/\./g, '')),
    // "dari 15 hari menjadi 7 hari" -> ambil angka terakhir
    days: Number(days[days.length - 1][1]),
    customer: customer?.[0] ?? 'Pelanggan baru',
    urgent: /mendesak|segera|urgent|dimajukan/i.test(text),
  }
  if (parsed.qty < 1 || parsed.qty > 100_000 || parsed.days < 1 || parsed.days > HORIZON) return null
  return parsed
}

const materialAvailable = (s: State, day: number, expedite: boolean) =>
  s.material.stock +
  (day >= (expedite ? s.material.expediteDay : s.material.inboundDay) ? s.material.inboundQty : 0)

/** Mengisi kapasitas kosong paling awal, dibatasi kapasitas lini dan material. */
function place(s: State, done: Allocation[], order: Order, expedite: boolean, overtime: boolean) {
  const out = [...done]
  let left = order.qty
  for (let day = 0; day < HORIZON && left > 0; day++) {
    for (const extra of overtime ? [false, true] : [false]) {
      if (extra && (day < OVERTIME_FROM_DAY || day >= order.dueDay)) continue
      for (const line of s.lines) {
        if (day < line.downDays) continue
        const used = out
          .filter(a => a.day === day && a.lineId === line.id && a.overtime === extra)
          .reduce((n, a) => n + a.qty, 0)
        // material harus cukup untuk hari ini DAN semua hari sesudahnya
        let spare = Infinity
        for (let d = day; d < HORIZON; d++) {
          const consumed = out.filter(a => a.day <= d).reduce((n, a) => n + a.qty, 0)
          spare = Math.min(spare, materialAvailable(s, d, expedite) - consumed)
        }
        const qty = Math.min(left, (extra ? line.overtime : line.capacity) - used, spare)
        if (qty > 0) {
          out.push({ orderCode: order.code, lineId: line.id, day, qty, overtime: extra })
          left -= qty
        }
      }
    }
  }
  return out
}

const byPriority = (a: Order, b: Order) => Number(b.locked) - Number(a.locked) || a.dueDay - b.dueDay

export function baseline(s: State): Allocation[] {
  return [...s.orders].sort(byPriority).reduce((acc, o) => place(s, acc, o, false, false), [] as Allocation[])
}

export function impacts(orders: Order[], allocations: Allocation[]): Impact[] {
  return orders.map(o => {
    const mine = allocations.filter(a => a.orderCode === o.code)
    const produced = mine.reduce((n, a) => n + a.qty, 0)
    const finishDay = produced < o.qty ? HORIZON : Math.max(...mine.map(a => a.day))
    // dueDay = jumlah hari yang tersedia, hari produksi dihitung mulai 0
    return { code: o.code, dueDay: o.dueDay, finishDay, lateDays: Math.max(0, finishDay - (o.dueDay - 1)) }
  })
}

export function validate(s: State, orders: Order[], allocations: Allocation[], expedite: boolean): string[] {
  const errors: string[] = []
  for (const line of s.lines)
    for (let day = 0; day < HORIZON; day++)
      for (const extra of [false, true]) {
        const used = allocations
          .filter(a => a.lineId === line.id && a.day === day && a.overtime === extra)
          .reduce((n, a) => n + a.qty, 0)
        const cap = day < line.downDays ? 0 : extra ? line.overtime : line.capacity
        if (used > cap) errors.push(`${line.name} melebihi kapasitas pada hari ${day + 1}`)
      }
  for (let day = 0; day < HORIZON; day++) {
    const consumed = allocations.filter(a => a.day <= day).reduce((n, a) => n + a.qty, 0)
    if (consumed > materialAvailable(s, day, expedite)) {
      errors.push(`${s.material.name} kurang pada hari ${day + 1}`)
      break
    }
  }
  for (const o of orders) {
    const produced = allocations.filter(a => a.orderCode === o.code).reduce((n, a) => n + a.qty, 0)
    if (produced !== o.qty) errors.push(`${o.code} tidak terjadwal penuh dalam ${HORIZON} hari`)
  }
  return errors
}

function finish(s: State, orders: Order[], urgent: Order, id: 'A' | 'B', allocations: Allocation[]): Plan {
  const result = impacts(orders, allocations)
  const overtimeUnits = allocations.filter(a => a.overtime).reduce((n, a) => n + a.qty, 0)
  // Percepatan hanya diminta bila jadwal memang tidak bisa jalan tanpanya
  const expedite = validate(s, orders, allocations, false).some(e => e.includes('kurang'))
  const lateCost = result.reduce(
    (n, i) => n + i.lateDays * orders.find(o => o.code === i.code)!.qty * COST.latePerUnitDay, 0)
  const violations = validate(s, orders, allocations, expedite)
  if (result.find(i => i.code === urgent.code)!.lateDays > 0)
    violations.push('Pesanan mendesak tidak selesai tepat waktu')
  const late = result.filter(i => i.lateDays > 0)
  return {
    id,
    title: id === 'A' ? 'Geser pesanan fleksibel' : 'Tambah shift lembur',
    summary: late.length
      ? late.map(i => `${i.code} terlambat ${i.lateDays} hari`).join(', ')
      : 'Semua pesanan tepat waktu',
    allocations, impacts: result, overtimeUnits, expedite, violations,
    cost: lateCost + overtimeUnits * COST.overtimePerUnit + (expedite ? COST.expedite : 0),
  }
}

/** Agen Penjadwalan: membuat dua opsi, lalu yang valid dan termurah direkomendasikan. */
export function makePlans(s: State, urgent: Order) {
  const orders = [...s.orders, urgent]

  // A: pesanan terkunci dulu, lalu mendesak, lalu sisanya
  const sequence = [
    ...s.orders.filter(o => o.locked).sort(byPriority),
    urgent,
    ...s.orders.filter(o => !o.locked).sort(byPriority),
  ]
  const a = sequence.reduce((acc, o) => place(s, acc, o, true, false), [] as Allocation[])

  // B: jadwal lama dipertahankan, pesanan mendesak memakai sisa kapasitas + lembur
  const current = s.allocations.length ? s.allocations : baseline(s)
  const b = place(s, current, urgent, true, true)

  const plans = [finish(s, orders, urgent, 'A', a), finish(s, orders, urgent, 'B', b)]
  const valid = plans.filter(p => p.violations.length === 0).sort((x, y) => x.cost - y.cost)
  return { plans, recommended: valid[0]?.id ?? null }
}

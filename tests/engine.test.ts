import { describe, expect, it } from 'vitest'
import { baseline, makePlans, parseOrder, validate } from '../src/lib/engine'
import { seed } from '../src/lib/seed'
import type { Order } from '../src/lib/types'

const urgent: Order = { code: 'SO-1046', customer: 'PT Nusantara', qty: 500, dueDay: 7, locked: true }

describe('pemahaman pesanan', () => {
  it('mengambil tenggat terbaru', () => {
    const p = parseOrder('Mendesak: 500 unit, dimajukan dari 15 hari menjadi 7 hari')
    expect(p).toMatchObject({ qty: 500, days: 7, urgent: true })
  })
  it('menolak teks tanpa jumlah', () => expect(parseOrder('tolong cepat')).toBeNull())
})

describe('penjadwalan', () => {
  it('jadwal awal valid', () => {
    const s = seed()
    expect(validate(s, s.orders, baseline(s), false)).toEqual([])
  })
  it('opsi A menunda satu pesanan 2 hari dan disarankan', () => {
    const { plans, recommended } = makePlans(seed(), urgent)
    expect(plans[0].violations).toEqual([])
    expect(plans[0].impacts.filter(i => i.lateDays > 0)).toMatchObject([{ code: 'SO-1043', lateDays: 2 }])
    expect(recommended).toBe('A')
  })
  it('opsi B memakai lembur tanpa keterlambatan', () => {
    const b = makePlans(seed(), urgent).plans[1]
    expect(b.violations).toEqual([])
    expect(b.overtimeUnits).toBeGreaterThan(0)
    expect(b.impacts.every(i => i.lateDays === 0)).toBe(true)
  })
  it('pesanan mustahil tidak lolos', () => {
    expect(makePlans(seed(), { ...urgent, qty: 5000 }).recommended).toBeNull()
  })
})

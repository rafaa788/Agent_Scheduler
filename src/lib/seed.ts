import type { State } from './types'

export const seed = (): State => ({
  version: 1,
  planStart: new Date().toLocaleDateString('en-CA'),
  lines: [
    { id: 'L1', name: 'Lini 1', capacity: 100, overtime: 75, downDays: 0 },
    { id: 'L2', name: 'Lini 2', capacity: 100, overtime: 75, downDays: 0 },
  ],
  material: { name: 'Material kunci', stock: 800, inboundQty: 1600, inboundDay: 5, expediteDay: 3 },
  orders: [
    { code: 'SO-1041', customer: 'PT Sinar Baja', qty: 400, dueDay: 3, locked: true },
    { code: 'SO-1042', customer: 'CV Maju Teknik', qty: 200, dueDay: 3, locked: true },
    { code: 'SO-1043', customer: 'PT Karya Logam', qty: 400, dueDay: 6, locked: false },
    { code: 'SO-1044', customer: 'PT Mitra Presisi', qty: 300, dueDay: 9, locked: false },
    { code: 'SO-1045', customer: 'CV Anugerah', qty: 300, dueDay: 11, locked: false },
  ],
  allocations: [],
})

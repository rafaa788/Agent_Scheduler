export interface Line { id: string; name: string; capacity: number; overtime: number; downDays: number }
export interface Material { name: string; stock: number; inboundQty: number; inboundDay: number; expediteDay: number }
export interface Order { code: string; customer: string; qty: number; dueDay: number; locked: boolean }
export interface Allocation { orderCode: string; lineId: string; day: number; qty: number; overtime: boolean }
export interface State {
  version: number
  planStart: string
  lines: Line[]
  material: Material
  orders: Order[]
  allocations: Allocation[]
}
export interface Impact { code: string; finishDay: number; dueDay: number; lateDays: number }
export interface Plan {
  id: 'A' | 'B'
  title: string
  summary: string
  allocations: Allocation[]
  impacts: Impact[]
  overtimeUnits: number
  expedite: boolean
  cost: number
  violations: string[]
}
export interface AuditEntry {
  id: string; at: string; actor: string; action: string
  input: unknown; reasoning: string[]; result: string
}

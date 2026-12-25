import type { Allocation, Line } from '../lib/types'

export default function Board({ lines, allocations, planStart, urgent }:
  { lines: Line[]; allocations: Allocation[]; planStart: string; urgent?: string }) {
  const last = Math.max(10, ...allocations.map(a => a.day))
  const days = Array.from({ length: last + 1 }, (_, i) => i)
  const label = (day: number) => {
    const d = new Date(`${planStart}T00:00:00`)
    d.setDate(d.getDate() + day)
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' })
  }
  return (
    <div className="board-scroll">
      <table className="board">
        <thead>
          <tr><th>Lini</th>{days.map(d => <th key={d}>{label(d)}</th>)}</tr>
        </thead>
        <tbody>
          {lines.map(line => (
            <tr key={line.id}>
              <th>{line.name}</th>
              {days.map(day => (
                <td key={day} className={day < line.downDays ? 'down' : ''}>
                  {allocations.filter(a => a.lineId === line.id && a.day === day).map((a, i) => (
                    <div key={i} className={`job ${a.orderCode === urgent ? 'urgent' : ''} ${a.overtime ? 'ot' : ''}`}>
                      <b>{a.orderCode.replace('SO-', '')}</b>
                      <span>{a.qty}{a.overtime ? ' lembur' : ''}</span>
                    </div>
                  ))}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

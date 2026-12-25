import { useCallback, useEffect, useState } from 'react'
import Board from '../components/Board'
import { baseline, makePlans, parseOrder, validate } from '../lib/engine'
import { approve, load, resetDemo, setDowntime, supabase } from '../lib/store'
import type { AuditEntry, Order, Plan, State } from '../lib/types'

const rupiah = (n: number) => `Rp ${n.toLocaleString('id-ID')}`
const EXAMPLE = 'Pesanan mendesak dari PT Nusantara: 500 unit, pengiriman dimajukan dari 15 hari menjadi 7 hari.'

interface Proposal { order: Order; plans: Plan[]; recommended: 'A' | 'B' | null; input: string; reasoning: string[] }

export default function Workspace({ onHome }: { onHome: () => void }) {
  const [state, setState] = useState<State | null>(null)
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [text, setText] = useState(EXAMPLE)
  const [proposal, setProposal] = useState<Proposal | null>(null)
  const [selected, setSelected] = useState<'A' | 'B'>('A')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const refresh = useCallback(async () => {
    const data = await load()
    setState(data.state)
    setAudit(data.audit)
  }, [])

  useEffect(() => { refresh().catch(e => setError(e.message)) }, [refresh])

  async function run(action: () => Promise<void>) {
    setBusy(true)
    setError('')
    try {
      await action()
      setProposal(null)
      await refresh()
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!state) return <main className="loading">{error || 'Memuat data…'}</main>

  const current = state.allocations.length ? state.allocations : baseline(state)
  const problems = validate(state, state.orders, current, false)
  const plan = proposal?.plans.find(p => p.id === selected)

  function analyse() {
    const parsed = parseOrder(text)
    if (!parsed) {
      setError('Sebutkan jumlah (contoh: 500 unit) dan tenggat 1 sampai 30 hari (contoh: 7 hari).')
      return
    }
    setError('')
    const next = Math.max(1040, ...state!.orders.map(o => Number(o.code.split('-')[1]))) + 1
    const order: Order = { code: `SO-${next}`, customer: parsed.customer, qty: parsed.qty, dueDay: parsed.days, locked: true }
    const { plans, recommended } = makePlans(state!, order)
    const m = state!.material
    const reasoning = [
      `Pemahaman: ${parsed.qty} unit untuk ${parsed.customer}, tenggat ${parsed.days} hari${parsed.urgent ? ', mendesak' : ''}.`,
      `Koordinasi: stok ${m.name} ${m.stock} unit, pasokan berikutnya hari ke-${m.inboundDay + 1}.`,
      ...plans.map(p => `Opsi ${p.id}: ${p.summary}; biaya perkiraan ${rupiah(p.cost)}${p.violations.length ? '; tidak lolos verifikasi' : ''}.`),
      recommended ? `Rekomendasi: Opsi ${recommended}, biaya terendah di antara yang lolos verifikasi.` : 'Tidak ada opsi yang lolos verifikasi.',
    ]
    setProposal({ order, plans, recommended, input: text, reasoning })
    setSelected(recommended ?? 'A')
  }

  return (
    <div className="app">
      <header>
        <button className="link brand" onClick={onHome}>Agent Scheduler</button>
        <span className="mode">{supabase ? 'Terhubung ke Supabase' : 'Mode demo, data hanya di browser ini'}</span>
        {supabase
          ? <button className="link" onClick={() => supabase!.auth.signOut()}>Keluar</button>
          : <button className="link" onClick={() => { resetDemo(); setProposal(null); refresh() }}>Ulang demo</button>}
      </header>

      <section className="status">
        {state.lines.map(l => (
          <div key={l.id}>
            <span>{l.name}</span>
            <strong>{l.downDays ? `Berhenti ${l.downDays} hari` : `${l.capacity} unit/hari`}</strong>
            <button className="link" disabled={busy} onClick={() => run(() => setDowntime(l.id, l.downDays ? 0 : 2))}>
              {l.downDays ? 'Tandai normal' : 'Laporkan mati 2 hari'}
            </button>
          </div>
        ))}
        <div>
          <span>{state.material.name}</span>
          <strong>{state.material.stock} unit</strong>
          <small>Pasokan {state.material.inboundQty} unit, hari ke-{state.material.inboundDay + 1}</small>
        </div>
      </section>

      <section className="intake">
        <h2>Pesanan masuk</h2>
        <textarea value={text} onChange={e => { setText(e.target.value); setProposal(null) }} rows={3} aria-label="Instruksi pesanan" />
        <button className="primary" onClick={analyse} disabled={busy}>Susun opsi jadwal</button>
        {error && <p className="error" role="alert">{error}</p>}
      </section>

      {proposal && plan && (
        <section className="proposal">
          <h2>Opsi untuk {proposal.order.code}</h2>
          <div className="options">
            {proposal.plans.map(p => (
              <button key={p.id} className={`option ${selected === p.id ? 'on' : ''}`} onClick={() => setSelected(p.id)} aria-pressed={selected === p.id}>
                <span>Opsi {p.id}{proposal.recommended === p.id ? ' · disarankan' : ''}</span>
                <strong>{p.title}</strong>
                <span>{p.summary}</span>
                <span>Lembur {p.overtimeUnits} unit · {p.expedite ? 'perlu percepatan material' : 'material cukup'}</span>
                <b>{rupiah(p.cost)}</b>
                {p.violations.map(v => <em key={v}>{v}</em>)}
              </button>
            ))}
          </div>
          <ol className="reasoning">{proposal.reasoning.map(r => <li key={r}>{r}</li>)}</ol>
        </section>
      )}

      <section>
        <h2>{plan ? `Pratinjau jadwal opsi ${plan.id}` : 'Jadwal berjalan'}</h2>
        {!plan && problems.length > 0 && <p className="error">Perlu dijadwalkan ulang: {problems[0]}.</p>}
        <Board lines={state.lines} planStart={state.planStart} allocations={plan?.allocations ?? current} urgent={proposal?.order.code} />
        {plan && proposal && (
          <div className="actions">
            <button className="primary" disabled={busy || plan.violations.length > 0}
              onClick={() => run(() => approve(state, proposal.order, plan, proposal.input, [...proposal.reasoning, `Dipilih planner: Opsi ${plan.id}.`]))}>
              Setujui opsi {plan.id}
            </button>
            <button className="link" onClick={() => setProposal(null)}>Batalkan</button>
          </div>
        )}
      </section>

      <section>
        <h2>Jejak audit</h2>
        {audit.length === 0 && <p className="muted">Belum ada keputusan. Setujui sebuah opsi untuk mencatatnya.</p>}
        {audit.map(a => (
          <details key={a.id}>
            <summary><time>{new Date(a.at).toLocaleString('id-ID')}</time> {a.result}</summary>
            <p>Oleh {a.actor}. Input: {typeof a.input === 'string' ? a.input : JSON.stringify(a.input)}</p>
            <ol>{a.reasoning.map(r => <li key={r}>{r}</li>)}</ol>
          </details>
        ))}
      </section>
    </div>
  )
}

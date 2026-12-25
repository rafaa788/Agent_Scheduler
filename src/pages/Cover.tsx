import Particles from '../components/Particles'

const floating = [
  { code: 'SO-1046', note: '500 unit, 7 hari', cls: 'f1' },
  { code: 'Lini 2', note: 'Siap lembur', cls: 'f2' },
  { code: 'Material', note: 'Cukup 4 hari', cls: 'f3' },
  { code: 'SO-1043', note: 'Bisa digeser', cls: 'f4' },
]

export default function Cover({ onEnter }: { onEnter: () => void }) {
  return (
    <main className="cover">
      <Particles />
      {floating.map(f => (
        <div key={f.code} className={`float ${f.cls}`} aria-hidden="true">
          <strong>{f.code}</strong>
          <span>{f.note}</span>
        </div>
      ))}
      <div className="hero">
        <p className="brand">Agent Scheduler</p>
        <h1>Jadwal produksi yang ikut bergerak saat keadaan berubah</h1>
        <p className="lead">
          Pesanan mendesak masuk, agen menyusun opsi dalam hitungan detik, Anda yang memutuskan.
          Setiap keputusan tercatat.
        </p>
        <button className="primary big" onClick={onEnter}>Buka ruang kerja</button>
      </div>
    </main>
  )
}

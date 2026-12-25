import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/store'

export default function Login() {
  const [error, setError] = useState('')
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const form = new FormData(e.currentTarget)
    const { error } = await supabase!.auth.signInWithPassword({
      email: String(form.get('email')), password: String(form.get('password')),
    })
    setError(error ? 'Email atau kata sandi salah, atau akun belum dikonfirmasi.' : '')
  }
  return (
    <main className="login">
      <form onSubmit={submit}>
        <h1>Masuk</h1>
        <label>Email<input name="email" type="email" required /></label>
        <label>Kata sandi<input name="password" type="password" required /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">Masuk</button>
      </form>
    </main>
  )
}

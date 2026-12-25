import { useEffect, useState } from 'react'
import Cover from './pages/Cover'
import Login from './pages/Login'
import Workspace from './pages/Workspace'
import { supabase } from './lib/store'

export default function App() {
  const [entered, setEntered] = useState(false)
  const [signedIn, setSignedIn] = useState(!supabase)

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_e, session) => setSignedIn(!!session))
    return () => data.subscription.unsubscribe()
  }, [])

  if (!entered) return <Cover onEnter={() => setEntered(true)} />
  if (!signedIn) return <Login />
  return <Workspace onHome={() => setEntered(false)} />
}

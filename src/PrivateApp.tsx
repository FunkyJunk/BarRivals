import { useState, type FormEvent } from 'react'
import { CircleAlert, Swords } from 'lucide-react'
import App from './App'
import { LiveBroadcast, LiveMatchup, LivePlayPicker } from './LivePanels'
import { createLiveClient } from './live'

const project = import.meta.env.VITE_SUPABASE_URL
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

export default function PrivateApp() {
  const [client] = useState(() => project && publishableKey ? createLiveClient(project, publishableKey) : null)
  const [signedIn, setSignedIn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  if (signedIn && client) return <App privateFeatures={{ client, Matchup: LiveMatchup, PlayPicker: LivePlayPicker, Gamecast: LiveBroadcast }} />

  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!client || busy) return
    const form = new FormData(event.currentTarget)
    setBusy(true)
    setError('')
    try {
      const session = await client.signIn(String(form.get('email')), String(form.get('password')))
      if (session.ready) setSignedIn(true)
      else setError('Set NFLMETA_API_KEY in the Supabase function before starting a live game.')
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'Could not sign in.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="shell">
    <div className="page-head"><div><h1>BarRivals</h1><p>Private Live NFL</p></div></div>
    <section className="panel">
      <div className="panel-heading"><h2><Swords size={19} /> Owner sign-in</h2></div>
      {client ? <form className="form padded" onSubmit={signIn}>
        <label>Email<input name="email" type="email" autoComplete="username" required /></label>
        <label>Password<input name="password" type="password" autoComplete="current-password" required /></label>
        <button className="btn primary" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        {error && <p role="alert" className="sheet-status">{error}</p>}
      </form> : <p className="empty"><CircleAlert size={16} /> Configure the private Supabase URL and publishable key to sign in.</p>}
    </section>
  </main>
}

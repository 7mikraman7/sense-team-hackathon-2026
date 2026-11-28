import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowDown, ArrowUpRight, Check, MapPin, Plus } from 'lucide-react'
import './App.css'

const sessions = [
  { title: 'Main program', time: '09:00 — 11:00', room: 'BCT1 Aurel' },
  { title: 'Breakout session 1', time: '11:00 — 12:00', room: 'Congress Hall', id: 'congress' },
  { title: 'Breakout session 2', time: '11:00 — 12:00', room: 'G.0.31', id: 'g031' },
  { title: 'Lunch break', time: '12:00 — 13:00', room: 'BCT2 Canteen Platz' },
]
const storageKey = 'tech-forward-2027-breakout'

export default function App() {
  const [choice, setChoice] = useState(() => {
    try { return localStorage.getItem(storageKey) || '' } catch { return '' }
  })
  const [personal, setPersonal] = useState(false)
  function select(id) {
    const next = choice === id ? '' : id
    setChoice(next)
    try { localStorage.setItem(storageKey, next) } catch { /* Keep the selection for this visit. */ }
  }
  return (
    <main className="event">
      <header><a href="#top" className="brand"><ArrowUpRight aria-hidden="true"/> Tech Forward</a><a href="#agenda">Agenda ↓</a></header>
      <section className="poster" id="top">
        <div className="waves" aria-hidden="true">{Array.from({length: 18}, (_, i) => <i key={i} style={{ '--i': i }}/>)}</div>
        <div className="poster-copy"><h1>TECH<br/>FORWARD</h1>
          <Link className="action" to="/agenda">View agenda <ArrowDown size={17}/></Link>
        </div>
      </section>
      <section id="agenda" className="schedule">
        <div className="heading"><h2>Agenda</h2><div className="switch" aria-label="Agenda view" role="group">
          <button aria-pressed={!personal} onClick={() => setPersonal(false)}>All sessions</button>
          <button aria-pressed={personal} onClick={() => setPersonal(true)}>My agenda</button>
        </div></div>
        <p className="hint">{personal ? 'Your main program, lunch and selected breakout.' : 'Choose one of the two parallel breakout sessions for your agenda.'}</p>
        <ul>{sessions.filter(s => !personal || !s.id || s.id === choice).map(s =>
          <li key={s.title}><span className="time">{s.time}</span><div className="detail"><h3>{s.title}</h3><span className="room"><MapPin size={15}/> {s.room}</span></div>
            {s.id && <button className="pick" aria-label={'Select ' + s.title} aria-pressed={choice === s.id} onClick={() => select(s.id)}>{choice === s.id ? <Check size={16}/> : <Plus size={16}/>} {choice === s.id ? 'Selected' : 'Select'}</button>}
          </li>)}</ul>
        {personal && !choice && <button className="choose" onClick={() => setPersonal(false)}>Choose a breakout session →</button>}
      </section>
    </main>
  )
}

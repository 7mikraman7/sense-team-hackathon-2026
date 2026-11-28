import { ArrowRight, ArrowUpRight, MapPin } from 'lucide-react'
import './App.css'

const sessions = [
  {
    title: 'Main program',
    time: '09:00 — 11:00',
    room: 'BCT1 Aurel',
  },
  {
    title: 'Breakout session 1',
    time: '11:00 — 12:00',
    room: 'Congress Hall',
  },
  {
    title: 'Breakout session 2',
    time: '11:00 — 12:00',
    room: 'G.0.31',
  },
  {
    title: 'Lunch break',
    time: '12:00 — 13:00',
    room: 'BCT2 Canteen Platz',
  },
]

export default function App() {
  return (
    <main className="event" id="top">
      <header>
        <a className="brand" href="#top">
          <ArrowUpRight aria-hidden="true" />
          Tech Forward
        </a>

        <a href="/agenda">Agenda</a>
      </header>

      <section className="poster" aria-labelledby="event-title">
        <div className="waves" aria-hidden="true">
          {Array.from({ length: 18 }, (_, index) => (
            <i key={index} style={{ '--i': index }} />
          ))}
        </div>

        <div className="poster-copy">
          <h1 id="event-title">
            TECH
            <br />
            FORWARD
          </h1>

          <a className="action" href="/agenda">
            View agenda
            <ArrowRight size={17} aria-hidden="true" />
          </a>
        </div>
      </section>

      <section className="schedule" aria-labelledby="overview-title">
        <div className="heading">
          <h2 id="overview-title">Program overview</h2>
        </div>

        <p className="hint">
          The two breakout sessions run at the same time in different rooms.
        </p>

        <ul>
          {sessions.map((session) => (
            <li key={session.title}>
              <span className="time">{session.time}</span>

              <div className="detail">
                <h3>{session.title}</h3>

                <span className="room">
                  <MapPin size={15} aria-hidden="true" />
                  {session.room}
                </span>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </main>
  )
}
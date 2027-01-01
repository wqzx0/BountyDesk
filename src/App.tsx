import { useEffect, useState } from 'react'
import { desktop, search } from './store'
import {
  LayoutDashboard,
  Layers,
  FileText,
  Columns3,
  BookOpen,
  Paperclip,
  Wallet,
  Settings as Cog,
  LockKeyhole,
  X,
  ArrowUpRight,
} from 'lucide-react'
import { pages, byKind } from './model'
import { useDesk, go, load, set, edit, fail } from './store'
import { Overview } from './components/Overview'
import { Programs, Findings, Notes, Board, EvidencePage } from './components/Records'
import { Editor } from './components/Editor'
import { Export } from './components/Export'
import { Earnings } from './components/Earnings'
import { Settings } from './components/Settings'
import { SearchBox } from './components/Ui'
const nav = [LayoutDashboard, Layers, FileText, Columns3, BookOpen, Paperclip, Wallet, Cog]
const screens = [Overview, Programs, Findings, Board, Notes, EvidencePage, Earnings, Settings]
function GlobalSearch() {
  const { records } = useDesk()
  const [text, change] = useState('')
  const [ids, results] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    if (text.trim())
      search(text)
        .then((rows) => {
          if (alive) results(rows)
        })
        .catch(fail)
    return () => {
      alive = false
    }
  }, [text])
  return (
    <div
      className="global-search"
      onKeyDown={(e) => {
        if (e.key === 'Escape') change('')
      }}
    >
      <SearchBox placeholder="Search workspace" value={text} onChange={change} />
      {text.trim() && (
        <div className="results">
          {ids
            .map((id) => records.find((r) => r.id === id))
            .filter((r) => !!r && r.kind !== 'settings')
            .map((r) => (
              <button
                key={r!.id}
                className="line"
                onClick={() => {
                  edit(r!)
                  change('')
                }}
              >
                <small>{r!.kind}</small>
                <b>{r!.title}</b>
                <ArrowUpRight />
              </button>
            ))}
          {ids.length === 0 && <p>No results</p>}
        </div>
      )}
    </div>
  )
}
export default function App() {
  const { page, records, editor, report, message, ready, busy } = useDesk()
  const Screen = screens[pages.indexOf(page)]
  useEffect(() => {
    load()
  }, [])
  useEffect(() => {
    if (!message || !ready) return
    const timer = setTimeout(() => set({ message: '' }), 4500)
    return () => clearTimeout(timer)
  }, [message, ready])
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'k' && !editor && !report) {
        e.preventDefault()
        document.querySelector<HTMLInputElement>('[aria-label="Search workspace"]')?.focus()
      }
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [editor, report])
  if (!ready)
    return (
      <div className="boot">
        {message || (busy ? 'Opening local workspace…' : 'Could not open the workspace.')}
        {!busy && (
          <button className="btn" onClick={load}>
            Retry
          </button>
        )}
      </div>
    )
  return (
    <div className="app">
      <aside>
        <div className="brand">
          <img src="/icon.svg" alt="" />
          BountyDesk
        </div>
        <nav aria-label="Workspace">
          {pages.map((p, i) => {
            const Icon = nav[i]
            return (
              <button key={p} aria-pressed={p === page} onClick={() => go(p)}>
                <Icon />
                {p}
                {p === 'Findings' && <small>{byKind(records, 'finding').length}</small>}
              </button>
            )
          })}
        </nav>
        <div className="privacy">
          <LockKeyhole />
          <div>
            <b>{desktop ? 'Local workspace' : 'Browser workspace'}</b>
            <small>{desktop ? 'On this device' : 'Stored in this browser'}</small>
          </div>
        </div>
      </aside>
      <main>
        <div className="toolbar">
          <div className="crumb">
            Workspace <span>/</span> <b>{page}</b>
          </div>
          <div className="grow" />
          <GlobalSearch />
        </div>
        <div className="content" key={page}>
          <Screen />
        </div>
      </main>
      {editor && <Editor key={editor.id} entry={editor} />}
      {report && <Export />}
      {message && !editor && !report && (
        <div className="toast" role="status">
          {message}
          <button title="Dismiss" onClick={() => set({ message: '' })}>
            <X />
          </button>
        </div>
      )}
    </div>
  )
}

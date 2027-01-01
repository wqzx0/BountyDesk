import { useState, useEffect } from 'react'
import { search } from '../store'
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensors,
  useSensor,
  useDraggable,
  useDroppable,
  closestCenter,
} from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import {
  ArrowUpRight,
  Archive,
  Folder,
  GripVertical,
  FileText,
  Paperclip,
  Plus,
  Download,
  Trash2,
  FolderOpen,
} from 'lucide-react'
import { byKind, columns, stages, nameOf, day, stageName, matches, type Entry, type Evidence } from '../model'
import { useDesk, edit, set, save, go, add, bytes, detach, output, fail } from '../store'
import { Badge, Heading, Empty, SearchBox, Select, Tools, useFindings } from './Ui'

export function Programs() {
  const { records, query, filter } = useDesk()
  const projects = byKind(records, 'project')
  const programs = byKind(records, 'program').filter(
    (p) =>
      matches(p, query) && (filter === 'Archived' ? p.data.state === 'Archived' : p.data.state === 'Active'),
  )
  return (
    <>
      <Heading title="Programs" action="program">
        <button className="btn" onClick={() => add('project')}>
          <Plus />
          New project
        </button>
      </Heading>
      <div className="tools">
        <SearchBox placeholder="Search programs" value={query} onChange={(query) => set({ query })} />
        <Select
          name="Status"
          choices={['Active', 'Archived']}
          value={filter === 'Archived' ? 'Archived' : 'Active'}
          onChange={(filter) => set({ filter })}
        />
      </div>
      <div className="tiles">
        {programs.map((p) => (
          <section className="card program" key={p.id}>
            <button className="row" onClick={() => edit(p)}>
              <h2>{p.title}</h2>
              <ArrowUpRight />
            </button>
            <div className="row">
              <Badge value={p.data.platform} />
              <small>
                {records.filter((r) => r.kind === 'finding' && r.data.program === p.id).length} findings
              </small>
            </div>
            <p>{p.data.scope || 'Scope not recorded'}</p>
            <small>{p.data.tags}</small>
            <div className="row">
              <button
                onClick={() => {
                  go('Findings')
                  set({ folder: p.id })
                }}
              >
                View findings
              </button>
              <button
                onClick={() =>
                  save({
                    ...p,
                    data: { ...p.data, state: p.data.state === 'Active' ? 'Archived' : 'Active' },
                  })
                }
              >
                <Archive />
                {p.data.state === 'Active' ? 'Archive' : 'Restore'}
              </button>
            </div>
          </section>
        ))}
      </div>
      {!programs.length && <Empty>No matching programs.</Empty>}
      <h2 className="sub">Research projects</h2>
      <section className="card">
        {projects
          .filter((p) => matches(p, query))
          .map((p) => (
            <button className="line" key={p.id} onClick={() => edit(p)}>
              <FolderOpen />
              <div className="grow">
                <b>{p.title}</b>
                <small>{nameOf(records, p.data.program)}</small>
              </div>
              <Badge value={p.data.state} />
              <ArrowUpRight />
            </button>
          ))}
        {!projects.length && <Empty>Create a project to group findings.</Empty>}
      </section>
    </>
  )
}
export function Findings() {
  const { records, evidence } = useDesk()
  const rows = useFindings()
  const cols = columns(records)
  return (
    <>
      <Heading title="Findings" action="finding" />
      <Tools program />
      <section className="card table">
        <div className="thead">
          <span>Finding</span>
          <span>Severity</span>
          <span>Status</span>
          <span>Submitted</span>
          <span>Evidence</span>
        </div>
        {rows.map((r) => (
          <button className="trow" key={r.id} onClick={() => edit(r)}>
            <div>
              <b>{r.title}</b>
              <small>{nameOf(records, r.data.program)}</small>
            </div>
            <Badge value={r.data.severity} />
            <span>{stageName(r, cols)}</span>
            <small>{day(r.data.date)}</small>
            <small>{evidence.filter((e) => e.owner === r.id).length}</small>
          </button>
        ))}
        {!rows.length && <Empty>No matching findings.</Empty>}
      </section>
    </>
  )
}
function Card({ item }: { item: Entry }) {
  const { records } = useDesk()
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({ id: item.id })
  return (
    <div
      className="ticket"
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), zIndex: isDragging ? 5 : 0 }}
    >
      <div className="row">
        <Badge value={item.data.severity} />
        <button className="handle" aria-label={'Move ' + item.title} {...attributes} {...listeners}>
          <GripVertical />
        </button>
      </div>
      <button className="ticket-title" onClick={() => edit(item)}>
        {item.title}
      </button>
      <small>{nameOf(records, item.data.program)}</small>
    </div>
  )
}
function Lane({ name, id, items }: { name: string; id: string; items: Entry[] }) {
  const { setNodeRef, isOver } = useDroppable({ id })
  return (
    <section className={'lane ' + (isOver ? 'over' : '')} ref={setNodeRef}>
      <div className="row">
        <b>{name}</b>
        <small>{items.length}</small>
        <button title={'Add to ' + name} onClick={() => add('finding', { stage: id })}>
          <Plus />
        </button>
      </div>
      {items.map((item) => (
        <Card key={item.id} item={item} />
      ))}
    </section>
  )
}
export function Board() {
  const { records } = useDesk()
  const cols = columns(records)
  const rows = useFindings()
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  return (
    <>
      <Heading title="Board" action="finding">
        <button className="btn" onClick={() => go('Settings')}>
          Customize columns
        </button>
      </Heading>
      <Tools program />
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={({ active, over }) => {
          const r = rows.find((x) => x.id === active.id)
          if (!r || !over || r.data.stage === over.id) return
          const stage = String(over.id)
          save({ ...r, data: { ...r.data, stage } })
        }}
      >
        <div className="board">
          {cols.map((c, i) => {
            const id = stages[i] ?? c
            return <Lane key={id} id={id} name={c} items={rows.filter((x) => x.data.stage === id)} />
          })}
        </div>
      </DndContext>
    </>
  )
}
export function Notes() {
  const { records, folder, query } = useDesk()
  const notes = byKind(records, 'note')
  const [ids, results] = useState<string[]>([])
  useEffect(() => {
    let alive = true
    if (query.trim())
      search(query)
        .then((v) => {
          if (alive) results(v)
        })
        .catch(fail)
    return () => {
      alive = false
    }
  }, [query, records])
  const list = notes.filter(
    (r) => (!folder || folder === r.data.folder) && (!query.trim() || ids.includes(r.id)),
  )
  return (
    <>
      <Heading title="Notes">
        <button className="primary" onClick={() => add('note', { folder: folder || 'General' })}>
          <Plus />
          New note
        </button>
      </Heading>
      <div className="tools">
        <SearchBox placeholder="Search notes" value={query} onChange={(query) => set({ query })} />
      </div>
      <div className="folders">
        <section className="card">
          <button className="row" aria-pressed={!folder} onClick={() => set({ folder: '' })}>
            <Folder />
            All notes
          </button>
          {[...new Set(notes.map((r) => r.data.folder))].map((f) => (
            <button key={f} className="row" aria-pressed={folder === f} onClick={() => set({ folder: f })}>
              <Folder />
              {f}
            </button>
          ))}
        </section>
        <section className="card">
          {list.map((r) => (
            <button className="line" key={r.id} onClick={() => edit(r)}>
              <FileText />
              <div className="grow">
                <b>{r.title}</b>
                <small>{r.data.body.slice(0, 100)}</small>
              </div>
              <small>{day(r.updated)}</small>
              <ArrowUpRight />
            </button>
          ))}
          {!list.length && <Empty>No matching notes.</Empty>}
        </section>
      </div>
    </>
  )
}
export function Attachment({ item }: { item: Evidence }) {
  const { records } = useDesk()
  const [preview, setPreview] = useState('')
  useEffect(
    () => () => {
      if (preview) URL.revokeObjectURL(preview)
    },
    [preview],
  )
  const open = async () => {
    try {
      const data = await bytes(item)
      if (/\.(png|jpe?g|gif|webp)$/i.test(item.name)) {
        const url = URL.createObjectURL(new Blob([data]))
        setPreview(url)
      } else await output(item.name, new Uint8Array(data))
    } catch (err) {
      fail(err)
    }
  }
  return (
    <div className="line">
      <Paperclip />
      <button className="grow" onClick={open}>
        <b>{item.name}</b>
        <small>
          {nameOf(records, item.owner)} · {(item.size / 1024).toFixed(1)} KB
        </small>
      </button>
      <button
        title="Save attachment"
        onClick={() =>
          bytes(item)
            .then((data) => output(item.name, new Uint8Array(data)))
            .catch(fail)
        }
      >
        <Download />
      </button>
      <button title="Delete attachment" onClick={() => detach(item.id)}>
        <Trash2 />
      </button>
      {preview && (
        <dialog open className="image" onClick={() => setPreview('')}>
          <button>Close preview</button>
          <img src={preview} alt={item.name} />
        </dialog>
      )}
    </div>
  )
}
export function EvidencePage() {
  const { evidence, records, query } = useDesk()
  const rows = evidence.filter((e) =>
    (e.name + ' ' + nameOf(records, e.owner)).toLowerCase().includes(query.toLowerCase()),
  )
  return (
    <>
      <Heading title="Evidence" />
      <div className="tools">
        <SearchBox placeholder="Search evidence" value={query} onChange={(query) => set({ query })} />
      </div>
      <section className="card">
        {rows.map((e) => (
          <Attachment key={e.id} item={e} />
        ))}
        {!rows.length && <Empty>Attach screenshots and files from a saved finding or note.</Empty>}
      </section>
    </>
  )
}

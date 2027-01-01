import { type ReactNode } from 'react'
import { Search, Plus, ChevronDown, FileText, X } from 'lucide-react'
import { severity, type Entry, byKind, submitted, accepted, matches } from '../model'
import { useDesk, set, add } from '../store'
export function Select({
  name,
  value,
  choices,
  onChange,
}: {
  name: string
  value: string
  choices: (string | [string, string])[]
  onChange: (v: string) => void
}) {
  return (
    <label className="select">
      {name}
      <span>
        <select aria-label={name} value={value} onChange={(e) => onChange(e.target.value)}>
          {choices.map((v) =>
            typeof v === 'string' ? (
              <option key={v}>{v}</option>
            ) : (
              <option key={v[0]} value={v[0]}>
                {v[1]}
              </option>
            ),
          )}
        </select>
        <ChevronDown />
      </span>
    </label>
  )
}
export function SearchBox({
  placeholder = 'Search',
  value,
  onChange,
}: {
  placeholder?: string
  value: string
  onChange: (v: string) => void
}) {
  return (
    <label className="search">
      <Search />
      <input
        placeholder={placeholder}
        aria-label={placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button title="Clear search" onClick={() => onChange('')}>
          <X />
        </button>
      )}
    </label>
  )
}
export function Heading({
  title,
  action,
  children,
}: {
  title: string
  action?: Entry['kind']
  children?: ReactNode
}) {
  return (
    <div className="heading">
      <h1>{title}</h1>
      {children}
      {action && (
        <button className="primary" onClick={() => add(action)}>
          <Plus />
          New {action}
        </button>
      )}
    </div>
  )
}
export function Empty({ children }: { children: ReactNode }) {
  return (
    <div className="empty">
      <FileText />
      {children}
    </div>
  )
}
export function Badge({ value }: { value: string }) {
  return <span className={'badge ' + (severity.includes(value) ? value : '')}>{value}</span>
}
export function Tools({ program = false }: { program?: boolean }) {
  const { records, query, filter, folder } = useDesk()
  return (
    <div className="tools">
      <SearchBox placeholder="Search findings" value={query} onChange={(query) => set({ query })} />
      <Select
        name="Severity"
        value={filter || 'All severities'}
        choices={['All severities', ...severity, 'Submitted', 'Accepted', 'Duplicates']}
        onChange={(filter) => set({ filter })}
      />
      {program && (
        <Select
          name="Program"
          value={folder || 'All programs'}
          choices={[
            'All programs',
            ...byKind(records, 'program').map((p) => [p.id, p.title] as [string, string]),
          ]}
          onChange={(v) => set({ folder: v })}
        />
      )}
    </div>
  )
}

export function useFindings() {
  const { records, filter, query, folder } = useDesk()
  return byKind(records, 'finding').filter((r) => {
    if ((folder && folder !== 'All programs' && r.data.program !== folder) || !matches(r, query)) return false
    if (filter === 'Submitted') return submitted(r)
    if (filter === 'Accepted') return accepted(r)
    if (filter === 'Duplicates') return r.data.stage === 'Duplicate'
    return !filter || filter === 'All severities' || r.data.severity === filter
  })
}

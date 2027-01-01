import { useState } from 'react'
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  Cell,
  PieChart,
  Pie,
} from 'recharts'
import {
  Layers,
  FolderKanban,
  FileText,
  CheckCheck,
  Copy,
  Wallet,
  ArrowUpRight,
  Paperclip,
  BookOpen,
  ShieldCheck,
  ArrowRight,
} from 'lucide-react'
import {
  byKind,
  totals,
  months,
  money,
  minor,
  accepted,
  submitted,
  severity,
  day,
  nameOf,
  value,
  columns,
  stageName,
  type Entry,
} from '../model'
import { useDesk, set, go, add, edit } from '../store'
import { Select, Empty, Badge, Heading } from './Ui'
export const tones = ['#f26f85', '#ff9566', '#ecc877', '#7cbcfb', '#a1a1aa']
export function useCurrency({ rows }: { rows: Entry[] }) {
  const { currency } = useDesk()
  const choices = [...new Set(rows.filter((r) => r.data.payment !== 'None').map((r) => r.data.currency))]
  const active = choices.includes(currency) ? currency : (choices[0] ?? 'USD')
  return {
    active,
    selector:
      choices.length > 1 ? (
        <Select name="Currency" value={active} choices={choices} onChange={(currency) => set({ currency })} />
      ) : (
        <small>{active}</small>
      ),
  }
}
export function Timeline({ rows, active, count = 6 }: { rows: Entry[]; active: string; count?: number }) {
  const data = months(new Date(), count).map((d) => ({
    ...d,
    earned:
      rows
        .filter(
          (r) =>
            r.data.currency === active && r.data.payment === 'Confirmed' && r.data.paid.startsWith(d.key),
        )
        .reduce((sum, r) => sum + value(r), 0) /
      10 ** minor(active),
  }))
  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 12, right: 16, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="earned" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#9385fd" stopOpacity=".33" />
              <stop offset="100%" stopColor="#9385fd" stopOpacity=".01" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="#2c2c31" strokeDasharray="4 4" />
          <XAxis
            dataKey="month"
            stroke="#96969f"
            axisLine={false}
            tickLine={false}
            tickMargin={10}
            fontSize={11}
          />
          <YAxis
            width={53}
            stroke="#96969f"
            axisLine={false}
            tickLine={false}
            fontSize={11}
            tickFormatter={(v) => Intl.NumberFormat('en', { notation: 'compact' }).format(v)}
            domain={[0, 'auto']}
          />
          <Tooltip
            contentStyle={{ background: '#222226', border: '1px solid #38383f', borderRadius: 8 }}
            formatter={(v) => [money(Number(v) * 10 ** minor(active), active), 'Confirmed']}
          />
          <Area
            dataKey="earned"
            stroke="#a196ff"
            strokeWidth={2.5}
            fill="url(#earned)"
            dot={{ r: 3, strokeWidth: 2, fill: '#18181b' }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  )
}
export function Overview() {
  const { records, events } = useDesk()
  const rows = byKind(records, 'finding'),
    programs = byKind(records, 'program')
  const { active, selector } = useCurrency({ rows })
  const [count, span] = useState(6)
  const stats = [
    ['Programs', programs.length, Layers, 'Programs'],
    [
      'Active projects',
      byKind(records, 'project').filter((x) => x.data.state === 'Active').length,
      FolderKanban,
      'Programs',
    ],
    ['Submitted', rows.filter(submitted).length, FileText, 'Findings'],
    ['Accepted', rows.filter(accepted).length, CheckCheck, 'Findings'],
    ['Duplicates', rows.filter((x) => x.data.stage === 'Duplicate').length, Copy, 'Findings'],
  ] as const
  const data = severity.map((name, i) => ({
    name,
    value: rows.filter((r) => r.data.severity === name).length,
    color: tones[i],
  }))
  const revenue = totals(rows, 'Confirmed')
  return (
    <>
      <Heading title="Overview">
        <button className="btn" onClick={() => add('program')}>
          New program
        </button>
        <button className="primary" onClick={() => add('finding')}>
          New finding
        </button>
      </Heading>
      <div className="metrics">
        {stats.map(([name, n, Icon, page]) => (
          <button
            className="card metric"
            key={name}
            onClick={() => go(page, page === 'Programs' ? '' : name)}
          >
            <span>
              <Icon />
              {name}
            </span>
            <b>{n}</b>
          </button>
        ))}
        <button className="card metric earnings" onClick={() => go('Earnings')}>
          <span>
            <Wallet />
            Confirmed earnings
          </span>
          <b>{money(revenue[active] ?? 0, active)}</b>
          {Object.keys(revenue).length > 1 && <small>+{Object.keys(revenue).length - 1} currencies</small>}
        </button>
      </div>
      <div className="grid-two">
        <section className="card">
          <div className="card-head">
            <h2>Monthly earnings</h2>
            {selector}
            <Select
              name="Period"
              choices={['6 months', '12 months']}
              value={count + ' months'}
              onChange={(v) => span(parseInt(v))}
            />
          </div>
          <Timeline rows={rows} active={active} count={count} />
        </section>
        <section className="card">
          <div className="card-head">
            <h2>Severity distribution</h2>
          </div>
          <div className="distribution">
            <div className="donut">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={rows.length ? data : [{ value: 1, color: '#303036' }]}
                    dataKey="value"
                    innerRadius="75%"
                    outerRadius="96%"
                    stroke="none"
                    startAngle={90}
                    endAngle={-270}
                    paddingAngle={rows.length ? 2 : 0}
                    isAnimationActive={false}
                  >
                    {(rows.length ? data : [{ color: '#303036' }]).map((x) => (
                      <Cell key={x.color} fill={x.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div>
                <b>{rows.length}</b>
                <small>Findings</small>
              </div>
            </div>
            <div className="legend">
              {data.map((r) => (
                <div key={r.name}>
                  <i style={{ background: r.color }} />
                  {r.name}
                  <b>{r.value}</b>
                </div>
              ))}
            </div>
          </div>
        </section>
      </div>
      <div className="grid-two">
        <section className="card">
          <div className="card-head">
            <h2>Recent findings</h2>
            <button onClick={() => go('Findings')}>
              View all <ArrowRight />
            </button>
          </div>
          {rows.length ? (
            rows.slice(0, 5).map((r) => (
              <button key={r.id} className="line" onClick={() => edit(r)}>
                <div className="grow">
                  <b>{r.title}</b>
                  <small>{nameOf(records, r.data.program)}</small>
                </div>
                <Badge value={r.data.severity} />
                <small>{stageName(r, columns(records))}</small>
                <ArrowUpRight />
              </button>
            ))
          ) : (
            <Empty>Create a finding to start tracking reports.</Empty>
          )}
        </section>
        <section className="card">
          <div className="card-head">
            <h2>Recent activity</h2>
          </div>
          {events.length ? (
            events.slice(0, 5).map((e, i) => {
              const Icon = {
                finding: FileText,
                note: BookOpen,
                program: Layers,
                evidence: Paperclip,
                settings: ShieldCheck,
                project: FolderKanban,
              }[e.kind]
              return (
                <div className="activity" key={i}>
                  <Icon />
                  <div className="grow">
                    <b>{e.title}</b>
                    <small>
                      {e.action} {e.kind}
                    </small>
                  </div>
                  <small>{day(e.stamp)}</small>
                </div>
              )
            })
          ) : (
            <Empty>Workspace activity will appear here.</Empty>
          )}
        </section>
      </div>
    </>
  )
}

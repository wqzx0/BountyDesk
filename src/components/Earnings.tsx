import { useState } from 'react'
import { Download, ArrowUpRight } from 'lucide-react'
import { type Entry, byKind, money, totals, nameOf, day, value, today } from '../model'
import { useDesk, output, edit } from '../store'
import { csv } from '../reports'
import { useCurrency, Timeline } from './Overview'
import { Heading, Empty, Select, Badge } from './Ui'
export function Earnings() {
  const { records } = useDesk()
  const rows = byKind(records, 'finding').filter((r) => r.data.payment !== 'None')
  const { active, selector } = useCurrency({ rows })
  const [period, choose] = useState('All time')
  const date = today()
  const prefix = period === 'This year' ? date.slice(0, 4) : period === 'This month' ? date.slice(0, 7) : ''
  const data = rows.filter(
    (r) =>
      r.data.currency === active &&
      (r.data.payment === 'Confirmed' ? r.data.paid : r.data.date).startsWith(prefix),
  )
  const confirmed = data.filter((r) => r.data.payment === 'Confirmed')
  const total = (status: string) => money(totals(data, status)[active] ?? 0, active)
  function breakdown(label: string, key: (e: Entry) => string) {
    const keys = [...new Set(confirmed.map(key))]
    return (
      <section className="card">
        <div className="card-head">
          <h2>{label}</h2>
        </div>
        {keys.map((k) => (
          <div className="line" key={k}>
            <span className="grow">{k}</span>
            <b>
              {money(
                confirmed.filter((r) => key(r) === k).reduce((sum, r) => sum + value(r), 0),
                active,
              )}
            </b>
          </div>
        ))}
        {!keys.length && <Empty>No confirmed rewards for this period.</Empty>}
      </section>
    )
  }
  return (
    <>
      <Heading title="Earnings">
        <button className="btn" onClick={() => output('earnings.csv', csv(rows, records))}>
          <Download />
          Export CSV
        </button>
      </Heading>
      <div className="tools">
        {selector}
        <Select
          name="Period"
          value={period}
          choices={['All time', 'This year', 'This month']}
          onChange={choose}
        />
      </div>
      <div className="grid-two">
        {['Confirmed', 'Pending'].map((status) => (
          <section className="card metric" key={status}>
            <span>{status} rewards</span>
            <b>{total(status)}</b>
          </section>
        ))}
      </div>
      <section className="card">
        <div className="card-head">
          <h2>Confirmed by month · {active}</h2>
        </div>
        <Timeline rows={rows} active={active} count={12} />
      </section>
      <div className="grid-two">
        {breakdown(
          'By platform',
          (r) => records.find((p) => p.id === r.data.program)?.data.platform ?? 'Custom',
        )}
        {breakdown('By program', (r) => nameOf(records, r.data.program))}
      </div>
      <section className="card">
        <div className="card-head">
          <h2>Rewards</h2>
        </div>
        {data.map((r) => (
          <button key={r.id} className="line" onClick={() => edit(r)}>
            <div className="grow">
              <b>{r.title}</b>
              <small>{day(r.data.payment === 'Confirmed' ? r.data.paid : r.data.date)}</small>
            </div>
            <Badge value={r.data.payment} />
            <b>{money(value(r), active)}</b>
            <ArrowUpRight />
          </button>
        ))}
        {!data.length && <Empty>Add a pending or confirmed reward to a finding.</Empty>}
      </section>
    </>
  )
}

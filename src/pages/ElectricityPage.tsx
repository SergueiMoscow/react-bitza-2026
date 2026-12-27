import { useEffect, useState } from 'react'
import axios from 'axios'
import { apiClient } from '../api/client'
import type {
  ConsumptionResponse, LatestReading, ChargesResponse, ElectricityTariff, ElectricityFreeLimit,
} from '../types/electricity'
import { daysAgo, today, currentMonth } from '../types/electricity'

function isToday(dateStr: string | null): boolean {
  return dateStr === today()
}

type EditState = { shortname: string; kwt_count: string; date: string }

function apiErrorText(e: unknown, fallback: string): string {
  if (axios.isAxiosError(e) && e.response?.data && typeof e.response.data === 'object') {
    const data = e.response.data as Record<string, unknown>
    const messages = Object.values(data).flatMap((v) => (Array.isArray(v) ? v : [v])).filter(Boolean)
    if (messages.length) return messages.join(' ')
  }
  return fallback
}

function ReadingsTab() {
  const [readings, setReadings] = useState<LatestReading[] | null>(null)
  const [inputs, setInputs] = useState<Record<string, string>>({})
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)
  // Исправление последнего показания комнаты (если при вводе ошиблись)
  const [editing, setEditing] = useState<EditState | null>(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [editSaving, setEditSaving] = useState(false)

  const load = () =>
    apiClient
      .get<LatestReading[]>('/api/electricity/latest/')
      .then((res) => setReadings(res.data.sort((a, b) => a.shortname.localeCompare(b.shortname))))
      .catch(() => setError('Не удалось загрузить показания'))

  useEffect(() => {
    load()
  }, [])

  const setInput = (shortname: string, value: string) =>
    setInputs((v) => ({ ...v, [shortname]: value }))

  const handleSave = async () => {
    const payload = Object.entries(inputs)
      .filter(([, v]) => v !== '')
      .map(([room, kwt_count]) => ({ room, kwt_count }))
    if (payload.length === 0) return
    setSaving(true)
    setError(null)
    setSavedMsg(null)
    try {
      await apiClient.post('/api/electricity/add/', payload)
      setSavedMsg(`Сохранено показаний: ${payload.length}`)
      setInputs({})
      load()
    } catch {
      setError('Не удалось сохранить показания — проверьте значения')
    } finally {
      setSaving(false)
    }
  }

  const startEdit = (r: LatestReading) => {
    if (!r.date) return
    setEditing({ shortname: r.shortname, kwt_count: r.kwt_count, date: r.date })
    setEditError(null)
    setSavedMsg(null)
  }

  const handleEditSave = async () => {
    if (!editing || editing.kwt_count === '') return
    setEditSaving(true)
    setEditError(null)
    try {
      await apiClient.patch(`/api/electricity/latest/${encodeURIComponent(editing.shortname)}/`, {
        kwt_count: editing.kwt_count,
        date: editing.date,
      })
      setSavedMsg(`Показание комнаты ${editing.shortname} исправлено`)
      setEditing(null)
      load()
    } catch (e) {
      setEditError(apiErrorText(e, 'Не удалось исправить показание'))
    } finally {
      setEditSaving(false)
    }
  }

  if (error) return <p className="error">{error}</p>
  if (readings === null) return <p>Загрузка…</p>
  if (readings.length === 0) return <p>Нет помещений со счётчиками.</p>

  return (
    <>
      {savedMsg && <p className="hint-text">{savedMsg}</p>}
      {editError && <p className="error">{editError}</p>}
      <div className="summary-table-wrap">
        <table className="summary-table">
          <thead>
            <tr>
              <th>Комната</th>
              <th>Последние показания</th>
              <th>Дата</th>
              <th>Новые показания</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {readings.map((r) => {
              const isEditing = editing?.shortname === r.shortname
              return (
                <tr key={r.shortname} className={isToday(r.date) ? 'room_no_debt' : undefined}>
                  <td className="room-name">{r.shortname}</td>
                  <td>
                    {isEditing ? (
                      <input
                        type="number"
                        step="0.1"
                        value={editing.kwt_count}
                        onChange={(e) => setEditing({ ...editing, kwt_count: e.target.value })}
                        style={{ width: '110px' }}
                        autoFocus
                      />
                    ) : (
                      r.kwt_count
                    )}
                  </td>
                  <td>
                    {isEditing ? (
                      <input
                        type="date"
                        value={editing.date}
                        max={today()}
                        onChange={(e) => setEditing({ ...editing, date: e.target.value })}
                      />
                    ) : (
                      <>
                        {r.date ?? '—'}
                        {isToday(r.date) && ' (сегодня)'}
                      </>
                    )}
                  </td>
                  <td>
                    <input
                      type="number"
                      step="0.1"
                      placeholder={r.kwt_count}
                      value={inputs[r.shortname] ?? ''}
                      onChange={(e) => setInput(r.shortname, e.target.value)}
                      style={{ width: '110px' }}
                      disabled={isEditing}
                    />
                  </td>
                  <td className="reading-edit-actions">
                    {isEditing ? (
                      <>
                        <button
                          type="button"
                          onClick={handleEditSave}
                          disabled={editSaving || editing.kwt_count === ''}
                        >
                          {editSaving ? '…' : 'Сохранить'}
                        </button>
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => setEditing(null)}
                          disabled={editSaving}
                        >
                          Отмена
                        </button>
                      </>
                    ) : (
                      r.date && (
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => startEdit(r)}
                          disabled={editing !== null}
                          title="Исправить последнее показание"
                        >
                          Исправить
                        </button>
                      )
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="form-actions" style={{ justifyContent: 'flex-start', marginTop: '1rem' }}>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || Object.values(inputs).every((v) => v === '')}
        >
          {saving ? 'Сохраняем…' : 'Сохранить показания'}
        </button>
      </div>
    </>
  )
}

function ConsumptionTab() {
  const [dateBegin, setDateBegin] = useState(daysAgo(30))
  const [dateEnd, setDateEnd] = useState(today())
  const [data, setData] = useState<ConsumptionResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  const load = () => {
    setLoading(true)
    setError(null)
    apiClient
      .get<ConsumptionResponse>('/api/electricity/consumption/', {
        params: { date_begin: dateBegin, date_end: dateEnd },
      })
      .then((res) => setData(res.data))
      .catch(() => setError('Не удалось загрузить потребление'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  return (
    <>
      <div className="page-toolbar">
        <label className="field-narrow">
          С
          <input type="date" value={dateBegin} onChange={(e) => setDateBegin(e.target.value)} />
        </label>
        <label className="field-narrow">
          По
          <input type="date" value={dateEnd} onChange={(e) => setDateEnd(e.target.value)} />
        </label>
        <button onClick={load} disabled={loading}>
          {loading ? 'Считаем…' : 'Показать'}
        </button>
      </div>

      {error && <p className="error">{error}</p>}

      {data && (
        <div className="bar-chart">
          {data.results.length === 0 && <p>Нет данных за этот период.</p>}
          {data.results.length > 0 &&
            (() => {
              const sorted = [...data.results].sort((a, b) => b.consumption - a.consumption)
              const max = Math.max(...sorted.map((r) => r.consumption), 1)
              return sorted.map((r) => (
                <div className="bar-chart-row" key={r.room}>
                  <div className="bar-chart-label">{r.room}</div>
                  <div className="bar-chart-track">
                    <div
                      className="bar-chart-fill"
                      style={{ width: `${Math.max((r.consumption / max) * 100, 2)}%`, background: r.color }}
                    />
                  </div>
                  <div className="bar-chart-value">
                    {r.consumption.toFixed(1)} <span className="bar-chart-value-room">{r.room}</span>
                  </div>
                </div>
              ))
            })()}
        </div>
      )}
    </>
  )
}

function ChargesTab() {
  const [month, setMonth] = useState(currentMonth())
  const [data, setData] = useState<ChargesResponse | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [paying, setPaying] = useState<string | null>(null)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)

  const load = (m: string) => {
    setLoading(true)
    setError(null)
    apiClient
      .get<ChargesResponse>('/api/electricity/charges/', { params: { month: m } })
      .then((res) => setData(res.data))
      .catch(() => setError('Не удалось загрузить начисления'))
      .finally(() => setLoading(false))
  }

  useEffect(() => load(month), [])

  const handlePay = async (contract: string, room: string, amount: number) => {
    if (!window.confirm(`Внести оплату за электричество: ${room}, ${amount} руб?`)) return
    setPaying(contract)
    setError(null)
    setSavedMsg(null)
    try {
      await apiClient.post('/api/electricity/charges/pay/', { contract, month }, {
        headers: { 'Content-Type': 'application/json' },
      })
      setSavedMsg(`Оплата по комнате ${room} внесена`)
      load(month)
    } catch (e) {
      setError(apiErrorText(e, 'Не удалось внести оплату'))
    } finally {
      setPaying(null)
    }
  }

  return (
    <>
      <div className="page-toolbar">
        <label className="field-narrow">
          Месяц
          <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />
        </label>
        <button onClick={() => load(month)} disabled={loading}>
          {loading ? 'Считаем…' : 'Показать'}
        </button>
      </div>

      {savedMsg && <p className="hint-text">{savedMsg}</p>}
      {error && <p className="error">{error}</p>}
      {data && data.results.length === 0 && <p>Нет договоров с лимитом электричества за этот месяц.</p>}

      {data && data.results.length > 0 && (
        <div className="summary-table-wrap">
          <table className="summary-table">
            <thead>
              <tr>
                <th>Комната</th>
                <th>Клиент</th>
                <th>Период</th>
                <th>Расход, кВт·ч</th>
                <th>Лимит</th>
                <th>Тариф</th>
                <th>Сумма, руб</th>
                <th>Оплата</th>
              </tr>
            </thead>
            <tbody>
              {data.results.map((c) => (
                <tr key={c.contract}>
                  <td className="room-name">{c.room}</td>
                  <td>{c.contact_name || '—'}</td>
                  <td>{c.date_begin} — {c.date_end}</td>
                  <td>{c.consumption.toFixed(1)}</td>
                  <td>{c.limit}</td>
                  <td>{c.tariff_price !== null ? Number(c.tariff_price).toFixed(2) : 'не задан'}</td>
                  <td>{c.amount === null ? '—' : c.amount.toLocaleString('ru-RU')}</td>
                  <td>
                    {c.paid ? (
                      <span className="status-badge room_no_debt">Оплачено</span>
                    ) : c.amount ? (
                      <button
                        onClick={() => handlePay(c.contract, c.room, c.amount!)}
                        disabled={paying === c.contract}
                      >
                        {paying === c.contract ? 'Вносим…' : 'Внести оплату'}
                      </button>
                    ) : (
                      <span className="hint-text">{c.amount === 0 ? 'В пределах лимита' : 'Нет тарифа'}</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

function TariffsTab() {
  const [tariffs, setTariffs] = useState<ElectricityTariff[] | null>(null)
  const [limits, setLimits] = useState<ElectricityFreeLimit[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tariffDate, setTariffDate] = useState(today())
  const [tariffPrice, setTariffPrice] = useState('')
  const [limitDate, setLimitDate] = useState(today())
  const [limitWith, setLimitWith] = useState('')
  const [limitWithout, setLimitWithout] = useState('')
  const [saving, setSaving] = useState(false)

  const load = () => {
    apiClient.get<ElectricityTariff[]>('/api/electricity/tariffs/')
      .then((res) => setTariffs(res.data))
      .catch(() => setError('Не удалось загрузить тарифы'))
    apiClient.get<ElectricityFreeLimit[]>('/api/electricity/limits/')
      .then((res) => setLimits(res.data))
      .catch(() => setError('Не удалось загрузить лимиты'))
  }

  useEffect(load, [])

  const addTariff = async () => {
    if (!tariffDate || tariffPrice === '') return
    setSaving(true)
    setError(null)
    try {
      await apiClient.post('/api/electricity/tariffs/', { date_begin: tariffDate, price: tariffPrice })
      setTariffPrice('')
      load()
    } catch (e) {
      setError(apiErrorText(e, 'Не удалось добавить тариф'))
    } finally {
      setSaving(false)
    }
  }

  const addLimit = async () => {
    if (!limitDate || limitWith === '' || limitWithout === '') return
    setSaving(true)
    setError(null)
    try {
      await apiClient.post('/api/electricity/limits/', {
        date_begin: limitDate,
        limit_with_washing_machine: Number(limitWith),
        limit_without_washing_machine: Number(limitWithout),
      })
      setLimitWith('')
      setLimitWithout('')
      load()
    } catch (e) {
      setError(apiErrorText(e, 'Не удалось добавить лимит'))
    } finally {
      setSaving(false)
    }
  }

  const removeTariff = async (id: number) => {
    if (!window.confirm('Удалить тариф?')) return
    try {
      await apiClient.delete(`/api/electricity/tariffs/${id}/`)
      load()
    } catch {
      setError('Не удалось удалить тариф')
    }
  }

  const removeLimit = async (id: number) => {
    if (!window.confirm('Удалить запись лимитов?')) return
    try {
      await apiClient.delete(`/api/electricity/limits/${id}/`)
      load()
    } catch {
      setError('Не удалось удалить запись лимитов')
    }
  }

  return (
    <>
      {error && <p className="error">{error}</p>}

      <div className="payment-form-title">Тарифы (руб за 1 кВт·ч)</div>
      <div className="page-toolbar">
        <label className="field-narrow">
          Дата начала
          <input type="date" value={tariffDate} onChange={(e) => setTariffDate(e.target.value)} />
        </label>
        <label className="field-narrow">
          Цена
          <input type="number" step="0.01" min="0" value={tariffPrice} onChange={(e) => setTariffPrice(e.target.value)} />
        </label>
        <button onClick={addTariff} disabled={saving || tariffPrice === ''}>Добавить</button>
      </div>
      {tariffs === null ? <p>Загрузка…</p> : (
        <div className="summary-table-wrap">
          <table className="summary-table">
            <thead>
              <tr><th>Дата начала</th><th>Цена, руб/кВт·ч</th><th></th></tr>
            </thead>
            <tbody>
              {tariffs.map((t) => (
                <tr key={t.id}>
                  <td>{t.date_begin}</td>
                  <td>{t.price}</td>
                  <td>
                    <button className="button-secondary" onClick={() => removeTariff(t.id)}>Удалить</button>
                  </td>
                </tr>
              ))}
              {tariffs.length === 0 && <tr><td colSpan={3}>Тарифы не заданы.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <div className="payment-form-title" style={{ marginTop: '1.5rem' }}>Бесплатные лимиты (кВт·ч в месяц)</div>
      <div className="page-toolbar">
        <label className="field-narrow">
          Дата начала
          <input type="date" value={limitDate} onChange={(e) => setLimitDate(e.target.value)} />
        </label>
        <label className="field-narrow">
          С машинкой
          <input type="number" min="0" value={limitWith} onChange={(e) => setLimitWith(e.target.value)} />
        </label>
        <label className="field-narrow">
          Без машинки
          <input type="number" min="0" value={limitWithout} onChange={(e) => setLimitWithout(e.target.value)} />
        </label>
        <button onClick={addLimit} disabled={saving || limitWith === '' || limitWithout === ''}>Добавить</button>
      </div>
      {limits === null ? <p>Загрузка…</p> : (
        <div className="summary-table-wrap">
          <table className="summary-table">
            <thead>
              <tr><th>Дата начала</th><th>С машинкой</th><th>Без машинки</th><th></th></tr>
            </thead>
            <tbody>
              {limits.map((l) => (
                <tr key={l.id}>
                  <td>{l.date_begin}</td>
                  <td>{l.limit_with_washing_machine}</td>
                  <td>{l.limit_without_washing_machine}</td>
                  <td>
                    <button className="button-secondary" onClick={() => removeLimit(l.id)}>Удалить</button>
                  </td>
                </tr>
              ))}
              {limits.length === 0 && <tr><td colSpan={4}>Лимиты не заданы.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

export function ElectricityPage() {
  const [tab, setTab] = useState<'readings' | 'consumption' | 'charges' | 'tariffs'>('readings')

  return (
    <div className="page">
      <div className="tabs">
        <button className={tab === 'readings' ? 'active' : ''} onClick={() => setTab('readings')}>
          Показания
        </button>
        <button className={tab === 'consumption' ? 'active' : ''} onClick={() => setTab('consumption')}>
          Потребление
        </button>
        <button className={tab === 'charges' ? 'active' : ''} onClick={() => setTab('charges')}>
          Оплата
        </button>
        <button className={tab === 'tariffs' ? 'active' : ''} onClick={() => setTab('tariffs')}>
          Тарифы
        </button>
      </div>

      {tab === 'readings' && <ReadingsTab />}
      {tab === 'consumption' && <ConsumptionTab />}
      {tab === 'charges' && <ChargesTab />}
      {tab === 'tariffs' && <TariffsTab />}
    </div>
  )
}

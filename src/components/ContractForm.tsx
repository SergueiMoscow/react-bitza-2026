import { useEffect, useState, type FormEvent } from 'react'
import { apiClient } from '../api/client'
import type { Room } from '../types/room'
import { addDays, diffDays, DEFAULT_CONTRACT_DURATION_DAYS, type Contract, type ContractFormOption } from '../types/contract'
import type { ElectricityFreeLimit, ElectricityTariff } from '../types/electricity'
import { ContactPicker } from './ContactPicker'

const today = () => new Date().toISOString().slice(0, 10)

type ContractFormProps = {
  initialValues: Contract | null
  rooms: Room[]
  onSubmit: (payload: Record<string, unknown>) => Promise<void>
  onCancel: () => void
}

export function ContractForm({ initialValues, rooms, onSubmit, onCancel }: ContractFormProps) {
  const isNew = initialValues === null

  const [dateBegin, setDateBegin] = useState(initialValues?.date_begin ?? today())
  const [dateEnd, setDateEnd] = useState(
    initialValues?.date_end ?? addDays(today(), DEFAULT_CONTRACT_DURATION_DAYS),
  )
  const [durationDays, setDurationDays] = useState(
    initialValues ? diffDays(initialValues.date_begin, initialValues.date_end) : DEFAULT_CONTRACT_DURATION_DAYS,
  )
  const [room, setRoom] = useState(initialValues?.room ?? rooms[0]?.shortname ?? '')
  const [payDay, setPayDay] = useState(initialValues?.pay_day ?? new Date().getDate())
  const [price, setPrice] = useState(initialValues?.price ?? 0)
  const [deposit, setDeposit] = useState(initialValues?.deposit ?? 0)
  const [discount, setDiscount] = useState(initialValues?.discount ?? 0)
  const [contact, setContact] = useState<number | null>(initialValues?.contact ?? null)
  const [contactName, setContactName] = useState<string | null>(initialValues?.contact_name ?? null)
  const [contractStatus, setContractStatus] = useState<'A' | 'B'>(initialValues?.status ?? 'A')
  const [closeDate, setCloseDate] = useState(initialValues?.close_date ?? today())
  const [form, setForm] = useState<string | null>(initialValues?.form ?? null)
  const [formOptions, setFormOptions] = useState<ContractFormOption[]>([])
  const [freeKwtLimit, setFreeKwtLimit] = useState<number | null>(initialValues?.free_kwt_limit ?? null)
  const [currentLimits, setCurrentLimits] = useState<ElectricityFreeLimit | null>(null)
  const [kwtPrice, setKwtPrice] = useState<string | null>(initialValues?.kwt_price ?? null)

  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    apiClient
      .get<ContractFormOption[]>('/api/rent/contract-forms/')
      .then((res) => {
        setFormOptions(res.data)
        if (isNew) setForm((f) => f ?? res.data[0]?.name ?? null)
      })
      .catch(() => setError('Не удалось загрузить бланки договоров'))
    apiClient
      .get<ElectricityFreeLimit[]>('/api/electricity/limits/')
      .then((res) => {
        const effective = res.data.find((l) => l.date_begin <= today()) ?? res.data[res.data.length - 1] ?? null
        setCurrentLimits(effective)
        if (isNew) {
          const selectedRoom = rooms.find((r) => r.shortname === room)
          if (effective && selectedRoom) {
            setFreeKwtLimit(
              selectedRoom.has_washing_machine
                ? effective.limit_with_washing_machine
                : effective.limit_without_washing_machine,
            )
          }
        }
      })
      .catch(() => {})
    apiClient
      .get<ElectricityTariff[]>('/api/electricity/tariffs/')
      .then((res) => {
        if (isNew) {
          const effective = res.data.find((t) => t.date_begin <= today()) ?? res.data[res.data.length - 1] ?? null
          if (effective) setKwtPrice(effective.price)
        }
      })
      .catch(() => {})
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const onRoomChange = (shortname: string) => {
    setRoom(shortname)
    if (isNew && currentLimits) {
      const room = rooms.find((r) => r.shortname === shortname)
      if (room) {
        setFreeKwtLimit(
          room.has_washing_machine
            ? currentLimits.limit_with_washing_machine
            : currentLimits.limit_without_washing_machine,
        )
      }
    }
  }

  const onDateBeginChange = (value: string) => {
    setDateBegin(value)
    setDateEnd(addDays(value, durationDays))
  }

  const onDurationChange = (value: number) => {
    setDurationDays(value)
    setDateEnd(addDays(dateBegin, value))
  }

  const onDateEndChange = (value: string) => {
    setDateEnd(value)
    setDurationDays(diffDays(dateBegin, value))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setSaving(true)
    try {
      const payload: Record<string, unknown> = {
        date_begin: dateBegin,
        date_end: dateEnd,
        room,
        pay_day: payDay,
        price,
        deposit,
        discount,
        contact,
        form,
        free_kwt_limit: freeKwtLimit,
        kwt_price: kwtPrice,
      }
      if (!isNew) {
        payload.status = contractStatus
        payload.close_date = contractStatus === 'B' ? closeDate : null
      }
      await onSubmit(payload)
    } catch {
      setError('Не удалось сохранить договор — проверьте поля')
    } finally {
      setSaving(false)
    }
  }

  return (
    <form className="contact-form" onSubmit={handleSubmit}>
      {!isNew && (
        <p className="hint-text">
          № {initialValues!.number}
        </p>
      )}

      <label>
        Клиент
        <ContactPicker
          value={contact}
          valueLabel={contactName}
          onChange={(id, label) => {
            setContact(id)
            setContactName(label)
          }}
        />
      </label>

      <div className="form-row">
        <label>
          Помещение
          <select value={room} onChange={(e) => onRoomChange(e.target.value)} disabled={!isNew} required>
            {rooms.map((r) => (
              <option key={r.shortname} value={r.shortname}>
                {r.shortname}
              </option>
            ))}
          </select>
        </label>
        <label className="field-narrow">
          День оплаты
          <input
            type="number"
            min={1}
            max={30}
            value={payDay}
            onChange={(e) => setPayDay(Number(e.target.value))}
          />
        </label>
      </div>

      <div className="form-row">
        <label>
          Дата заезда
          <input type="date" value={dateBegin} onChange={(e) => onDateBeginChange(e.target.value)} />
        </label>
        <label className="field-narrow">
          Дней
          <input
            type="number"
            value={durationDays}
            onChange={(e) => onDurationChange(Number(e.target.value))}
          />
        </label>
        <label>
          Дата окончания
          <input type="date" value={dateEnd} onChange={(e) => onDateEndChange(e.target.value)} />
        </label>
      </div>

      <div className="form-row">
        <label>
          Цена
          <input type="number" value={price} onChange={(e) => setPrice(Number(e.target.value))} />
        </label>
        <label>
          Депозит
          <input type="number" value={deposit} onChange={(e) => setDeposit(Number(e.target.value))} />
        </label>
        <label>
          Скидка
          <input type="number" value={discount} onChange={(e) => setDiscount(Number(e.target.value))} />
        </label>
      </div>

      <div className="form-row">
        <label>
          Бланк договора
          <select value={form ?? ''} onChange={(e) => setForm(e.target.value || null)}>
            <option value="">—</option>
            {form && !formOptions.some((f) => f.name === form) && (
              <option value={form}>{form}</option>
            )}
            {formOptions.map((f) => (
              <option key={f.name} value={f.name}>
                {f.name} — {f.description}
              </option>
            ))}
          </select>
        </label>
        <label className="field-narrow">
          Лимит кВт·ч/мес
          <input
            type="number"
            min={0}
            value={freeKwtLimit ?? ''}
            onChange={(e) => setFreeKwtLimit(e.target.value === '' ? null : Number(e.target.value))}
            title="Бесплатный лимит электричества; пусто — пункт не применяется"
          />
        </label>
        <label className="field-narrow">
          Тариф, руб/кВт·ч
          <input
            type="number"
            step="0.01"
            min={0}
            value={kwtPrice ?? ''}
            onChange={(e) => setKwtPrice(e.target.value === '' ? null : e.target.value)}
            title="Тариф на момент заключения договора — фиксируется в бланке"
          />
        </label>
      </div>

      {!isNew && (
        <div className="form-row">
          <label className="field-narrow">
            Статус
            <select value={contractStatus} onChange={(e) => setContractStatus(e.target.value as 'A' | 'B')}>
              <option value="A">Активный</option>
              <option value="B">Закрыт</option>
            </select>
          </label>
          {contractStatus === 'B' && (
            <label>
              Дата закрытия
              <input type="date" value={closeDate ?? ''} onChange={(e) => setCloseDate(e.target.value)} />
            </label>
          )}
        </div>
      )}

      {error && <p className="error">{error}</p>}

      <div className="form-actions">
        <button type="button" className="button-secondary" onClick={onCancel}>
          Отмена
        </button>
        <button type="submit" disabled={saving}>
          {saving ? 'Сохраняем…' : 'Сохранить'}
        </button>
      </div>
    </form>
  )
}

export type LatestReading = {
  shortname: string
  name: string
  date: string | null
  kwt_count: string
}

export type RoomConsumption = {
  room: string
  consumption: number
  color: string
}

export type ConsumptionResponse = {
  date_begin: string
  date_end: string
  results: RoomConsumption[]
}

export const today = () => new Date().toISOString().slice(0, 10)

export function daysAgo(days: number): string {
  const d = new Date()
  d.setDate(d.getDate() - days)
  return d.toISOString().slice(0, 10)
}

export type ElectricityTariff = {
  id: number
  date_begin: string
  price: string
}

export type ElectricityFreeLimit = {
  id: number
  date_begin: string
  limit_with_washing_machine: number
  limit_without_washing_machine: number
}

export type MonthCharge = {
  room: string
  contract: string
  date_begin: string
  date_end: string
  consumption: number
  limit: number
  tariff_price: number | null
  amount: number | null
  paid: boolean
  paid_amount: number
  contact_name: string | null
}

export type ChargesResponse = {
  month: string
  results: MonthCharge[]
}

export const currentMonth = () => today().slice(0, 7)

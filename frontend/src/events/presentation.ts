import { CalendarDays, Drama, Mic, Music2, Trophy } from 'lucide-react'

const eventTime = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  timeZoneName: 'short',
})

export function formatEventTime(value: string) {
  return eventTime.format(new Date(value))
}

export function formatTotal(price: string, tickets = 1) {
  const [whole, fraction = ''] = price.split('.')
  const cents =
    (BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'))) * BigInt(tickets)
  return `${cents / 100n}.${String(cents % 100n).padStart(2, '0')}`
}

export function seatLabel(seats: number) {
  return `${seats} ${seats === 1 ? 'seat' : 'seats'} available`
}

export function categoryTreatment(category: string) {
  switch (category.trim().toLowerCase()) {
    case 'concert':
    case 'concerts':
    case 'music':
      return { Icon: Music2, tone: 'bg-[#eeeaff] text-[#483695]' }
    case 'conference':
    case 'conferences':
      return { Icon: Mic, tone: 'bg-[#e8f0ff] text-[#234e93]' }
    case 'sport':
    case 'sports':
      return { Icon: Trophy, tone: 'bg-[#e7f4ed] text-[#216049]' }
    case 'theatre':
    case 'theater':
      return { Icon: Drama, tone: 'bg-[#fff0e3] text-[#8b481e]' }
    default:
      return { Icon: CalendarDays, tone: 'bg-slate-100 text-slate-700' }
  }
}

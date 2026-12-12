import { CircleCheck, CircleMinus } from 'lucide-react'
import type { BookingStatus } from '../api/types'

const styles = {
  confirmed: {
    label: 'Confirmed',
    icon: CircleCheck,
    color: 'bg-emerald-50 text-emerald-800',
  },
  cancelled: {
    label: 'Cancelled',
    icon: CircleMinus,
    color: 'bg-slate-100 text-slate-700',
  },
} as const

export function StatusBadge({ status }: { status: BookingStatus }) {
  const { label, icon: Icon, color } = styles[status]
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}
    >
      <Icon size={14} aria-hidden="true" />
      {label}
    </span>
  )
}

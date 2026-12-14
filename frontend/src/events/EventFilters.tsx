import { SlidersHorizontal } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import type { EventSearchParams } from '../api/types'
import { Button } from '../components/Button'
import { FormInput } from '../components/FormInput'

type FilterKey = keyof EventSearchParams
type Values = Record<FilterKey, string>
type Errors = Partial<Record<FilterKey, string>>

const initial: Values = {
  name: '',
  venue: '',
  category: '',
  start_date: '',
  end_date: '',
  min_price: '',
  max_price: '',
}

const textFields = [
  { key: 'name', label: 'Event name', placeholder: 'e.g. Jazz' },
  { key: 'venue', label: 'Venue', placeholder: 'e.g. Town Hall' },
  { key: 'category', label: 'Category', placeholder: 'e.g. Concert' },
] as const

const rangeFields = [
  { key: 'start_date', label: 'Start date', type: 'date' },
  { key: 'end_date', label: 'End date', type: 'date' },
  { key: 'min_price', label: 'Minimum price', type: 'text' },
  { key: 'max_price', label: 'Maximum price', type: 'text' },
] as const

const decimalPattern = /^(?:\d+(?:\.\d*)?|\.\d+)$/
const datePattern = /^\d{4}-\d{2}-\d{2}$/

function exceeds(left: string, right: string) {
  const [leftWhole, leftFraction = ''] = left.split('.')
  const [rightWhole, rightFraction = ''] = right.split('.')
  const places = Math.max(leftFraction.length, rightFraction.length)
  return (
    BigInt(leftWhole + leftFraction.padEnd(places, '0')) >
    BigInt(rightWhole + rightFraction.padEnd(places, '0'))
  )
}

export function EventFilters({
  onApply,
}: {
  onApply: (filters: EventSearchParams) => void
}) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState<Errors>({})

  function change(key: FilterKey, value: string) {
    setValues((current) => ({ ...current, [key]: value }))
    setErrors({})
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const start = values.start_date
    const end = values.end_date
    const min = values.min_price.trim()
    const max = values.max_price.trim()
    const invalid: Errors = {}
    if (start && !datePattern.test(start))
      invalid.start_date = 'Enter a valid start date.'
    if (end && !datePattern.test(end))
      invalid.end_date = 'Enter a valid end date.'
    if (!invalid.start_date && !invalid.end_date && start && end && start > end)
      invalid.end_date = 'End date must be on or after the start date.'
    if (min && !decimalPattern.test(min))
      invalid.min_price = 'Enter a non-negative amount.'
    if (max && !decimalPattern.test(max))
      invalid.max_price = 'Enter a non-negative amount.'
    if (
      !invalid.min_price &&
      !invalid.max_price &&
      min &&
      max &&
      exceeds(min, max)
    )
      invalid.max_price = 'Maximum price must be at least the minimum price.'
    setErrors(invalid)
    if (Object.keys(invalid).length) return

    const nonempty = Object.entries(values)
      .map(([key, value]) => [key, value.trim()])
      .filter(([, value]) => value)
    onApply(Object.fromEntries(nonempty))
  }

  function clear() {
    setValues(initial)
    setErrors({})
    onApply({})
  }

  return (
    <form
      noValidate
      onSubmit={apply}
      aria-labelledby="filter-title"
      className="catalogue-panel"
    >
      <div className="mb-5 flex items-center gap-2.5">
        <SlidersHorizontal
          size={19}
          className="text-primary"
          aria-hidden="true"
        />
        <h2 id="filter-title" className="text-lg font-extrabold tracking-tight">
          Search and filter
        </h2>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        {textFields.map(({ key, label, placeholder }) => (
          <FormInput
            key={key}
            label={label}
            name={key}
            type="search"
            placeholder={placeholder}
            value={values[key]}
            onChange={(event) => change(key, event.target.value)}
          />
        ))}
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {rangeFields.map(({ key, label, type }) => (
          <FormInput
            key={key}
            label={label}
            name={key}
            type={type}
            className="min-w-0"
            inputMode={type === 'text' ? 'decimal' : undefined}
            value={values[key]}
            onChange={(event) => change(key, event.target.value)}
            error={errors[key]}
          />
        ))}
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
        <p className="text-sm text-muted">
          Date filters use UTC. Event times are shown in your local time.
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={clear}>
            Clear filters
          </Button>
          <Button type="submit">Apply filters</Button>
        </div>
      </div>
    </form>
  )
}

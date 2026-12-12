import { useId, type ComponentProps } from 'react'

interface FormInputProps extends ComponentProps<'input'> {
  label: string
  hint?: string
  error?: string
}

export function FormInput({
  id,
  label,
  hint,
  error,
  className = '',
  'aria-describedby': description,
  'aria-invalid': invalid,
  ...props
}: FormInputProps) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const hintId = hint ? `${inputId}-hint` : undefined
  const errorId = error ? `${inputId}-error` : undefined

  return (
    <div className="grid gap-1.5">
      <label htmlFor={inputId} className="text-sm font-semibold">
        {label}
      </label>
      <input
        {...props}
        id={inputId}
        className={`form-input ${className}`}
        aria-describedby={
          [description, hintId, errorId].filter(Boolean).join(' ') || undefined
        }
        aria-invalid={error ? true : invalid}
      />
      {hint && (
        <p className="text-sm text-muted" id={hintId}>
          {hint}
        </p>
      )}
      {error && (
        <p className="text-sm text-danger" id={errorId}>
          {error}
        </p>
      )}
    </div>
  )
}

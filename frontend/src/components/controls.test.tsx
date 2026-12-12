import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test, vi } from 'vitest'
import { Button } from './Button'
import { FormInput } from './FormInput'

test('buttons default to a safe type and support keyboard activation', async () => {
  const activate = vi.fn()
  render(<Button onClick={activate}>Continue</Button>)
  const button = screen.getByRole('button', { name: 'Continue' })
  expect(button).toHaveAttribute('type', 'button')

  const user = userEvent.setup()
  await user.tab()
  expect(button).toHaveFocus()
  await user.keyboard('{Enter}')
  expect(activate).toHaveBeenCalledOnce()
})

test('pending buttons expose busy state and cannot be activated twice', async () => {
  const activate = vi.fn()
  render(
    <Button loading onClick={activate}>
      Save event
    </Button>,
  )
  const button = screen.getByRole('button', { name: 'Save event' })
  expect(button).toBeDisabled()
  expect(button).toHaveAttribute('aria-busy', 'true')
  await userEvent.setup().click(button)
  expect(activate).not.toHaveBeenCalled()
})

test('form inputs associate labels, hints and validation errors', () => {
  const { rerender } = render(
    <FormInput
      label="Email address"
      name="email"
      type="email"
      hint="Use a work address."
    />,
  )
  const input = screen.getByRole('textbox', { name: 'Email address' })
  expect(input).toHaveAccessibleDescription('Use a work address.')
  expect(input).not.toHaveAttribute('aria-invalid', 'true')

  rerender(
    <FormInput
      label="Email address"
      name="email"
      type="email"
      hint="Use a work address."
      error="Enter a valid address."
    />,
  )
  expect(input).toHaveAttribute('aria-invalid', 'true')
  expect(input).toHaveAccessibleDescription(
    'Use a work address. Enter a valid address.',
  )
})

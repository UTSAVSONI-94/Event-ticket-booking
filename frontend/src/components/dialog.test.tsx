import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test } from 'vitest'
import { Dialog } from './Dialog'

test('dialog has a name, focuses its close button, and restores focus after escape', async () => {
  function Example() {
    const [open, setOpen] = useState(false)
    return (
      <>
        <button onClick={() => setOpen(true)}>Open details</button>
        <Dialog
          title="Event details"
          open={open}
          onClose={() => setOpen(false)}
        >
          <p>Doors open at seven.</p>
        </Dialog>
      </>
    )
  }

  render(<Example />)
  const trigger = screen.getByRole('button', { name: 'Open details' })
  await userEvent.setup().click(trigger)
  const dialog = screen.getByRole('dialog', { name: 'Event details' })
  expect(dialog).toHaveTextContent('Doors open at seven.')
  expect(screen.getByRole('button', { name: 'Close dialog' })).toHaveFocus()

  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(trigger).toHaveFocus()
})

import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'

function TestCounter() {
  const [count, setCount] = useState(0)

  return (
    <button onClick={() => setCount(count + 1)}>
      {count}
    </button>
  )
}

describe('Testing infrastructure', () => {
  it('runs unit assertions', () => {
    expect(2 + 2).toBe(4)
  })

  it('renders React components and handles user interactions', async () => {
    const user = userEvent.setup()

    render(<TestCounter />)

    const button = screen.getByRole('button', { name: '0' })

    expect(button).toBeInTheDocument()

    await user.click(button)

    expect(button).toHaveTextContent('1')
  })
})

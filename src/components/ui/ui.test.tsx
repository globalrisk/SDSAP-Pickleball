// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  AppLoadingScreen,
  Button,
  ButtonLink,
  Card,
  CardLink,
  FormField,
  IconButton,
  LoadingPanel,
  SectionHeader,
  SegmentedControl,
  StatusBadge,
  TextInput,
} from './index'

;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

let container: HTMLDivElement | null = null
let root: Root | null = null

afterEach(() => {
  if (root) {
    act(() => root!.unmount())
    root = null
  }
  container?.remove()
  container = null
})

function render(node: React.ReactNode) {
  container = document.createElement('div')
  document.body.appendChild(container)
  root = createRoot(container)
  act(() => {
    root!.render(<MemoryRouter>{node}</MemoryRouter>)
  })
  return container
}

describe('Dark Sports UI primitives', () => {
  it('renders Button variants with expected sizing, contrast classes, and loading state', () => {
    const el = render(
      <div>
        <Button variant="primary">Save</Button>
        <Button variant="secondary">Edit</Button>
        <Button variant="danger">Delete</Button>
        <Button variant="primary" loading loadingLabel="Saving...">Save</Button>
      </div>,
    )
    const buttons = Array.from(el.querySelectorAll('button'))
    expect(buttons[0].className).toContain('bg-ds-accent')
    expect(buttons[0].className).toContain('text-ds-accent-ink')
    expect(buttons[0].className).toContain('min-h-12')
    expect(buttons[1].className).toContain('bg-ds-secondary')
    expect(buttons[1].className).toContain('min-h-11')
    expect(buttons[2].className).toContain('border-[#F87171]')
    expect(buttons[3].disabled).toBe(true)
    expect(buttons[3].getAttribute('aria-busy')).toBe('true')
    expect(buttons[3].textContent).toContain('Saving...')
  })

  it('renders ButtonLink and IconButton with native semantics and accessible labels', () => {
    const el = render(
      <div>
        <ButtonLink to="/matches" variant="secondary" showArrow>View matches</ButtonLink>
        <IconButton aria-label="Settings">⚙</IconButton>
      </div>,
    )
    const link = el.querySelector('a')
    expect(link?.getAttribute('href')).toBe('/matches')
    expect(link?.textContent).toContain('View matches')
    const iconBtn = el.querySelector('button[aria-label="Settings"]')
    expect(iconBtn).not.toBeNull()
    expect(iconBtn?.className).toContain('size-11')
  })

  it('renders SegmentedControl in filter and tab modes with non-color indicator and keyboard support', () => {
    const onChange = vi.fn()
    const el = render(
      <SegmentedControl
        mode="tabs"
        ariaLabel="Views"
        value="a"
        onValueChange={onChange}
        options={[
          { value: 'a', label: 'Standings' },
          { value: 'b', label: 'Rankings' },
        ]}
      />,
    )
    const tabs = Array.from(el.querySelectorAll<HTMLButtonElement>('[role="tab"]'))
    expect(tabs[0].getAttribute('aria-selected')).toBe('true')
    expect(tabs[1].getAttribute('aria-selected')).toBe('false')
    expect(tabs[0].querySelector('[aria-hidden="true"]')).not.toBeNull()

    act(() => {
      tabs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
    })
    expect(onChange).toHaveBeenCalledWith('b')
  })

  it('wires FormField labels, help text, and errors to TextInput', () => {
    const el = render(
      <FormField label="Team name" helpText="Shown on standings" error="Required" required>
        {({ inputId, describedBy }) => (
          <TextInput id={inputId} aria-describedby={describedBy} invalid />
        )}
      </FormField>,
    )
    const label = el.querySelector('label')
    const input = el.querySelector('input')
    const alert = el.querySelector('[role="alert"]')
    expect(label?.getAttribute('for')).toBe(input?.id)
    expect(input?.getAttribute('aria-invalid')).toBe('true')
    expect(alert?.textContent).toBe('Required')
    expect(input?.getAttribute('aria-describedby')).toContain(alert?.id)
  })

  it('renders Card, CardLink, SectionHeader, and StatusBadge', () => {
    const el = render(
      <Card>
        <SectionHeader title="Matches" action={<StatusBadge tone="success">Completed</StatusBadge>} />
        <CardLink to="/standings">Open standings</CardLink>
      </Card>,
    )
    expect(el.querySelector('h2')?.textContent).toBe('Matches')
    expect(el.textContent).toContain('Completed')
    const cardLink = el.querySelector('a[href="/standings"]')
    expect(cardLink).not.toBeNull()
    expect(cardLink?.querySelector('svg')).not.toBeNull()
  })

  it('renders LoadingPanel and full-viewport AppLoadingScreen with accessible status semantics', () => {
    const el = render(
      <div>
        <LoadingPanel label="Loading standings…" />
        <AppLoadingScreen label="Loading…" title="SDSAP Pickleball" />
      </div>,
    )
    const statuses = Array.from(el.querySelectorAll('[role="status"]'))
    expect(statuses).toHaveLength(2)
    expect(statuses[0].getAttribute('aria-live')).toBe('polite')
    expect(statuses[0].textContent).toContain('Loading standings…')
    expect(statuses[0].className).toContain('ds-hex-frame')

    expect(statuses[1].getAttribute('aria-live')).toBe('polite')
    expect(statuses[1].className).toContain('min-h-dvh')
    expect(statuses[1].className).toContain('ds-loading-canvas')
    expect(statuses[1].textContent).toContain('SDSAP Pickleball')
    expect(statuses[1].textContent).toContain('Loading…')
  })
})

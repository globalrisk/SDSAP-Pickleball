import { useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'

type Position = { y: number; row?: string; offset?: number }
const positions = new Map<string, Position>()

export function scrollTarget(hash: string, search: string, position?: Position) {
  const match = new URLSearchParams(search).get('match')
  if (hash) return { id: hash.slice(1) }
  if (match) return { id: 'match-' + match }
  return position ?? { y: 0 }
}

export function useLeagueScroll(league: string, season?: string) {
  const { key, pathname, search, hash } = useLocation()
  const navigation = useNavigationType()
  const lastList = useRef<string | null>(null)
  const params = new URLSearchParams(search)
  for (const k of ['betMatch', 'betView', 'match']) params.delete(k)
  const filters = params.toString()
  useLayoutEffect(() => {
    const original = history.scrollRestoration
    history.scrollRestoration = 'manual'
    return () => {
      history.scrollRestoration = original
    }
  }, [])
  useLayoutEffect(() => {
    const cache = JSON.stringify([key, league, season, pathname, filters])
    const list = JSON.stringify([league, season, pathname, filters])
    const sameList = lastList.current === list
    lastList.current = list
    const previous = navigation === 'POP' ? positions.get(cache) : undefined
    const position = previous ?? (!sameList ? positions.get(list) : undefined)
    const target = scrollTarget(hash, search, position)
    const main = document.getElementById('league-main')
    if (!main) return
    const rows = () => Array.from(main.querySelectorAll<HTMLElement>('[data-scroll-row]'))
    const controls = () => main.querySelector<HTMLElement>('[data-match-controls]')
    const top = () => (document.querySelector('header')?.offsetHeight ?? 0) + (controls()?.offsetHeight ?? 0) + 12
    let settled = false
    function save() {
      if (!settled) return
      const edge = top()
      const row = rows().find((r) => r.offsetHeight && r.getBoundingClientRect().bottom > edge)
      const current = window.scrollY === 0 ? { y: 0 } :
        { y: window.scrollY, row: row?.dataset.scrollRow, offset: row?.getBoundingClientRect().top }
      positions.set(cache, current)
      positions.set(list, current)
      while (positions.size > 100) positions.delete(positions.keys().next().value!)
    }
    function restore() {
      if (settled) return
      if ('id' in target) {
        const el = document.getElementById(target.id)
        if (!el) return
        el.focus({ preventScroll: true })
        window.scrollTo(0, window.scrollY + el.getBoundingClientRect().top - top())
      } else if (target.row) {
        const el = rows().find((r) => r.dataset.scrollRow === target.row && r.offsetHeight)
        if (!el) return
        window.scrollBy(0, el.getBoundingClientRect().top - (target.offset ?? top()))
      } else if (navigation === 'POP' || !sameList) {
        window.scrollTo(0, target.y)
      }
      settled = true
      save()
    }
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--match-controls', (controls()?.offsetHeight ?? 0) + 'px')
      restore()
    })
    observer.observe(main)
    if (controls()) observer.observe(controls()!)
    restore()
    const fallback = window.setTimeout(() => {
      if (!settled && 'y' in target) window.scrollTo(0, target.y)
      settled = true
    }, 5000)
    window.addEventListener('scroll', save, { passive: true })
    return () => {
      clearTimeout(fallback)
      window.removeEventListener('scroll', save)
      observer.disconnect()
      document.documentElement.style.removeProperty('--match-controls')
    }
  }, [league, season, key, pathname, filters, search, hash, navigation])
}

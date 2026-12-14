import { useEffect, useRef } from 'react'
import poster from '../assets/honors/executioner.webp'
import levelOne from '../assets/honors/executioner-1.mp4'
import levelTwo from '../assets/honors/executioner-2.mp4'
import levelThree from '../assets/honors/executioner-3.mp4'
import levelFour from '../assets/honors/executioner-4.mp4'
import levelFive from '../assets/honors/executioner-5.mp4'
import type { HonorStage } from '../lib/rankingHonors'

const clips = [levelOne, levelTwo, levelThree, levelFour, levelFive]

export function ExecutionerBackdrop({
  stage,
  variant = 'hero',
}: {
  stage: HonorStage
  variant?: 'hero' | 'row'
}) {
  const ref = useRef<HTMLVideoElement>(null)

  useEffect(() => {
    const video = ref.current
    if (!video) return
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)')
    let visible = typeof IntersectionObserver === 'undefined'

    const sync = () => {
      if (motion.matches || document.hidden || !visible) {
        video.pause()
        return
      }
      if (!video.getAttribute('src')) video.src = clips[stage - 1]!
      void video.play().catch(() => {})
    }
    const observer = visible ? null : new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting)
      sync()
    })
    observer?.observe(video)
    motion.addEventListener('change', sync)
    document.addEventListener('visibilitychange', sync)
    sync()
    return () => {
      observer?.disconnect()
      motion.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', sync)
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [stage])

  if (variant === 'row') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <video
          ref={ref}
          aria-hidden="true"
          data-executioner-animation={stage}
          className="pointer-events-none absolute inset-y-0 right-0 h-full w-[76%] object-cover object-[center_22%] brightness-125 saturate-115 sm:w-[62%]"
          style={{
            maskImage: 'linear-gradient(90deg, transparent 0%, rgba(0,0,0,0.45) 26%, black 56%, black 100%)',
          }}
          poster={poster}
          preload="none"
          playsInline
          muted
          loop
        />
      </div>
    )
  }

  return (
    <video
      ref={ref}
      aria-hidden="true"
      data-executioner-animation={stage}
      className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_28%]"
      poster={poster}
      preload="none"
      playsInline
      muted
      loop
    />
  )
}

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
  variant?: 'hero' | 'row' | 'home' | 'away'
}) {
  const ref = useRef<HTMLVideoElement>(null)
  const clipUrl = clips[stage - 1]!

  useEffect(() => {
    const video = ref.current
    if (!video) return
    const motion = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    let visible = typeof IntersectionObserver === 'undefined'

    // Ensure muted/playsInline attributes exist on the real DOM element so mobile/desktop autoplay succeeds.
    video.defaultMuted = true
    video.muted = true
    video.setAttribute('muted', '')
    video.setAttribute('playsinline', '')
    video.setAttribute('webkit-playsinline', '')

    const sync = () => {
      if (motion?.matches || document.hidden || !visible) {
        video.pause()
        return
      }
      video.muted = true
      if (video.getAttribute('src') !== clipUrl) {
        video.src = clipUrl
        video.load()
      }
      void video.play().catch(() => {})
    }
    const observer = visible ? null : new IntersectionObserver(([entry]) => {
      visible = Boolean(entry?.isIntersecting)
      sync()
    })
    observer?.observe(video)
    motion?.addEventListener?.('change', sync)
    document.addEventListener('visibilitychange', sync)
    window.addEventListener('pageshow', sync)
    video.addEventListener('loadeddata', sync)
    sync()
    return () => {
      observer?.disconnect()
      motion?.removeEventListener?.('change', sync)
      document.removeEventListener('visibilitychange', sync)
      window.removeEventListener('pageshow', sync)
      video.removeEventListener('loadeddata', sync)
      video.pause()
      video.removeAttribute('src')
      video.load()
    }
  }, [clipUrl])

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
          preload="auto"
          autoPlay
          playsInline
          muted
          loop
        />
      </div>
    )
  }

  if (variant === 'home' || variant === 'away') {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        <video
          ref={ref}
          aria-hidden="true"
          data-executioner-animation={stage}
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_24%] brightness-125 saturate-115"
          style={variant === 'away' ? { transform: 'scaleX(-1)' } : undefined}
          poster={poster}
          preload="auto"
          autoPlay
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
      preload="auto"
      autoPlay
      playsInline
      muted
      loop
    />
  )
}

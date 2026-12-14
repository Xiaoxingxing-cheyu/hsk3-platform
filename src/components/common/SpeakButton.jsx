import { useEffect, useRef, useState } from 'react'
import { speak, stopSpeaking } from '../../features/speech/speech.js'
import { useLocale } from '../../i18n/index.jsx'

/**
 * Small round "listen" button for Chinese text.
 * Uses the browser's speech synthesis (Web Speech API) — free and offline,
 * no audio files needed. Works on both tracks (the spoken text is Chinese).
 *
 * Press once to play; press again while playing to stop. Leaving the card
 * also stops playback.
 */
export function SpeakButton({ text, lang = 'zh-CN', size = 'md', className = '', label }) {
  const locale = useLocale()
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)

  useEffect(
    () => () => {
      if (busyRef.current) stopSpeaking()
    },
    [],
  )

  async function play(e) {
    e?.stopPropagation?.()
    if (!text) return
    if (busyRef.current) {
      busyRef.current = false
      setBusy(false)
      stopSpeaking()
      return
    }
    busyRef.current = true
    setBusy(true)
    try {
      await speak(text, { lang })
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  const title =
    label || (locale === 'en' ? 'Listen' : 'Прослушать') + ' / 听'
  return (
    <button
      type="button"
      className={`speak-btn speak-btn--${size} ${busy ? 'is-playing' : ''} ${className}`.trim()}
      onClick={play}
      aria-label={title}
      title={title}
    >
      {busy ? '…' : '🔊'}
    </button>
  )
}

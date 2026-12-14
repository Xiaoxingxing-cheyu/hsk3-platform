import { useState } from 'react'
import { speak } from '../../features/speech/speech.js'

/**
 * Small round "listen" button for Chinese text.
 * Uses the browser's speech synthesis (Web Speech API) — free and offline,
 * no audio files needed. Works on both tracks (the spoken text is Chinese).
 */
export function SpeakButton({ text, lang = 'zh-CN', size = 'md', className = '', label }) {
  const [busy, setBusy] = useState(false)

  async function play(e) {
    e?.stopPropagation?.()
    if (!text || busy) return
    setBusy(true)
    try {
      await speak(text, { lang })
    } finally {
      setBusy(false)
    }
  }

  const title = label || 'Прослушать / 听'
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

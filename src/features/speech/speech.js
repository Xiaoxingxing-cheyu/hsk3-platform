/**
 * Browser speech helpers (Web Speech API).
 *
 * IMPORTANT: this is *recognition*, not pronunciation scoring. The browser
 * returns a transcript; the server compares it with the expected sentence.
 * We never claim to evaluate accent, tones or pronunciation quality.
 */

export function isSpeechSynthesisSupported() {
  return typeof window !== 'undefined' && 'speechSynthesis' in window
}

export function isSpeechRecognitionSupported() {
  return (
    typeof window !== 'undefined' &&
    (typeof window.SpeechRecognition === 'function' || typeof window.webkitSpeechRecognition === 'function')
  )
}

/**
 * Speak a Chinese text with the browser voice.
 * Resolves when the utterance finishes, is stopped, or the engine never
 * reports the end. Starting a new utterance stops the previous one.
 */
let activeSpeech = null

function completeSpeech(handle, ok) {
  if (!handle || activeSpeech !== handle) return
  activeSpeech = null
  if (handle.timer) clearTimeout(handle.timer)
  handle.resolve(ok)
}

/** Stop any speech that is currently being played. */
export function stopSpeaking() {
  const handle = activeSpeech
  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel()
    } catch {
      /* ignore */
    }
  }
  completeSpeech(handle, false)
}

/** True while a `speak()` call is still playing. */
export function isSpeaking() {
  return Boolean(activeSpeech)
}

export function speak(text, { lang = 'zh-CN', rate = 0.85 } = {}) {
  if (!isSpeechSynthesisSupported() || !text) return Promise.resolve(false)

  return new Promise((resolve) => {
    try {
      // A new press replaces whatever was playing.
      stopSpeaking()
      const handle = { resolve, timer: null }
      activeSpeech = handle

      const utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = lang
      utterance.rate = rate
      utterance.pitch = 1
      // Prefer a Chinese voice when the OS provides one.
      const voices = window.speechSynthesis.getVoices?.() || []
      const chinese = voices.find((v) => (v.lang || '').toLowerCase().startsWith('zh'))
      if (chinese) utterance.voice = chinese
      utterance.onend = () => completeSpeech(handle, true)
      utterance.onerror = () => completeSpeech(handle, false)
      window.speechSynthesis.speak(utterance)
      // Safety net: some browsers never fire `onend`.
      handle.timer = setTimeout(() => completeSpeech(handle, true), 15000)
    } catch {
      completeSpeech(activeSpeech, false)
      resolve(false)
    }
  })
}

/**
 * Start a one-shot recognition session.
 * Returns a `stop()` function. Callbacks: onResult(text), onError(code), onEnd().
 */
export function startRecognition({ lang = 'zh-CN', onResult, onError, onEnd } = {}) {
  if (!isSpeechRecognitionSupported()) {
    onError?.('unsupported')
    return { stop: () => {} }
  }

  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition
  const recognition = new Ctor()
  recognition.lang = lang
  recognition.interimResults = false
  recognition.maxAlternatives = 1
  recognition.continuous = false

  let finished = false

  recognition.onresult = (event) => {
    const text = event.results?.[0]?.[0]?.transcript ?? ''
    finished = true
    onResult?.(text.trim())
  }
  recognition.onerror = (event) => {
    finished = true
    onError?.(event.error || 'error')
  }
  recognition.onend = () => {
    if (!finished) onResult?.('')
    onEnd?.()
  }

  try {
    recognition.start()
  } catch {
    onError?.('start-failed')
  }

  return {
    stop: () => {
      try {
        recognition.stop()
      } catch {
        /* already stopped */
      }
    },
  }
}

/** Strip punctuation/spaces so transcripts compare fairly. */
export function normalizeSpeechText(text) {
  return (text || '')
    .toLowerCase()
    .replace(/[\s，。！？、,.!?;；:："'“”‘’()（）\-–—]/g, '')
    .trim()
}

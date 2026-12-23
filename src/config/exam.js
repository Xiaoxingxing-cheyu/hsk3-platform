/**
 * Exam time limit (minutes).
 *
 * Default is 25 for normal/platform builds. For a quick local test, set
 * VITE_EXAM_DURATION_MINUTES=2 in `.env.local` (this file is local-only and is
 * not sent to Netlify). The server has its own hard 25-minute guard; the UI
 * uses the earlier of the local deadline and the server deadline.
 */
const DEFAULT_MINUTES = 25
const configured = Number(import.meta.env?.VITE_EXAM_DURATION_MINUTES)

export const EXAM_DURATION_MINUTES =
  Number.isFinite(configured) && configured > 0 ? configured : DEFAULT_MINUTES

export const EXAM_DURATION_MS = EXAM_DURATION_MINUTES * 60 * 1000

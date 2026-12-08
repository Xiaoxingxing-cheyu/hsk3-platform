/**
 * Browser device identifier.
 *
 * This is NOT a hardware fingerprint: it is a random UUID generated once per
 * browser profile and stored in localStorage. Clearing site data, using a
 * private window, or switching browsers produces a new device id - which the
 * platform correctly treats as a new device. The limitation is documented in
 * README.md ("Ограничение устройств").
 */

const STORAGE_KEY = 'hsk3.device_id'

/** @returns {string} a stable id for this browser profile */
export function getDeviceId() {
  try {
    const existing = window.localStorage.getItem(STORAGE_KEY)
    if (existing && existing.length >= 8) return existing
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : `dev-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`
    window.localStorage.setItem(STORAGE_KEY, id)
    return id
  } catch {
    // localStorage can be unavailable (private mode / blocked cookies).
    // Fall back to an in-memory id: the device limit still works, but the
    // browser will look like a new device on the next page load.
    return `mem-${Math.random().toString(36).slice(2, 12)}`
  }
}

/** Human readable label shown to teachers in the device management screen. */
export function getDeviceLabel() {
  const ua = navigator.userAgent || ''
  const platform = /Windows/i.test(ua)
    ? 'Windows'
    : /Android/i.test(ua)
      ? 'Android'
      : /iPhone|iPad|iPod/i.test(ua)
        ? 'iOS'
        : /Mac OS/i.test(ua)
          ? 'macOS'
          : /Linux/i.test(ua)
            ? 'Linux'
            : 'Unknown OS'

  const browser = /Edg\//i.test(ua)
    ? 'Edge'
    : /OPR\//i.test(ua)
      ? 'Opera'
      : /YaBrowser/i.test(ua)
        ? 'Yandex'
        : /Firefox\//i.test(ua)
          ? 'Firefox'
          : /Chrome\//i.test(ua)
            ? 'Chrome'
            : /Safari\//i.test(ua)
              ? 'Safari'
              : 'Browser'

  return `${platform} · ${browser}`
}

/** Short device descriptor sent to the server for audit purposes. */
export function getDeviceContext() {
  return {
    device_id: getDeviceId(),
    label: getDeviceLabel(),
    user_agent: (navigator.userAgent || '').slice(0, 400),
  }
}

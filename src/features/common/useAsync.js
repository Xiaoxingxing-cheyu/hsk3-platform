/**
 * Minimal data-loading hook: loading / error / data / reload.
 * Avoids repeating the same useState + useEffect dance on every page.
 */
import { useCallback, useEffect, useRef, useState } from 'react'

export function useAsync(loader, deps = []) {
  const [state, setState] = useState({ data: null, loading: true, error: null })
  const loaderRef = useRef(loader)
  loaderRef.current = loader
  const mounted = useRef(true)

  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
    }
  }, [])

  const run = useCallback(async () => {
    setState((prev) => ({ ...prev, loading: true, error: null }))
    try {
      const data = await loaderRef.current()
      if (mounted.current) setState({ data, loading: false, error: null })
    } catch (err) {
      if (mounted.current) setState({ data: null, loading: false, error: err })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps)

  useEffect(() => {
    run()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run])

  return { ...state, reload: run }
}

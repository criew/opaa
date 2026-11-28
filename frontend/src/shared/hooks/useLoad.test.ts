import { act, renderHook, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { useLoad, type LoadOptions } from './useLoad'

/** A promise the test settles by hand. */
function deferred<T>() {
  let resolve!: (value: T) => void
  let reject!: (reason: unknown) => void
  const promise = new Promise<T>((res, rej) => {
    resolve = res
    reject = rej
  })
  return { promise, resolve, reject }
}

function renderLoad(
  load: (id: string) => Promise<string>,
  options?: LoadOptions,
  initialId: string | null = 'a',
) {
  return renderHook(
    ({ id }: { id: string | null }) => useLoad(id === null ? null : () => load(id), [id], options),
    { initialProps: { id: initialId } },
  )
}

describe('useLoad', () => {
  it('is loading until the answer is in, then holds the data', async () => {
    const { result } = renderLoad((id) => Promise.resolve(`data ${id}`))
    expect(result.current).toMatchObject({ data: undefined, error: null, loading: true })
    await waitFor(() => expect(result.current.data).toBe('data a'))
    expect(result.current).toMatchObject({ error: null, loading: false })
  })

  it('reports the message of a failure, or the fallback for a non-Error', async () => {
    const failing = renderLoad(() => Promise.reject(new Error('kaputt')), { fallback: 'Ersatz' })
    await waitFor(() => expect(failing.result.current.error).toBe('kaputt'))
    expect(failing.result.current).toMatchObject({ data: undefined, loading: false })

    const odd = renderLoad(() => Promise.reject('odd'), { fallback: 'Ersatz' })
    await waitFor(() => expect(odd.result.current.error).toBe('Ersatz'))
  })

  it('loads nothing while the load is null', () => {
    const load = vi.fn((id: string) => Promise.resolve(id))
    const { result } = renderLoad(load, undefined, null)
    expect(load).not.toHaveBeenCalled()
    expect(result.current).toMatchObject({ data: undefined, error: null, loading: false })
  })

  it('drops the answer of an earlier run that arrives late', async () => {
    const first = deferred<string>()
    const second = deferred<string>()
    const { result, rerender } = renderLoad((id) => (id === 'a' ? first.promise : second.promise))
    rerender({ id: 'b' })
    await act(async () => second.resolve('data b'))
    await act(async () => first.resolve('data a'))
    expect(result.current.data).toBe('data b')
  })

  it('starts from nothing on a change of dependencies', async () => {
    const pending = deferred<string>()
    const { result, rerender } = renderLoad((id) =>
      id === 'a' ? Promise.resolve('data a') : pending.promise,
    )
    await waitFor(() => expect(result.current.data).toBe('data a'))
    rerender({ id: 'b' })
    expect(result.current).toMatchObject({ data: undefined, error: null, loading: true })
  })

  it('loads again on reload', async () => {
    let calls = 0
    const { result } = renderLoad(() => Promise.resolve(`call ${++calls}`))
    await waitFor(() => expect(result.current.data).toBe('call 1'))
    act(() => result.current.reload())
    expect(result.current.loading).toBe(true)
    await waitFor(() => expect(result.current.data).toBe('call 2'))
  })

  describe('with keepPrevious', () => {
    it('keeps the last data while the next load runs and beside a failure', async () => {
      const next = deferred<string>()
      const { result, rerender } = renderLoad(
        (id) => (id === 'a' ? Promise.resolve('data a') : next.promise),
        { keepPrevious: true },
      )
      await waitFor(() => expect(result.current.data).toBe('data a'))
      rerender({ id: 'b' })
      expect(result.current).toMatchObject({ data: 'data a', loading: true })
      await act(async () => next.reject(new Error('kaputt')))
      expect(result.current).toMatchObject({ data: 'data a', error: 'kaputt', loading: false })
    })

    it('clears the error with the next success', async () => {
      let fail = true
      const { result } = renderLoad(
        () => (fail ? Promise.reject(new Error('kaputt')) : Promise.resolve('data')),
        { keepPrevious: true },
      )
      await waitFor(() => expect(result.current.error).toBe('kaputt'))
      fail = false
      act(() => result.current.reload())
      expect(result.current.error).toBe('kaputt')
      await waitFor(() => expect(result.current).toMatchObject({ data: 'data', error: null }))
    })

    it('keeps the last data while the load is null', async () => {
      const { result, rerender } = renderLoad((id) => Promise.resolve(`data ${id}`), {
        keepPrevious: true,
      })
      await waitFor(() => expect(result.current.data).toBe('data a'))
      rerender({ id: null })
      expect(result.current).toMatchObject({ data: 'data a', loading: false })
    })
  })
})

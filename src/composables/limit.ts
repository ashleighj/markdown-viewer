/** Runs at most `max` tasks at once. The rest wait their turn. */
export function createLimit(max: number) {
  let running = 0
  const waiting: (() => void)[] = []

  return async function run<T>(task: () => Promise<T>): Promise<T> {
    if (running >= max) await new Promise<void>((go) => waiting.push(go))
    else running++
    try {
      return await task()
    } finally {
      const next = waiting.shift()
      if (next) next() // hands over this place
      else running--
    }
  }
}

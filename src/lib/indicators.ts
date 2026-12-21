import type { Candle } from './market'

export type Point = { time: number; value: number }

export function sma(candles: Candle[], period: number): Point[] {
  const out: Point[] = []
  let sum = 0
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close
    if (i >= period) sum -= candles[i - period].close
    if (i >= period - 1) out.push({ time: candles[i].time, value: sum / period })
  }
  return out
}

export function ema(candles: Candle[], period: number): Point[] {
  const out: Point[] = []
  if (candles.length < period) return out
  const k = 2 / (period + 1)
  let prev = candles.slice(0, period).reduce((s, c) => s + c.close, 0) / period
  out.push({ time: candles[period - 1].time, value: prev })
  for (let i = period; i < candles.length; i++) {
    prev = candles[i].close * k + prev * (1 - k)
    out.push({ time: candles[i].time, value: prev })
  }
  return out
}

/** Wilder's RSI. */
export function rsi(candles: Candle[], period = 14): Point[] {
  const out: Point[] = []
  if (candles.length <= period) return out
  let gain = 0
  let loss = 0
  for (let i = 1; i <= period; i++) {
    const d = candles[i].close - candles[i - 1].close
    if (d > 0) gain += d
    else loss -= d
  }
  gain /= period
  loss /= period
  const value = () => (loss === 0 ? 100 : 100 - 100 / (1 + gain / loss))
  out.push({ time: candles[period].time, value: value() })
  for (let i = period + 1; i < candles.length; i++) {
    const d = candles[i].close - candles[i - 1].close
    gain = (gain * (period - 1) + Math.max(d, 0)) / period
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period
    out.push({ time: candles[i].time, value: value() })
  }
  return out
}

export type IndicatorId = 'sma20' | 'ema50' | 'ema200' | 'rsi14'

export const INDICATORS: { id: IndicatorId; label: string; color: string }[] = [
  { id: 'sma20', label: 'SMA 20', color: '#f5b841' },
  { id: 'ema50', label: 'EMA 50', color: '#4ea8ff' },
  { id: 'ema200', label: 'EMA 200', color: '#c678ff' },
  { id: 'rsi14', label: 'RSI 14', color: '#e8e8ea' },
]

export function computeIndicator(id: IndicatorId, candles: Candle[]): Point[] {
  switch (id) {
    case 'sma20':
      return sma(candles, 20)
    case 'ema50':
      return ema(candles, 50)
    case 'ema200':
      return ema(candles, 200)
    case 'rsi14':
      return rsi(candles, 14)
  }
}

import { useEffect, useRef } from 'react'
import { CandlestickSeries, ColorType, createChart, type UTCTimestamp } from 'lightweight-charts'
import { marketData } from '../lib/feed'
import { useSourceVersion } from '../lib/liveFeed'
import { fmtPrice, inst } from '../lib/instruments'
import type { Timeframe } from '../lib/market'

/** Read-only live candle chart for marketing pages. */
export default function MiniChart({ symbol, timeframe = '1m' }: { symbol: string; timeframe?: Timeframe }) {
  const sourceVersion = useSourceVersion(symbol)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const chart = createChart(ref.current!, {
      autoSize: true,
      layout: { background: { type: ColorType.Solid, color: 'transparent' }, textColor: '#9095a5', fontSize: 11, fontFamily: "'Manrope Variable', system-ui, sans-serif", attributionLogo: true },
      grid: { vertLines: { visible: false }, horzLines: { color: '#17171b' } },
      rightPriceScale: { borderVisible: false },
      timeScale: { borderVisible: false, timeVisible: true },
      handleScroll: false,
      handleScale: false,
      crosshair: { vertLine: { visible: false }, horzLine: { labelBackgroundColor: '#2a2a31' } },
      localization: { priceFormatter: (p: number) => fmtPrice(symbol, p) },
    })
    const series = chart.addSeries(CandlestickSeries, {
      upColor: '#c8f31d',
      downColor: '#ff5a1f',
      borderVisible: false,
      wickUpColor: '#c8f31d',
      wickDownColor: '#ff5a1f',
      priceFormat: { type: 'custom', minMove: inst(symbol).tickSize, formatter: (p: number) => fmtPrice(symbol, p) },
    })
    let off = () => {}
    let dead = false
    marketData.history(symbol, timeframe, 90).then((h) => {
      if (dead) return
      series.setData(h.map((c) => ({ ...c, time: c.time as UTCTimestamp })))
      chart.timeScale().fitContent()
      off = marketData.subscribeBars(symbol, timeframe, (c) => series.update({ ...c, time: c.time as UTCTimestamp }))
    })
    return () => {
      dead = true
      off()
      chart.remove()
    }
  }, [symbol, timeframe, sourceVersion])
  return <div ref={ref} className="mini-chart" />
}

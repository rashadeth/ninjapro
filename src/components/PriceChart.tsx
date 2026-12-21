import { useEffect, useRef, useState } from 'react'
import {
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  createChart,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type MouseEventParams,
  type UTCTimestamp,
} from 'lightweight-charts'
import { submitOrder } from '../lib/confirm'
import { t as tr } from '../lib/i18n'
import { marketData } from '../lib/feed'
import { useSourceVersion } from '../lib/liveFeed'
import { INDICATORS, computeIndicator, type IndicatorId } from '../lib/indicators'
import { fmtChange, fmtPrice, inst, toTick } from '../lib/instruments'
import { formatCompact, type Candle, type Timeframe } from '../lib/market'
import { cancelAll, cancelOrder, flatten, modifyOrder, unrealized, useSim, type Order, type OrderType, type Side } from '../lib/sim'
import { currentBracket, qtyFor, useTicket } from '../lib/ticket'

const UP = '#c8f31d'
const DOWN = '#ff5a1f'

type Props = { symbol: string; timeframe: Timeframe; indicators: IndicatorId[] }
type Legend = Candle & { change: number; changePct: number }
type Menu = { x: number; y: number; price: number; order?: Order }

const t = (s: number) => s as UTCTimestamp
const volumeBar = (c: Candle) => ({
  time: t(c.time),
  value: c.volume,
  color: c.close >= c.open ? 'rgba(200, 243, 29,0.35)' : 'rgba(255, 90, 31,0.35)',
})

const orderTitle = (o: Order) => {
  const kind =
    o.role === 'target'
      ? tr('Target')
      : o.role === 'stop'
        ? tr('Stop loss')
        : tr(o.side === 'buy' ? (o.type === 'limit' ? 'Buy limit' : 'Buy stop') : o.type === 'limit' ? 'Sell limit' : 'Sell stop')
  return `${kind} ${o.qty}${o.trailTicks ? ` · ${tr('trail')}` : ''}${o.beDone ? ` · ${tr('at breakeven')}` : ''}`
}
const orderColor = (o: Order) =>
  o.role === 'target' ? UP : o.role === 'stop' ? DOWN : o.side === 'buy' ? '#4ea8ff' : '#c8f31d'

/** Candlestick chart with trading: right-click to place orders, drag order lines to move them. */
export default function PriceChart({ symbol, timeframe, indicators }: Props) {
  const sourceVersion = useSourceVersion(symbol)
  const containerRef = useRef<HTMLDivElement>(null)
  const chartRef = useRef<IChartApi | null>(null)
  const candleRef = useRef<ISeriesApi<'Candlestick'> | null>(null)
  const volumeRef = useRef<ISeriesApi<'Histogram'> | null>(null)
  const lineRefs = useRef(new Map<IndicatorId, ISeriesApi<'Line'>>())
  const candlesRef = useRef<Candle[]>([])
  const hoveringRef = useRef(false)
  const orderLines = useRef(new Map<string, IPriceLine>())
  const dragRef = useRef<{ order: Order; line: IPriceLine; price: number } | null>(null)
  const [legend, setLegend] = useState<Legend | null>(null)
  const [loading, setLoading] = useState(true)
  const [menu, setMenu] = useState<Menu | null>(null)
  const sim = useSim()
  const ticketState = useTicket()

  const legendFor = (c: Candle | undefined, prev: Candle | undefined): Legend | null => {
    if (!c) return null
    const base = prev?.close ?? c.open
    return { ...c, change: c.close - base, changePct: ((c.close - base) / base) * 100 }
  }

  // Create the chart once.
  useEffect(() => {
    const chart = createChart(containerRef.current!, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: '#000000' },
        textColor: '#9095a5',
        fontFamily: "'Manrope Variable', system-ui, sans-serif",
        fontSize: 11,
        panes: { separatorColor: '#1c1c21', separatorHoverColor: '#2a2a31' },
      },
      grid: { vertLines: { color: '#121215' }, horzLines: { color: '#121215' } },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: '#4a5063', labelBackgroundColor: '#2a2a31' },
        horzLine: { color: '#4a5063', labelBackgroundColor: '#2a2a31' },
      },
      rightPriceScale: { borderColor: '#1c1c21' },
      timeScale: { borderColor: '#1c1c21', timeVisible: true, rightOffset: 8 },
    })
    const candles = chart.addSeries(CandlestickSeries, {
      upColor: UP,
      downColor: DOWN,
      borderUpColor: UP,
      borderDownColor: DOWN,
      wickUpColor: UP,
      wickDownColor: DOWN,
    })
    const volume = chart.addSeries(HistogramSeries, {
      priceScaleId: 'volume',
      priceFormat: { type: 'volume' },
      lastValueVisible: false,
      priceLineVisible: false,
    })
    chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } })
    chart.subscribeCrosshairMove((p: MouseEventParams) => {
      const all = candlesRef.current
      hoveringRef.current = p.time !== undefined
      if (p.time === undefined) return setLegend(legendFor(all.at(-1), all.at(-2)))
      const i = all.findIndex((c) => c.time === p.time)
      if (i >= 0) setLegend(legendFor(all[i], all[i - 1]))
    })
    chartRef.current = chart
    candleRef.current = candles
    volumeRef.current = volume
    const lines = lineRefs.current
    return () => {
      chart.remove()
      chartRef.current = null
      lines.clear()
    }
  }, [])

  const redrawIndicators = () => {
    for (const [id, series] of lineRefs.current) {
      series.setData(computeIndicator(id, candlesRef.current).map((p) => ({ time: t(p.time), value: p.value })))
    }
  }

  // Indicator lines.
  useEffect(() => {
    const chart = chartRef.current!
    const lines = lineRefs.current
    for (const [id, series] of lines) {
      if (!indicators.includes(id)) {
        chart.removeSeries(series)
        lines.delete(id)
      }
    }
    for (const id of indicators) {
      if (lines.has(id)) continue
      const meta = INDICATORS.find((i) => i.id === id)!
      const osc = id === 'rsi14'
      const series = chart.addSeries(
        LineSeries,
        { color: meta.color, lineWidth: osc ? 1 : 2, priceLineVisible: false, crosshairMarkerVisible: false, title: meta.label },
        osc ? 1 : 0,
      )
      if (osc) {
        series.createPriceLine({ price: 70, color: '#ff5a1f66', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: '' })
        series.createPriceLine({ price: 30, color: '#c8f31d66', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: '' })
        chart.panes()[1]?.setStretchFactor(0.28)
      }
      lines.set(id, series)
    }
    redrawIndicators()
  }, [indicators])

  // History + live bars for the contract and timeframe.
  useEffect(() => {
    const chart = chartRef.current!
    const candleSeries = candleRef.current!
    const volumeSeries = volumeRef.current!
    const spec = inst(symbol)
    let cancelled = false
    let unsubscribe = () => {}
    let loadingOlder = false

    setLoading(true)
    candlesRef.current = []
    candleSeries.setData([])
    volumeSeries.setData([])
    // Price axis on the contract's tick grid, in its quoting format (e.g. 32nds for ZN).
    candleSeries.applyOptions({
      priceFormat: { type: 'custom', minMove: spec.tickSize, formatter: (p: number) => fmtPrice(symbol, p) },
    })
    chart.applyOptions({ localization: { priceFormatter: (p: number) => fmtPrice(symbol, p) } })

    const applyAll = () => {
      const all = candlesRef.current
      candleSeries.setData(all.map((c) => ({ ...c, time: t(c.time) })))
      volumeSeries.setData(all.map(volumeBar))
      redrawIndicators()
    }

    const onRange = async (range: { from: number } | null) => {
      if (!range || range.from > 20 || loadingOlder) return
      const first = candlesRef.current[0]
      if (!first) return
      loadingOlder = true
      const older = await marketData.history(symbol, timeframe, 1000, first.time)
      loadingOlder = false
      if (cancelled || !older.length) return
      candlesRef.current = [...older, ...candlesRef.current]
      applyAll()
    }

    marketData.history(symbol, timeframe).then((history) => {
      if (cancelled) return
      candlesRef.current = history
      applyAll()
      chart.timeScale().setVisibleLogicalRange({ from: history.length - 150, to: history.length + 8 })
      setLegend(legendFor(history.at(-1), history.at(-2)))
      setLoading(false)
      chart.timeScale().subscribeVisibleLogicalRangeChange(onRange)
      unsubscribe = marketData.subscribeBars(symbol, timeframe, (c) => {
        const all = candlesRef.current
        const last = all.at(-1)
        if (last && c.time < last.time) return
        if (last && c.time === last.time) all[all.length - 1] = c
        else all.push(c)
        candleSeries.update({ ...c, time: t(c.time) })
        volumeSeries.update(volumeBar(c))
        for (const [id, series] of lineRefs.current) {
          const p = computeIndicator(id, all.slice(-400)).at(-1)
          if (p) series.update({ time: t(p.time), value: p.value })
        }
        if (!hoveringRef.current) setLegend(legendFor(c, all.at(-2)))
      })
    })

    return () => {
      cancelled = true
      unsubscribe()
      chart.timeScale().unsubscribeVisibleLogicalRangeChange(onRange)
    }
  }, [symbol, timeframe, sourceVersion])

  // Working orders and the open position as lines.
  const working = sim.orders.filter((o) => o.symbol === symbol && o.state === 'working' && o.price !== undefined)
  const pos = sim.positions[symbol]
  useEffect(() => {
    const series = candleRef.current
    if (!series) return
    const lines = orderLines.current
    const keep = new Set<string>()
    for (const o of working) {
      keep.add(o.id)
      if (dragRef.current?.order.id === o.id) continue
      const opts = {
        price: o.price!,
        color: orderColor(o),
        lineWidth: 2 as const,
        lineStyle: o.role === 'entry' ? LineStyle.Solid : LineStyle.Dashed,
        axisLabelVisible: true,
        title: orderTitle(o),
      }
      const existing = lines.get(o.id)
      if (existing) existing.applyOptions(opts)
      else lines.set(o.id, series.createPriceLine(opts))
    }
    if (pos?.qty) {
      keep.add('position')
      const pnl = unrealized(symbol, pos)
      const opts = {
        price: pos.avg,
        color: pos.qty > 0 ? UP : DOWN,
        lineWidth: 1 as const,
        lineStyle: LineStyle.Dotted,
        axisLabelVisible: true,
        title: `${tr(pos.qty > 0 ? 'Long' : 'Short')} ${Math.abs(pos.qty)}  ${pnl >= 0 ? '+' : '−'}$${Math.abs(pnl).toFixed(2)}`,
      }
      const existing = lines.get('position')
      if (existing) existing.applyOptions(opts)
      else lines.set('position', series.createPriceLine(opts))
    }
    for (const [id, line] of lines) {
      if (!keep.has(id)) {
        series.removePriceLine(line)
        lines.delete(id)
      }
    }
  })

  useEffect(() => {
    const series = candleRef.current
    const lines = orderLines.current
    return () => {
      for (const line of lines.values()) series?.removePriceLine(line)
      lines.clear()
    }
  }, [symbol])

  const yToPrice = (clientY: number) => {
    const rect = containerRef.current!.getBoundingClientRect()
    const p = candleRef.current!.coordinateToPrice(clientY - rect.top)
    return p === null ? null : toTick(symbol, p)
  }

  const orderNear = (clientY: number) => {
    const y = clientY - containerRef.current!.getBoundingClientRect().top
    return working.find((o) => {
      const oy = candleRef.current!.priceToCoordinate(o.price!)
      return oy !== null && Math.abs(oy - y) < 7
    })
  }

  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault()
    const price = yToPrice(e.clientY)
    if (price === null) return
    const rect = e.currentTarget.getBoundingClientRect()
    setMenu({
      x: Math.min(e.clientX - rect.left, rect.width - 200),
      y: Math.min(e.clientY - rect.top, rect.height - 240),
      price,
      order: orderNear(e.clientY),
    })
  }

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0 || menu) return
    const o = orderNear(e.clientY)
    const line = o && orderLines.current.get(o.id)
    if (!o || !line) return
    dragRef.current = { order: o, line, price: o.price! }
    chartRef.current!.applyOptions({ handleScroll: false, handleScale: false })
    e.currentTarget.setPointerCapture(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current
    const el = e.currentTarget as HTMLElement
    if (!d) {
      el.style.cursor = !menu && orderNear(e.clientY) ? 'ns-resize' : ''
      return
    }
    const p = yToPrice(e.clientY)
    if (p === null) return
    d.price = p
    d.line.applyOptions({ price: p, title: `${orderTitle(d.order)} → ${fmtPrice(symbol, p)}` })
  }

  const onPointerUp = () => {
    const d = dragRef.current
    if (!d) return
    dragRef.current = null
    chartRef.current!.applyOptions({ handleScroll: true, handleScale: true })
    if (d.price !== d.order.price) modifyOrder(d.order.id, d.price)
  }

  const lastClose = candlesRef.current.at(-1)?.close
  const closeMenu = () => setMenu(null)
  const menuPlace = (side: Side, type: OrderType) => {
    if (!menu) return
    submitOrder({ symbol, side, type, qty: qtyFor(symbol), price: menu.price, tif: ticketState.tif, bracket: currentBracket() })
    closeMenu()
  }

  const up = (legend?.change ?? 0) >= 0
  return (
    <div className="chart-wrap" onContextMenu={onContextMenu} onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp}>
      <div ref={containerRef} className="chart" />
      {menu && (
        <>
          <div
            className="menu-scrim"
            onPointerDown={(e) => {
              e.stopPropagation()
              closeMenu()
            }}
            onContextMenu={(e) => {
              e.preventDefault()
              e.stopPropagation()
              closeMenu()
            }}
          />
          <div className="ctx-menu" style={{ left: menu.x, top: menu.y }} onPointerDown={(e) => e.stopPropagation()}>
            <div className="ctx-title">
              {qtyFor(symbol)} × {symbol} @ {fmtPrice(symbol, menu.price)}
            </div>
            {menu.order && (
              <button
                onClick={() => {
                  cancelOrder(menu.order!.id)
                  closeMenu()
                }}
              >
                {tr('Cancel this order')}
              </button>
            )}
            {lastClose !== undefined && menu.price < lastClose ? (
              <>
                <button className="up" onClick={() => menuPlace('buy', 'limit')}>{tr('Buy limit')}</button>
                <button className="down" onClick={() => menuPlace('sell', 'stop')}>{tr('Sell stop')}</button>
              </>
            ) : (
              <>
                <button className="down" onClick={() => menuPlace('sell', 'limit')}>{tr('Sell limit')}</button>
                <button className="up" onClick={() => menuPlace('buy', 'stop')}>{tr('Buy stop')}</button>
              </>
            )}
            <hr />
            <button
              disabled={!working.length}
              onClick={() => {
                cancelAll(symbol)
                closeMenu()
              }}
            >
              {tr('Cancel all orders')}
            </button>
            <button
              disabled={!pos?.qty}
              onClick={() => {
                flatten(symbol)
                closeMenu()
              }}
            >
              {tr('Flatten position')}
            </button>
          </div>
        </>
      )}
      {legend && (
        <div className="legend">
          <span>O <b className={up ? 'up' : 'down'}>{fmtPrice(symbol, legend.open)}</b></span>
          <span>H <b className={up ? 'up' : 'down'}>{fmtPrice(symbol, legend.high)}</b></span>
          <span>L <b className={up ? 'up' : 'down'}>{fmtPrice(symbol, legend.low)}</b></span>
          <span>C <b className={up ? 'up' : 'down'}>{fmtPrice(symbol, legend.close)}</b></span>
          <span className={up ? 'up' : 'down'}>
            {fmtChange(symbol, legend.change)} ({up ? '+' : ''}
            {legend.changePct.toFixed(2)}%)
          </span>
          <span>Vol <b>{formatCompact(legend.volume)}</b></span>
        </div>
      )}
      {loading && <div className="overlay">Loading {symbol}…</div>}
    </div>
  )
}

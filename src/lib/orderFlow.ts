// Which order flow is open: tapping Buy or Sell opens a step-by-step order sheet
// (set up → review → done) instead of sending the order straight away.
import type { OrderType, Side } from './sim'
import { createStore, useStore } from './store'

export type FlowStart = { symbol: string; side: Side; type?: OrderType; price?: number } | null

export const orderFlow = createStore<FlowStart>(null)
export const useOrderFlow = () => useStore(orderFlow, (f) => f)
export const openOrderFlow = (start: NonNullable<FlowStart>) => orderFlow.set(start)
export const closeOrderFlow = () => orderFlow.set(null)

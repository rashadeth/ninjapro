// Optional order confirmation: when the user turns it on in Settings, every new order
// shows a confirm dialog before it is sent.
import { authStore } from './auth'
import { placeOrder, type NewOrder, type Order } from './sim'
import { createStore, useStore } from './store'

type Pending = { order: NewOrder; resolve: (ok: boolean) => void } | null
export const pendingOrder = createStore<Pending>(null)
export const usePendingOrder = () => useStore(pendingOrder, (p) => p)

export async function submitOrder(input: NewOrder): Promise<Order | null> {
  if (authStore.get().user?.prefs.confirmOrders) {
    const ok = await new Promise<boolean>((resolve) => pendingOrder.set({ order: input, resolve }))
    pendingOrder.set(null)
    if (!ok) return null
  }
  return placeOrder(input)
}

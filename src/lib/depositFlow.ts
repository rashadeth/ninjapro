// Whether the deposit flow is open (amount → method → review → status).
import { createStore, useStore } from './store'

export const depositFlow = createStore<boolean>(false)
export const useDepositFlow = () => useStore(depositFlow, (o) => o)
export const openDeposit = () => depositFlow.set(true)
export const closeDeposit = () => depositFlow.set(false)

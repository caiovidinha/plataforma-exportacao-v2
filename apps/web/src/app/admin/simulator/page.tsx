import { SimulatorPanel } from '@/components/orders/SimulatorPanel'

export const metadata = { title: 'Simulador' }
export default function Page() {
  return <SimulatorPanel source="catalog" />
}

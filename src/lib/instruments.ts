// Futures contract specifications (CME Group). Tick sizes, tick values and multipliers
// are the exchange's published specs. Margins and commissions are typical
// retail-broker figures and are illustrative; real values come from the clearing firm.

export type Category = 'Equity Index' | 'Energy' | 'Metals' | 'Interest Rates' | 'Currencies' | 'Grains' | 'Livestock' | 'Crypto'

export type Instrument = {
  root: string // ES
  symbol: string // ESH7 — root + month code + year digit
  month: string // Mar 2027
  name: string
  exchange: 'CME' | 'CBOT' | 'NYMEX' | 'COMEX'
  category: Category
  tickSize: number
  tickValue: number // $ per tick per contract
  pointValue: number // $ per 1.00 price move per contract
  dayMargin: number // intraday margin per contract
  initMargin: number // overnight (exchange initial) margin per contract
  commission: number // $ per contract per side, all-in
  micro?: boolean
  /** Price display: 'dec' with N decimals, or '32nds' for Treasury futures. */
  format: { kind: 'dec'; decimals: number } | { kind: '32nds' }
  // Simulated feed parameters
  seedPrice: number
  dailyVol: number // typical daily move, fraction
  baseVolume: number // contracts per minute, roughly
}

const I = (x: Instrument) => x

export const INSTRUMENTS: Instrument[] = [
  // Equity index — quarterly (H M U Z); Dec 2026 expired 18 Dec, front month is Mar 2027.
  I({ root: 'ES', symbol: 'ESH7', month: 'Mar 2027', name: 'E-mini S&P 500', exchange: 'CME', category: 'Equity Index', tickSize: 0.25, tickValue: 12.5, pointValue: 50, dayMargin: 500, initMargin: 22_000, commission: 2.25, format: { kind: 'dec', decimals: 2 }, seedPrice: 6850, dailyVol: 0.009, baseVolume: 1400 }),
  I({ root: 'MES', symbol: 'MESH7', month: 'Mar 2027', name: 'Micro E-mini S&P 500', exchange: 'CME', category: 'Equity Index', tickSize: 0.25, tickValue: 1.25, pointValue: 5, dayMargin: 50, initMargin: 2_200, commission: 0.62, micro: true, format: { kind: 'dec', decimals: 2 }, seedPrice: 6850, dailyVol: 0.009, baseVolume: 900 }),
  I({ root: 'NQ', symbol: 'NQH7', month: 'Mar 2027', name: 'E-mini Nasdaq-100', exchange: 'CME', category: 'Equity Index', tickSize: 0.25, tickValue: 5, pointValue: 20, dayMargin: 1_000, initMargin: 31_000, commission: 2.25, format: { kind: 'dec', decimals: 2 }, seedPrice: 25_400, dailyVol: 0.012, baseVolume: 600 }),
  I({ root: 'MNQ', symbol: 'MNQH7', month: 'Mar 2027', name: 'Micro E-mini Nasdaq-100', exchange: 'CME', category: 'Equity Index', tickSize: 0.25, tickValue: 0.5, pointValue: 2, dayMargin: 100, initMargin: 3_100, commission: 0.62, micro: true, format: { kind: 'dec', decimals: 2 }, seedPrice: 25_400, dailyVol: 0.012, baseVolume: 1500 }),
  I({ root: 'YM', symbol: 'YMH7', month: 'Mar 2027', name: 'E-mini Dow ($5)', exchange: 'CBOT', category: 'Equity Index', tickSize: 1, tickValue: 5, pointValue: 5, dayMargin: 500, initMargin: 15_000, commission: 2.25, format: { kind: 'dec', decimals: 0 }, seedPrice: 48_500, dailyVol: 0.008, baseVolume: 150 }),
  I({ root: 'RTY', symbol: 'RTYH7', month: 'Mar 2027', name: 'E-mini Russell 2000', exchange: 'CME', category: 'Equity Index', tickSize: 0.1, tickValue: 5, pointValue: 50, dayMargin: 500, initMargin: 9_500, commission: 2.25, format: { kind: 'dec', decimals: 1 }, seedPrice: 2_520, dailyVol: 0.013, baseVolume: 120 }),
  I({ root: 'M2K', symbol: 'M2KH7', month: 'Mar 2027', name: 'Micro E-mini Russell 2000', exchange: 'CME', category: 'Equity Index', tickSize: 0.1, tickValue: 0.5, pointValue: 5, dayMargin: 50, initMargin: 950, commission: 0.62, micro: true, format: { kind: 'dec', decimals: 1 }, seedPrice: 2520, dailyVol: 0.013, baseVolume: 200 }),
  I({ root: 'MYM', symbol: 'MYMH7', month: 'Mar 2027', name: 'Micro E-mini Dow ($0.50)', exchange: 'CBOT', category: 'Equity Index', tickSize: 1, tickValue: 0.5, pointValue: 0.5, dayMargin: 50, initMargin: 1500, commission: 0.62, micro: true, format: { kind: 'dec', decimals: 0 }, seedPrice: 48500, dailyVol: 0.008, baseVolume: 180 }),
  I({ root: 'EMD', symbol: 'EMDH7', month: 'Mar 2027', name: 'E-mini S&P MidCap 400', exchange: 'CME', category: 'Equity Index', tickSize: 0.1, tickValue: 10, pointValue: 100, dayMargin: 1000, initMargin: 17000, commission: 2.25, format: { kind: 'dec', decimals: 1 }, seedPrice: 3350, dailyVol: 0.011, baseVolume: 20 }),
  I({ root: 'NKD', symbol: 'NKDH7', month: 'Mar 2027', name: 'Nikkei 225 (USD)', exchange: 'CME', category: 'Equity Index', tickSize: 5, tickValue: 25, pointValue: 5, dayMargin: 1000, initMargin: 15000, commission: 2.4, format: { kind: 'dec', decimals: 0 }, seedPrice: 50500, dailyVol: 0.013, baseVolume: 15 }),
  // Energy — monthly; Jan 2027 crude stopped trading 18 Dec, front is Feb 2027 (G).
  I({ root: 'CL', symbol: 'CLG7', month: 'Feb 2027', name: 'Crude Oil (WTI)', exchange: 'NYMEX', category: 'Energy', tickSize: 0.01, tickValue: 10, pointValue: 1_000, dayMargin: 500, initMargin: 6_000, commission: 2.4, format: { kind: 'dec', decimals: 2 }, seedPrice: 62.4, dailyVol: 0.022, baseVolume: 350 }),
  I({ root: 'MCL', symbol: 'MCLG7', month: 'Feb 2027', name: 'Micro WTI Crude Oil', exchange: 'NYMEX', category: 'Energy', tickSize: 0.01, tickValue: 1, pointValue: 100, dayMargin: 50, initMargin: 600, commission: 0.72, micro: true, format: { kind: 'dec', decimals: 2 }, seedPrice: 62.4, dailyVol: 0.022, baseVolume: 120 }),
  I({ root: 'NG', symbol: 'NGG7', month: 'Feb 2027', name: 'Natural Gas (Henry Hub)', exchange: 'NYMEX', category: 'Energy', tickSize: 0.001, tickValue: 10, pointValue: 10_000, dayMargin: 1_000, initMargin: 4_500, commission: 2.4, format: { kind: 'dec', decimals: 3 }, seedPrice: 4.21, dailyVol: 0.035, baseVolume: 140 }),
  I({ root: 'QM', symbol: 'QMG7', month: 'Feb 2027', name: 'E-mini Crude Oil', exchange: 'NYMEX', category: 'Energy', tickSize: 0.025, tickValue: 12.5, pointValue: 500, dayMargin: 250, initMargin: 3000, commission: 1.9, format: { kind: 'dec', decimals: 3 }, seedPrice: 62.4, dailyVol: 0.022, baseVolume: 20 }),
  I({ root: 'BZ', symbol: 'BZG7', month: 'Feb 2027', name: 'Brent Crude Oil (Last Day)', exchange: 'NYMEX', category: 'Energy', tickSize: 0.01, tickValue: 10, pointValue: 1000, dayMargin: 500, initMargin: 6200, commission: 2.4, format: { kind: 'dec', decimals: 2 }, seedPrice: 66.1, dailyVol: 0.021, baseVolume: 40 }),
  I({ root: 'RB', symbol: 'RBG7', month: 'Feb 2027', name: 'RBOB Gasoline', exchange: 'NYMEX', category: 'Energy', tickSize: 0.0001, tickValue: 4.2, pointValue: 42000, dayMargin: 1000, initMargin: 6500, commission: 2.4, format: { kind: 'dec', decimals: 4 }, seedPrice: 1.885, dailyVol: 0.024, baseVolume: 50 }),
  I({ root: 'HO', symbol: 'HOG7', month: 'Feb 2027', name: 'NY Harbor ULSD (Heating Oil)', exchange: 'NYMEX', category: 'Energy', tickSize: 0.0001, tickValue: 4.2, pointValue: 42000, dayMargin: 1000, initMargin: 7500, commission: 2.4, format: { kind: 'dec', decimals: 4 }, seedPrice: 2.315, dailyVol: 0.022, baseVolume: 50 }),
  I({ root: 'MNG', symbol: 'MNGG7', month: 'Feb 2027', name: 'Micro Henry Hub Natural Gas', exchange: 'NYMEX', category: 'Energy', tickSize: 0.001, tickValue: 1, pointValue: 1000, dayMargin: 100, initMargin: 450, commission: 0.72, micro: true, format: { kind: 'dec', decimals: 3 }, seedPrice: 4.21, dailyVol: 0.035, baseVolume: 30 }),
  // Metals
  I({ root: 'GC', symbol: 'GCG7', month: 'Feb 2027', name: 'Gold', exchange: 'COMEX', category: 'Metals', tickSize: 0.1, tickValue: 10, pointValue: 100, dayMargin: 1_000, initMargin: 16_500, commission: 2.4, format: { kind: 'dec', decimals: 1 }, seedPrice: 4_310, dailyVol: 0.012, baseVolume: 220 }),
  I({ root: 'MGC', symbol: 'MGCG7', month: 'Feb 2027', name: 'Micro Gold', exchange: 'COMEX', category: 'Metals', tickSize: 0.1, tickValue: 1, pointValue: 10, dayMargin: 100, initMargin: 1_650, commission: 0.72, micro: true, format: { kind: 'dec', decimals: 1 }, seedPrice: 4_310, dailyVol: 0.012, baseVolume: 90 }),
  I({ root: 'SI', symbol: 'SIH7', month: 'Mar 2027', name: 'Silver', exchange: 'COMEX', category: 'Metals', tickSize: 0.005, tickValue: 25, pointValue: 5_000, dayMargin: 1_500, initMargin: 18_000, commission: 2.4, format: { kind: 'dec', decimals: 3 }, seedPrice: 55.2, dailyVol: 0.02, baseVolume: 60 }),
  I({ root: 'HG', symbol: 'HGH7', month: 'Mar 2027', name: 'Copper', exchange: 'COMEX', category: 'Metals', tickSize: 0.0005, tickValue: 12.5, pointValue: 25_000, dayMargin: 1_000, initMargin: 7_000, commission: 2.4, format: { kind: 'dec', decimals: 4 }, seedPrice: 5.21, dailyVol: 0.015, baseVolume: 60 }),
  I({ root: 'SIL', symbol: 'SILH7', month: 'Mar 2027', name: 'Micro Silver', exchange: 'COMEX', category: 'Metals', tickSize: 0.005, tickValue: 5, pointValue: 1000, dayMargin: 300, initMargin: 3600, commission: 0.72, micro: true, format: { kind: 'dec', decimals: 3 }, seedPrice: 55.2, dailyVol: 0.02, baseVolume: 40 }),
  I({ root: 'MHG', symbol: 'MHGH7', month: 'Mar 2027', name: 'Micro Copper', exchange: 'COMEX', category: 'Metals', tickSize: 0.0005, tickValue: 1.25, pointValue: 2500, dayMargin: 100, initMargin: 700, commission: 0.72, micro: true, format: { kind: 'dec', decimals: 4 }, seedPrice: 5.21, dailyVol: 0.015, baseVolume: 20 }),
  I({ root: 'PL', symbol: 'PLJ7', month: 'Apr 2027', name: 'Platinum', exchange: 'NYMEX', category: 'Metals', tickSize: 0.1, tickValue: 5, pointValue: 50, dayMargin: 1000, initMargin: 4500, commission: 2.4, format: { kind: 'dec', decimals: 1 }, seedPrice: 1620, dailyVol: 0.02, baseVolume: 25 }),
  I({ root: 'PA', symbol: 'PAH7', month: 'Mar 2027', name: 'Palladium', exchange: 'NYMEX', category: 'Metals', tickSize: 0.5, tickValue: 50, pointValue: 100, dayMargin: 2000, initMargin: 14000, commission: 2.4, format: { kind: 'dec', decimals: 1 }, seedPrice: 1380, dailyVol: 0.025, baseVolume: 8 }),
  // Interest rates — quoted in 32nds
  I({ root: 'ZN', symbol: 'ZNH7', month: 'Mar 2027', name: '10-Year T-Note', exchange: 'CBOT', category: 'Interest Rates', tickSize: 1 / 64, tickValue: 15.625, pointValue: 1_000, dayMargin: 500, initMargin: 2_300, commission: 1.9, format: { kind: '32nds' }, seedPrice: 112.5, dailyVol: 0.0035, baseVolume: 500 }),
  I({ root: 'ZB', symbol: 'ZBH7', month: 'Mar 2027', name: '30-Year T-Bond', exchange: 'CBOT', category: 'Interest Rates', tickSize: 1 / 32, tickValue: 31.25, pointValue: 1_000, dayMargin: 1_000, initMargin: 4_800, commission: 1.9, format: { kind: '32nds' }, seedPrice: 117.25, dailyVol: 0.007, baseVolume: 180 }),
  I({ root: 'ZT', symbol: 'ZTH7', month: 'Mar 2027', name: '2-Year T-Note', exchange: 'CBOT', category: 'Interest Rates', tickSize: 0.00390625, tickValue: 7.8125, pointValue: 2000, dayMargin: 500, initMargin: 1100, commission: 1.9, format: { kind: '32nds' }, seedPrice: 104.25, dailyVol: 0.0012, baseVolume: 300 }),
  I({ root: 'ZF', symbol: 'ZFH7', month: 'Mar 2027', name: '5-Year T-Note', exchange: 'CBOT', category: 'Interest Rates', tickSize: 0.0078125, tickValue: 7.8125, pointValue: 1000, dayMargin: 500, initMargin: 1600, commission: 1.9, format: { kind: '32nds' }, seedPrice: 108.5, dailyVol: 0.0025, baseVolume: 400 }),
  I({ root: 'TN', symbol: 'TNH7', month: 'Mar 2027', name: 'Ultra 10-Year T-Note', exchange: 'CBOT', category: 'Interest Rates', tickSize: 0.015625, tickValue: 15.625, pointValue: 1000, dayMargin: 500, initMargin: 3000, commission: 1.9, format: { kind: '32nds' }, seedPrice: 115.75, dailyVol: 0.0045, baseVolume: 120 }),
  I({ root: 'UB', symbol: 'UBH7', month: 'Mar 2027', name: 'Ultra T-Bond', exchange: 'CBOT', category: 'Interest Rates', tickSize: 0.03125, tickValue: 31.25, pointValue: 1000, dayMargin: 1000, initMargin: 6500, commission: 1.9, format: { kind: '32nds' }, seedPrice: 121.5, dailyVol: 0.008, baseVolume: 80 }),
  I({ root: 'SR3', symbol: 'SR3H7', month: 'Mar 2027', name: 'Three-Month SOFR', exchange: 'CME', category: 'Interest Rates', tickSize: 0.005, tickValue: 12.5, pointValue: 2500, dayMargin: 500, initMargin: 900, commission: 1.9, format: { kind: 'dec', decimals: 3 }, seedPrice: 96.62, dailyVol: 0.0008, baseVolume: 500 }),
  // Currencies
  I({ root: '6E', symbol: '6EH7', month: 'Mar 2027', name: 'Euro FX', exchange: 'CME', category: 'Currencies', tickSize: 0.00005, tickValue: 6.25, pointValue: 125_000, dayMargin: 500, initMargin: 2_700, commission: 2.3, format: { kind: 'dec', decimals: 5 }, seedPrice: 1.1745, dailyVol: 0.004, baseVolume: 180 }),
  I({ root: '6B', symbol: '6BH7', month: 'Mar 2027', name: 'British Pound', exchange: 'CME', category: 'Currencies', tickSize: 0.0001, tickValue: 6.25, pointValue: 62500, dayMargin: 500, initMargin: 2600, commission: 2.3, format: { kind: 'dec', decimals: 4 }, seedPrice: 1.334, dailyVol: 0.0045, baseVolume: 90 }),
  I({ root: '6J', symbol: '6JH7', month: 'Mar 2027', name: 'Japanese Yen', exchange: 'CME', category: 'Currencies', tickSize: 5e-07, tickValue: 6.25, pointValue: 12500000, dayMargin: 500, initMargin: 3300, commission: 2.3, format: { kind: 'dec', decimals: 7 }, seedPrice: 0.0066, dailyVol: 0.006, baseVolume: 110 }),
  I({ root: '6A', symbol: '6AH7', month: 'Mar 2027', name: 'Australian Dollar', exchange: 'CME', category: 'Currencies', tickSize: 5e-05, tickValue: 5, pointValue: 100000, dayMargin: 500, initMargin: 1700, commission: 2.3, format: { kind: 'dec', decimals: 5 }, seedPrice: 0.6585, dailyVol: 0.005, baseVolume: 80 }),
  I({ root: '6C', symbol: '6CH7', month: 'Mar 2027', name: 'Canadian Dollar', exchange: 'CME', category: 'Currencies', tickSize: 5e-05, tickValue: 5, pointValue: 100000, dayMargin: 500, initMargin: 1300, commission: 2.3, format: { kind: 'dec', decimals: 5 }, seedPrice: 0.7245, dailyVol: 0.0035, baseVolume: 70 }),
  I({ root: '6S', symbol: '6SH7', month: 'Mar 2027', name: 'Swiss Franc', exchange: 'CME', category: 'Currencies', tickSize: 5e-05, tickValue: 6.25, pointValue: 125000, dayMargin: 500, initMargin: 4200, commission: 2.3, format: { kind: 'dec', decimals: 5 }, seedPrice: 1.256, dailyVol: 0.005, baseVolume: 25 }),
  I({ root: '6N', symbol: '6NH7', month: 'Mar 2027', name: 'New Zealand Dollar', exchange: 'CME', category: 'Currencies', tickSize: 5e-05, tickValue: 5, pointValue: 100000, dayMargin: 500, initMargin: 1600, commission: 2.3, format: { kind: 'dec', decimals: 5 }, seedPrice: 0.5815, dailyVol: 0.0055, baseVolume: 20 }),
  I({ root: '6M', symbol: '6MH7', month: 'Mar 2027', name: 'Mexican Peso', exchange: 'CME', category: 'Currencies', tickSize: 1e-05, tickValue: 5, pointValue: 500000, dayMargin: 500, initMargin: 1800, commission: 2.3, format: { kind: 'dec', decimals: 5 }, seedPrice: 0.05415, dailyVol: 0.007, baseVolume: 40 }),
  I({ root: 'M6E', symbol: 'M6EH7', month: 'Mar 2027', name: 'Micro EUR/USD', exchange: 'CME', category: 'Currencies', tickSize: 0.0001, tickValue: 1.25, pointValue: 12500, dayMargin: 50, initMargin: 270, commission: 0.62, micro: true, format: { kind: 'dec', decimals: 4 }, seedPrice: 1.1745, dailyVol: 0.004, baseVolume: 60 }),
  I({ root: 'M6B', symbol: 'M6BH7', month: 'Mar 2027', name: 'Micro GBP/USD', exchange: 'CME', category: 'Currencies', tickSize: 0.0001, tickValue: 0.625, pointValue: 6250, dayMargin: 50, initMargin: 260, commission: 0.62, micro: true, format: { kind: 'dec', decimals: 4 }, seedPrice: 1.334, dailyVol: 0.0045, baseVolume: 30 }),
  I({ root: 'M6A', symbol: 'M6AH7', month: 'Mar 2027', name: 'Micro AUD/USD', exchange: 'CME', category: 'Currencies', tickSize: 0.0001, tickValue: 1, pointValue: 10000, dayMargin: 50, initMargin: 170, commission: 0.62, micro: true, format: { kind: 'dec', decimals: 4 }, seedPrice: 0.6585, dailyVol: 0.005, baseVolume: 25 }),
  // Grains — price in cents per bushel
  I({ root: 'ZC', symbol: 'ZCH7', month: 'Mar 2027', name: 'Corn', exchange: 'CBOT', category: 'Grains', tickSize: 0.25, tickValue: 12.5, pointValue: 50, dayMargin: 500, initMargin: 1_100, commission: 2.4, format: { kind: 'dec', decimals: 2 }, seedPrice: 441.5, dailyVol: 0.012, baseVolume: 110 }),
  I({ root: 'ZS', symbol: 'ZSF7', month: 'Jan 2027', name: 'Soybeans', exchange: 'CBOT', category: 'Grains', tickSize: 0.25, tickValue: 12.5, pointValue: 50, dayMargin: 700, initMargin: 2100, commission: 2.4, format: { kind: 'dec', decimals: 2 }, seedPrice: 1062.5, dailyVol: 0.012, baseVolume: 90 }),
  I({ root: 'ZW', symbol: 'ZWH7', month: 'Mar 2027', name: 'Chicago SRW Wheat', exchange: 'CBOT', category: 'Grains', tickSize: 0.25, tickValue: 12.5, pointValue: 50, dayMargin: 700, initMargin: 1800, commission: 2.4, format: { kind: 'dec', decimals: 2 }, seedPrice: 545.25, dailyVol: 0.016, baseVolume: 60 }),
  I({ root: 'KE', symbol: 'KEH7', month: 'Mar 2027', name: 'KC HRW Wheat', exchange: 'CBOT', category: 'Grains', tickSize: 0.25, tickValue: 12.5, pointValue: 50, dayMargin: 700, initMargin: 1900, commission: 2.4, format: { kind: 'dec', decimals: 2 }, seedPrice: 532.5, dailyVol: 0.016, baseVolume: 25 }),
  I({ root: 'ZM', symbol: 'ZMF7', month: 'Jan 2027', name: 'Soybean Meal', exchange: 'CBOT', category: 'Grains', tickSize: 0.1, tickValue: 10, pointValue: 100, dayMargin: 700, initMargin: 1700, commission: 2.4, format: { kind: 'dec', decimals: 1 }, seedPrice: 312.4, dailyVol: 0.014, baseVolume: 40 }),
  I({ root: 'ZL', symbol: 'ZLF7', month: 'Jan 2027', name: 'Soybean Oil', exchange: 'CBOT', category: 'Grains', tickSize: 0.01, tickValue: 6, pointValue: 600, dayMargin: 700, initMargin: 2200, commission: 2.4, format: { kind: 'dec', decimals: 2 }, seedPrice: 49.85, dailyVol: 0.018, baseVolume: 45 }),
  I({ root: 'ZO', symbol: 'ZOH7', month: 'Mar 2027', name: 'Oats', exchange: 'CBOT', category: 'Grains', tickSize: 0.25, tickValue: 12.5, pointValue: 50, dayMargin: 700, initMargin: 1400, commission: 2.4, format: { kind: 'dec', decimals: 2 }, seedPrice: 318.75, dailyVol: 0.018, baseVolume: 3 }),
  // Livestock — prices in cents per pound
  I({ root: 'LE', symbol: 'LEG7', month: 'Feb 2027', name: 'Live Cattle', exchange: 'CME', category: 'Livestock', tickSize: 0.025, tickValue: 10, pointValue: 400, dayMargin: 700, initMargin: 2000, commission: 2.4, format: { kind: 'dec', decimals: 3 }, seedPrice: 228.45, dailyVol: 0.01, baseVolume: 40 }),
  I({ root: 'GF', symbol: 'GFF7', month: 'Jan 2027', name: 'Feeder Cattle', exchange: 'CME', category: 'Livestock', tickSize: 0.025, tickValue: 12.5, pointValue: 500, dayMargin: 1000, initMargin: 4200, commission: 2.4, format: { kind: 'dec', decimals: 3 }, seedPrice: 331.6, dailyVol: 0.012, baseVolume: 10 }),
  I({ root: 'HE', symbol: 'HEG7', month: 'Feb 2027', name: 'Lean Hogs', exchange: 'CME', category: 'Livestock', tickSize: 0.025, tickValue: 10, pointValue: 400, dayMargin: 700, initMargin: 1600, commission: 2.4, format: { kind: 'dec', decimals: 3 }, seedPrice: 86.35, dailyVol: 0.015, baseVolume: 30 }),
  // Crypto — CME monthly contracts, cash-settled
  I({ root: 'BTC', symbol: 'BTCF7', month: 'Jan 2027', name: 'Bitcoin', exchange: 'CME', category: 'Crypto', tickSize: 5, tickValue: 25, pointValue: 5, dayMargin: 10000, initMargin: 95000, commission: 6, format: { kind: 'dec', decimals: 0 }, seedPrice: 96500, dailyVol: 0.03, baseVolume: 8 }),
  I({ root: 'MBT', symbol: 'MBTF7', month: 'Jan 2027', name: 'Micro Bitcoin', exchange: 'CME', category: 'Crypto', tickSize: 5, tickValue: 0.5, pointValue: 0.1, dayMargin: 250, initMargin: 1900, commission: 2.5, micro: true, format: { kind: 'dec', decimals: 0 }, seedPrice: 96500, dailyVol: 0.03, baseVolume: 120 }),
  I({ root: 'ETH', symbol: 'ETHF7', month: 'Jan 2027', name: 'Ether', exchange: 'CME', category: 'Crypto', tickSize: 0.5, tickValue: 25, pointValue: 50, dayMargin: 2500, initMargin: 23000, commission: 6, format: { kind: 'dec', decimals: 1 }, seedPrice: 3420, dailyVol: 0.04, baseVolume: 6 }),
  I({ root: 'MET', symbol: 'METF7', month: 'Jan 2027', name: 'Micro Ether', exchange: 'CME', category: 'Crypto', tickSize: 0.5, tickValue: 0.05, pointValue: 0.1, dayMargin: 25, initMargin: 140, commission: 0.5, micro: true, format: { kind: 'dec', decimals: 1 }, seedPrice: 3420, dailyVol: 0.04, baseVolume: 60 }),
]

export const BY_SYMBOL: Record<string, Instrument> = Object.fromEntries(INSTRUMENTS.map((i) => [i.symbol, i]))
export const inst = (symbol: string) => BY_SYMBOL[symbol]
export const CATEGORIES: Category[] = ['Equity Index', 'Energy', 'Metals', 'Interest Rates', 'Currencies', 'Grains', 'Livestock', 'Crypto']

/** Snap a price to the contract's tick grid. */
export const toTick = (symbol: string, price: number) => {
  const t = inst(symbol).tickSize
  return +(Math.round(price / t) * t).toFixed(8)
}

export const ticksBetween = (symbol: string, a: number, b: number) => Math.round((a - b) / inst(symbol).tickSize)

/** Price as traders read it: 6,850.25 · 62.41 · 112'16.5 (Treasuries in 32nds). */
export function fmtPrice(symbol: string, price: number) {
  const f = inst(symbol)?.format ?? { kind: 'dec', decimals: 2 }
  if (f.kind === '32nds') {
    const neg = price < 0
    const p = Math.abs(price)
    const whole = Math.floor(p + 1e-9)
    const thirtySeconds = (p - whole) * 32
    const n = Math.floor(thirtySeconds + 1e-9)
    const frac = Math.round((thirtySeconds - n) * 8) / 8 // halves, quarters and eighths of a 32nd
    const tail = frac > 0 && frac < 1 ? String(frac).slice(1) : ''
    return `${neg ? '-' : ''}${whole}'${String(n + (frac >= 1 ? 1 : 0)).padStart(2, '0')}${tail}`
  }
  return price.toLocaleString('en-US', { minimumFractionDigits: f.decimals, maximumFractionDigits: f.decimals })
}

/** Signed price change in the contract's format. */
export function fmtChange(symbol: string, change: number) {
  const s = fmtPrice(symbol, Math.abs(change))
  return `${change > 0 ? '+' : change < 0 ? '−' : ''}${s}`
}

// ---- CME Globex session (Sun 6:00 PM – Fri 5:00 PM ET, daily halt 5–6 PM ET) ----

function etParts(t: number) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/New_York',
    weekday: 'short',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
  }).formatToParts(new Date(t))
  const get = (k: string) => parts.find((p) => p.type === k)?.value ?? ''
  return { wd: get('weekday'), h: +get('hour') % 24, m: +get('minute') }
}

export function sessionStatus(t = Date.now()) {
  const { wd, h, m } = etParts(t)
  const mins = h * 60 + m
  const halt = mins >= 17 * 60 && mins < 18 * 60
  if (wd === 'Sat') return { open: false, label: 'Closed · opens Sun 6:00 PM ET' }
  if (wd === 'Sun' && mins < 18 * 60) return { open: false, label: 'Closed · opens 6:00 PM ET' }
  if (wd === 'Fri' && mins >= 17 * 60) return { open: false, label: 'Closed · opens Sun 6:00 PM ET' }
  if (halt) return { open: false, label: 'Daily halt · reopens 6:00 PM ET' }
  return { open: true, label: 'Open · closes 5:00 PM ET' }
}

/** CME trading day: a session that opens at 6 PM ET belongs to the next calendar day. */
export function tradingDay(t = Date.now()) {
  const d = new Date(t + 6 * 3600_000)
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(d)
}

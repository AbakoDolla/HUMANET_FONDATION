import { useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import {
  Apple,
  ArrowRight,
  Bitcoin,
  Building2,
  Car,
  Coins,
  DollarSign,
  ExternalLink,
  Hexagon,
  TrendingUp,
} from 'lucide-react'

import { PortalNotice, PortalPageHead } from '@/components/portals/PortalKit'
import type { PortalConfig } from '@/data/portals'

type MarketIcon = ComponentType<{ size?: number | string; 'aria-hidden'?: boolean | 'true' | 'false' }>

export type MarketInstrument = {
  id: string
  symbol: string
  short: string
  name: string
  market: string
  kind: string
  unit: string
  icon: MarketIcon
}

export const marketInstruments: MarketInstrument[] = [
  {
    id: 'gold',
    symbol: 'TVC:GOLD',
    short: 'Or',
    name: 'Or (Gold)',
    market: 'TVC',
    kind: 'Matière première',
    unit: 'USD par once',
    icon: Coins,
  },
  {
    id: 'bitcoin',
    symbol: 'BITSTAMP:BTCUSD',
    short: 'Bitcoin',
    name: 'Bitcoin',
    market: 'Bitstamp',
    kind: 'Crypto-monnaie',
    unit: 'USD',
    icon: Bitcoin,
  },
  {
    id: 'eurusd',
    symbol: 'FX:EURUSD',
    short: 'EUR/USD',
    name: 'Euro / Dollar américain',
    market: 'FX',
    kind: 'Devise',
    unit: 'USD pour 1 EUR',
    icon: DollarSign,
  },
  {
    id: 'spx',
    symbol: 'FOREXCOM:SPXUSD',
    short: 'S&P 500',
    name: 'S&P 500 (CFD)',
    market: 'FOREXCOM',
    kind: 'Indice (CFD)',
    unit: 'points',
    icon: TrendingUp,
  },
  {
    id: 'cac40',
    symbol: 'EURONEXT:PX1',
    short: 'CAC 40',
    name: 'CAC 40',
    market: 'Euronext',
    kind: 'Indice',
    unit: 'points',
    icon: Building2,
  },
  {
    id: 'apple',
    symbol: 'NASDAQ:AAPL',
    short: 'Apple',
    name: 'Apple Inc.',
    market: 'NASDAQ',
    kind: 'Action',
    unit: 'USD par action',
    icon: Apple,
  },
  {
    id: 'tesla',
    symbol: 'NASDAQ:TSLA',
    short: 'Tesla',
    name: 'Tesla Inc.',
    market: 'NASDAQ',
    kind: 'Action',
    unit: 'USD par action',
    icon: Car,
  },
  {
    id: 'ethereum',
    symbol: 'BITSTAMP:ETHUSD',
    short: 'Ethereum',
    name: 'Ethereum',
    market: 'Bitstamp',
    kind: 'Crypto-monnaie',
    unit: 'USD',
    icon: Hexagon,
  },
]

const rangeOptions = [
  { id: '1D', label: '1 J' },
  { id: '5D', label: '5 J' },
  { id: '1M', label: '1 M' },
  { id: '3M', label: '3 M' },
  { id: '6M', label: '6 M' },
  { id: '1Y', label: '1 A' },
  { id: '5Y', label: '5 A' },
  { id: 'ALL', label: 'Max' },
]

function symbolPageUrl(symbol: string) {
  return `https://www.tradingview.com/symbols/${symbol.replace(':', '-')}/`
}

function TradingViewWidget({
  script,
  config,
  label,
}: {
  script: 'advanced-chart' | 'market-overview'
  config: Record<string, unknown>
  label: string
}) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [retryKey, setRetryKey] = useState(0)
  const configText = JSON.stringify(config)

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    let cancelled = false
    let pollId = 0
    let timeoutId = 0

    setStatus('loading')
    host.innerHTML = ''

    const container = document.createElement('div')
    container.className = 'tradingview-widget-container'
    container.style.height = '100%'
    container.style.width = '100%'
    const inner = document.createElement('div')
    inner.className = 'tradingview-widget-container__widget'
    inner.style.height = '100%'
    inner.style.width = '100%'
    container.appendChild(inner)
    host.appendChild(container)

    const currentScript = document.createElement('script')
    currentScript.type = 'text/javascript'
    currentScript.async = true
    currentScript.src = `https://s3.tradingview.com/external-embedding/embed-widget-${script}.js`
    currentScript.text = configText
    currentScript.onerror = () => {
      if (cancelled) return
      window.clearInterval(pollId)
      window.clearTimeout(timeoutId)
      setStatus('error')
    }
    container.appendChild(currentScript)

    pollId = window.setInterval(() => {
      if (cancelled) return
      if (container.querySelector('iframe')) {
        window.clearInterval(pollId)
        window.clearTimeout(timeoutId)
        setStatus('ready')
      }
    }, 400)

    timeoutId = window.setTimeout(() => {
      if (cancelled) return
      if (!container.querySelector('iframe')) setStatus('error')
    }, 15000)

    return () => {
      cancelled = true
      window.clearInterval(pollId)
      window.clearTimeout(timeoutId)
      host.innerHTML = ''
    }
  }, [script, configText, retryKey])

  return (
    <div className="mkt-tv" aria-busy={status === 'loading'}>
      <div ref={hostRef} className="mkt-tv__host" />
      {status === 'loading' && (
        <div className="mkt-tv__state" role="status">
          Chargement de {label}…
        </div>
      )}
      {status === 'error' && (
        <div className="mkt-tv__state mkt-tv__state--error" role="alert">
          <strong>Flux TradingView indisponible</strong>
          <span>Le graphique n’a pas pu être chargé. Vérifiez votre connexion, puis réessayez.</span>
          <button type="button" className="mkt-retry" onClick={() => setRetryKey((value) => value + 1)}>
            Réessayer
          </button>
        </div>
      )}
    </div>
  )
}

function useAdvancedChartConfig(instrument: MarketInstrument, range: string) {
  return useMemo(
    () => ({
      autosize: true,
      symbol: instrument.symbol,
      range,
      timezone: 'Europe/Paris',
      theme: 'dark',
      style: '1',
      locale: 'fr',
      backgroundColor: '#070b14',
      gridColor: 'rgba(255, 255, 255, 0.07)',
      hide_side_toolbar: false,
      allow_symbol_change: true,
      details: true,
      withdateranges: false,
      calendar: false,
      save_image: false,
      studies: [],
      support_host: 'https://www.tradingview.com',
    }),
    [instrument.symbol, range],
  )
}

function useWatchlistConfig() {
  return useMemo(
    () => ({
      colorTheme: 'dark',
      dateRange: '1D',
      showChart: false,
      locale: 'fr',
      width: '100%',
      height: 430,
      isTransparent: true,
      showSymbolLogo: true,
      showFloatingTooltip: true,
      backgroundColor: '#070b14',
      tabs: [
        {
          title: 'Marchés suivis',
          originalTitle: 'Marchés suivis',
          symbols: marketInstruments.map((instrument) => ({ s: instrument.symbol, d: instrument.short })),
        },
      ],
    }),
    [],
  )
}

export function MarketTerminalPanel({ portal }: { portal: PortalConfig }) {
  const [instrumentId, setInstrumentId] = useState('gold')
  const [range, setRange] = useState('1D')
  const active = marketInstruments.find((instrument) => instrument.id === instrumentId) ?? marketInstruments[0]
  const ActiveIcon = active.icon
  const chartConfig = useAdvancedChartConfig(active, range)
  const watchConfig = useWatchlistConfig()

  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Terminal boursier"
        title="Terminal boursier H-TRADE"
        description="Graphiques en chandeliers, cours et variations réelles. Source : TradingView. Aucun ordre réel n’est transmis."
      />

      <PortalNotice tone="info" title="Données de marché réelles · Source : TradingView">
        <p>
          Les graphiques, les cours et les variations proviennent de TradingView et des places de cotation
          affichées. Certains cours peuvent être différés selon la bourse. La période, l’unité et la devise sont
          indiquées dans le graphique et sous celui-ci.
        </p>
      </PortalNotice>

      <section className="mkt-terminal" aria-label="Terminal boursier">
        <div className="mkt-terminal__top">
          <div className="mkt-instrument">
            <span className={`mkt-instrument__icon mkt-instrument__icon--${active.id}`} aria-hidden="true">
              <ActiveIcon size={22} />
            </span>
            <div>
              <span className="mkt-terminal__eyebrow">Terminal boursier</span>
              <h2>{active.name}</h2>
              <p>{active.market} · {active.symbol} · {active.kind}</p>
            </div>
          </div>
          <span className="mkt-live"><span className="mkt-live__dot" aria-hidden="true" /> Flux TradingView</span>
        </div>

        <div className="mkt-symbols" role="tablist" aria-label="Choisir un instrument">
          {marketInstruments.map((instrument) => {
            const Icon = instrument.icon
            const selected = instrument.id === instrumentId
            return (
              <button
                key={instrument.id}
                type="button"
                role="tab"
                aria-selected={selected}
                className={`mkt-symbol${selected ? ' is-active' : ''}`}
                onClick={() => setInstrumentId(instrument.id)}
              >
                <Icon size={14} aria-hidden="true" />
                {instrument.short}
              </button>
            )
          })}
        </div>

        <div className="mkt-terminal__body">
          <div className="mkt-chart">
            <div className="mkt-chart__frame">
              <TradingViewWidget script="advanced-chart" config={chartConfig} label="du graphique réel" />
            </div>

            <div className="mkt-ranges" role="group" aria-label="Période affichée">
              {rangeOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  className={`mkt-range${option.id === range ? ' is-active' : ''}`}
                  aria-pressed={option.id === range}
                  onClick={() => setRange(option.id)}
                >
                  {option.label}
                </button>
              ))}
              <span className="mkt-ranges__unit">Unité : {active.unit}</span>
            </div>

            <div className="mkt-orderbar">
              <button type="button" className="mkt-orderbar__btn" disabled aria-disabled="true">
                Trading non connecté
              </button>
              <p>
                Aucun courtier ni portefeuille n’est relié à H-TRADE. Le terminal sert uniquement à observer des
                marchés réels.
              </p>
              <a
                className="mkt-ext"
                href={symbolPageUrl(active.symbol)}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ouvrir sur TradingView <ExternalLink size={13} aria-hidden="true" />
              </a>
            </div>
          </div>

          <aside className="mkt-watch" aria-label="Liste de surveillance">
            <div className="mkt-watch__head">
              <span className="mkt-terminal__eyebrow">Liste de surveillance</span>
              <h3>Marchés suivis</h3>
            </div>
            <div className="mkt-watch__frame">
              <TradingViewWidget script="market-overview" config={watchConfig} label="de la liste de surveillance" />
            </div>
            <p className="mkt-source">
              Source : TradingView · Variation sur 1 jour · Devise selon l’instrument.
            </p>
          </aside>
        </div>
      </section>

      <PortalNotice tone="warning" title="Avertissement sur les risques">
        <p>
          Les marchés financiers présentent un risque de perte. Les informations affichées ont un but pédagogique.
          Aucune opération réelle, aucun ordre et aucun paiement ne sont activés sur cette plateforme.
        </p>
      </PortalNotice>
    </>
  )
}

export function MarketInstrumentsPanel({ portal }: { portal: PortalConfig }) {
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Marchés"
        title="Marchés et instruments"
        description="Instruments suivis dans le terminal boursier. Les cours et les graphiques réels sont fournis par TradingView."
      />

      <PortalNotice tone="info" title="Source de marché : TradingView">
        <p>
          Chaque fiche indique le symbole complet utilisé par TradingView, la place de cotation et le type
          d’instrument. Les cours ne sont pas inventés par la plateforme.
        </p>
      </PortalNotice>

      <div className="mkt-grid">
        {marketInstruments.map((instrument) => {
          const Icon = instrument.icon
          return (
            <article className="mkt-card" key={instrument.id}>
              <span className={`mkt-instrument__icon mkt-instrument__icon--${instrument.id}`} aria-hidden="true">
                <Icon size={20} />
              </span>
              <div>
                <strong>{instrument.name}</strong>
                <span>{instrument.market} · {instrument.symbol}</span>
                <small>{instrument.kind} · Unité : {instrument.unit}</small>
                <a
                  className="mkt-ext"
                  href={symbolPageUrl(instrument.symbol)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Fiche TradingView <ExternalLink size={12} aria-hidden="true" />
                </a>
              </div>
            </article>
          )
        })}
      </div>

      <div className="portal-link-row">
        <a className="portal-btn" href={`#portail/${portal.slug}/terminal`}>
          Ouvrir le terminal boursier <ArrowRight size={14} aria-hidden="true" />
        </a>
      </div>

      <PortalNotice tone="warning" title="Aucun ordre ni portefeuille">
        <p>
          Les instruments sont affichés à titre d’observation et de formation. Aucun compte de courtage, aucun
          portefeuille et aucune opération financière ne sont connectés.
        </p>
      </PortalNotice>
    </>
  )
}

export function MarketWatchlistPanel({ portal }: { portal: PortalConfig }) {
  const watchConfig = useWatchlistConfig()
  return (
    <>
      <PortalPageHead
        portal={portal}
        label="Liste de surveillance"
        title="Liste de surveillance"
        description="Instruments suivis avec leurs cours réels et leur variation sur une journée. Source : TradingView."
      />

      <PortalNotice tone="info" title="Cours réels fournis par TradingView">
        <p>
          Les cours peuvent être différés selon la place de cotation. Aucune valeur n’est simulée. Pour afficher
          le graphique en chandeliers, ouvrez le terminal boursier.
        </p>
      </PortalNotice>

      <section className="portal-panel mkt-watch-panel">
        <div className="mkt-watch__head">
          <span className="mkt-terminal__eyebrow">Liste de surveillance</span>
          <h2>Marchés suivis</h2>
        </div>
        <div className="mkt-watch__frame mkt-watch__frame--page">
          <TradingViewWidget script="market-overview" config={watchConfig} label="de la liste de surveillance" />
        </div>
        <div className="portal-link-row">
          <a className="portal-btn" href={`#portail/${portal.slug}/terminal`}>
            Ouvrir le terminal boursier <ArrowRight size={14} aria-hidden="true" />
          </a>
        </div>
        <p className="mkt-source">Source : TradingView · Variation sur 1 jour · Devise selon l’instrument.</p>
      </section>
    </>
  )
}

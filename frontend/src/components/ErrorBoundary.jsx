import React from 'react'
import Logo from './Logo.jsx'

// If anything in the UI crashes, show a calm recovery screen instead of a blank page.
export default class ErrorBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(err, info) { console.error('[AnnaChakra] UI error', err, info?.componentStack) }
  reset = () => {
    try { localStorage.removeItem('ac-session') } catch { /* storage blocked */ }
    location.reload()
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div role="alert" style={{ minHeight: '100dvh', display: 'grid', placeItems: 'center', padding: 24, background: 'var(--bg)', color: 'var(--tx)', textAlign: 'center' }}>
        <div style={{ maxWidth: 360, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
          <Logo size={56} />
          <h1 style={{ fontFamily: 'var(--fh)', fontSize: 22, fontWeight: 800 }}>Something went wrong</h1>
          <p style={{ color: 'var(--tx2)', fontSize: 14.5, lineHeight: 1.6 }}>Your scans are safe on this phone. Reload to carry on where you left off.</p>
          <button className="btn btn-primary" style={{ width: '100%' }} onClick={this.reset}>Reload AnnaChakra</button>
        </div>
      </div>
    )
  }
}

// One card failing (a bad price row, an odd AI reply) must not take the whole app down with it
export class PanelBoundary extends React.Component {
  constructor(props) { super(props); this.state = { failed: false } }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(err, info) { console.error('[AnnaChakra] card error', err, info?.componentStack) }
  render() {
    if (!this.state.failed) return this.props.children
    return <div className="panel" role="alert"><p className="muted" style={{ fontSize: 14 }}>{this.props.message}</p></div>
  }
}

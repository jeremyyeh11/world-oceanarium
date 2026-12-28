import { Component } from 'react'
import { MISSING_CODE } from '../utils/missingCode'
import '../styles/load-error.css'

// Around the parts of the app that download as files of their own (App.jsx): one that cannot be
// fetched would otherwise take the whole page down. React never asks for a failed file again, so
// the way back is a reload; `onClose`, when given, puts the visitor back where they were.
export default class LoadErrorBoundary extends Component {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    const { title, onClose } = this.props
    return (
      <div className="load-error" role="alertdialog" aria-modal="true" aria-labelledby="load-error-title" aria-describedby="load-error-copy">
        <div className="load-error-card crt-panel">
          <h2 id="load-error-title" className="load-error-title">{title}</h2>
          <p id="load-error-copy" className="load-error-copy">{MISSING_CODE}</p>
          <div className="load-error-actions">
            <button type="button" className="crt-button crt-button--lumen" autoFocus onClick={() => window.location.reload()}>Reload</button>
            {onClose && <button type="button" className="crt-button" onClick={onClose}>Close</button>}
          </div>
        </div>
      </div>
    )
  }
}

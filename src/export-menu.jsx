import { createElement as h, useEffect, useRef, useState } from 'react'

function ExportIcon({ size = 14 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <path d="M12 3v12" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 20h14" />
    </svg>
  )
}

/**
 * Split export control. The main Export button always exports HTML (the
 * default), while the caret opens the explicit HTML / PowerPoint / PDF menu.
 */
export function ExportControl({ t, onExport, exporting = false }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const mainRef = useRef(null)
  const menuRef = useRef(null)
  const wasExportingRef = useRef(false)

  useEffect(() => {
    if (exporting) setOpen(false)
  }, [exporting])

  useEffect(() => {
    if (exporting) {
      wasExportingRef.current = true
      return
    }
    if (!wasExportingRef.current) return
    wasExportingRef.current = false
    const active = document.activeElement
    if (!active || active === document.body || wrapRef.current?.contains(active)) mainRef.current?.focus()
  }, [exporting])

  useEffect(() => {
    if (!open) return undefined
    const focusFirst = window.setTimeout(() => {
      menuRef.current?.querySelector('[role="menuitem"]')?.focus()
    }, 0)
    const onPointerDown = (event) => {
      if (!wrapRef.current?.contains(event.target)) setOpen(false)
    }
    const onKeyDown = (event) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
      mainRef.current?.focus()
    }
    document.addEventListener('pointerdown', onPointerDown, true)
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      window.clearTimeout(focusFirst)
      document.removeEventListener('pointerdown', onPointerDown, true)
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  function choose(format) {
    if (exporting) return
    setOpen(false)
    onExport?.(format)
    window.setTimeout(() => mainRef.current?.focus(), 0)
  }

  return (
    <div className="mp-export-wrap" ref={wrapRef}>
      <button
        ref={mainRef}
        type="button"
        className="mp-deck-export-button"
        onClick={() => choose('html')}
        disabled={exporting}
        aria-label={t('exportHtmlDefault')}
        title={t('exportHtmlDefaultHint')}
      >
        {exporting ? <span className="mp-export-spinner" aria-hidden="true" /> : <ExportIcon size={13} />}
        <span className="mp-export-label">{exporting ? t('exportingButton') : t('exportButton')}</span>
      </button>
      <button
        type="button"
        className="mp-deck-export-caret"
        aria-label={t('exportOptionsLabel')}
        title={t('exportOptionsLabel')}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls="mp-export-menu"
        onClick={() => setOpen((value) => !value)}
        disabled={exporting}
      >
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div className="mp-export-menu" id="mp-export-menu" role="menu" aria-label={t('exportMenuLabel')} ref={menuRef}>
          <button type="button" role="menuitem" className="mp-export-option is-default" onClick={() => choose('html')}>
            <span className="mp-export-option-icon" aria-hidden="true">HTML</span>
            <span className="mp-export-option-copy">
              <strong>{t('exportHtmlOption')}</strong>
              <span>{t('exportHtmlOptionHint')}</span>
            </span>
            <span className="mp-export-default-badge">{t('exportDefaultBadge')}</span>
          </button>
          <button type="button" role="menuitem" className="mp-export-option" onClick={() => choose('pptx')}>
            <span className="mp-export-option-icon is-pptx" aria-hidden="true">PPTX</span>
            <span className="mp-export-option-copy">
              <strong>{t('exportPptxOption')}</strong>
              <span>{t('exportPptxOptionHint')}</span>
            </span>
          </button>
          <button type="button" role="menuitem" className="mp-export-option" onClick={() => choose('pdf')}>
            <span className="mp-export-option-icon is-pdf" aria-hidden="true">PDF</span>
            <span className="mp-export-option-copy">
              <strong>{t('exportPdfOption')}</strong>
              <span>{t('exportPdfOptionHint')}</span>
            </span>
          </button>
        </div>
      )}
    </div>
  )
}

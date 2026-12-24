import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

const toDate = (value) => {
  if (!value) return new Date()
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}
const toISO = (date) => [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')

export default function CalendarDatePicker({ value, onChange, language = 'th', min, max, label }) {
  const [open, setOpen] = useState(false)
  const [popoverStyle, setPopoverStyle] = useState(null)
  const [visibleMonth, setVisibleMonth] = useState(() => {
    const date = toDate(value)
    return new Date(date.getFullYear(), date.getMonth(), 1)
  })
  const rootRef = useRef(null)
  const popoverRef = useRef(null)
  const selected = value ? toDate(value) : null
  const today = toISO(new Date())
  const monthLabel = new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { month: 'long', year: 'numeric' }).format(visibleMonth)
  const weekdays = language === 'th' ? ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'] : ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const days = useMemo(() => {
    const first = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), 1)
    const start = first.getDay()
    const count = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth() + 1, 0).getDate()
    return [...Array(start).fill(null), ...Array.from({ length: count }, (_, index) => index + 1)]
  }, [visibleMonth])
  const displayValue = selected
    ? new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric' }).format(selected)
    : (language === 'th' ? 'เลือกวันที่' : 'Select a date')

  useEffect(() => {
    const handlePointer = (event) => {
      if (!rootRef.current?.contains(event.target) && !popoverRef.current?.contains(event.target)) setOpen(false)
    }
    const handleKey = (event) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('pointerdown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [])

  useEffect(() => {
    if (value) setVisibleMonth(new Date(selected.getFullYear(), selected.getMonth(), 1))
  }, [value])

  const shiftMonth = (amount) => setVisibleMonth(current => new Date(current.getFullYear(), current.getMonth() + amount, 1))
  const isDisabled = (iso) => (min && iso < min) || (max && iso > max)
  const toggleOpen = () => {
    if (open) {
      setOpen(false)
      return
    }
    const bounds = rootRef.current?.getBoundingClientRect()
    const popoverWidth = Math.min(320, window.innerWidth - 32)
    const left = bounds ? Math.max(16, Math.min(bounds.left, window.innerWidth - popoverWidth - 16)) : 16
    const roomBelow = bounds ? window.innerHeight - bounds.bottom : window.innerHeight
    const roomAbove = bounds ? bounds.top : 0
    const openAbove = roomBelow < 390 && roomAbove > roomBelow
    const estimatedHeight = Math.min(390, window.innerHeight - 24)
    const top = openAbove && bounds
      ? Math.max(12, bounds.top - estimatedHeight - 9)
      : Math.min((bounds?.bottom || 0) + 9, window.innerHeight - estimatedHeight - 12)
    setPopoverStyle({ top, left, width: popoverWidth, maxHeight: window.innerHeight - 24 })
    setOpen(true)
  }

  const popover = open && (
    <div ref={popoverRef} className="calendar-picker-popover is-fixed" style={popoverStyle} role="dialog" aria-label={language === 'th' ? 'เลือกวันที่' : 'Choose a date'}>
      <div className="calendar-picker-header">
        <button type="button" className="calendar-month-nav" aria-label={language === 'th' ? 'เดือนก่อนหน้า' : 'Previous month'} onClick={() => shiftMonth(-1)}>‹</button>
        <div className="calendar-month-title">{monthLabel}</div>
        <button type="button" className="calendar-month-nav" aria-label={language === 'th' ? 'เดือนถัดไป' : 'Next month'} onClick={() => shiftMonth(1)}>›</button>
      </div>
      <div className="calendar-weekdays">{weekdays.map(day => <span key={day}>{day}</span>)}</div>
      <div className="calendar-days">
        {days.map((day, index) => {
          if (!day) return <span className="calendar-day-empty" key={`empty-${index}`} />
          const date = new Date(visibleMonth.getFullYear(), visibleMonth.getMonth(), day)
          const iso = toISO(date)
          const active = iso === value
          const isToday = iso === today
          const disabled = isDisabled(iso)
          return <button key={iso} type="button" className={['calendar-day', active && 'is-selected', isToday && 'is-today'].filter(Boolean).join(' ')} disabled={disabled} aria-pressed={active} onClick={() => { onChange(iso); setOpen(false) }}>{day}</button>
        })}
      </div>
      <div className="calendar-picker-footer">
        <span>{language === 'th' ? 'เลือกวันที่ต้องการ' : 'Select your date'}</span>
        <button type="button" onClick={() => { onChange(today); setOpen(false) }} disabled={isDisabled(today)}>{language === 'th' ? 'วันนี้' : 'Today'}</button>
      </div>
    </div>
  )

  return (
    <div className="calendar-picker" ref={rootRef}>
      <button type="button" className="calendar-picker-trigger" aria-label={label || displayValue} aria-haspopup="dialog" aria-expanded={open} onClick={toggleOpen}>
        <span className="calendar-picker-icon" aria-hidden="true">▦</span>
        <span className={value ? 'calendar-picker-value' : 'calendar-picker-placeholder'}>{displayValue}</span>
        <span className="calendar-picker-chevron" aria-hidden="true">⌄</span>
      </button>
      {open && createPortal(popover, document.body)}
    </div>
  )
}

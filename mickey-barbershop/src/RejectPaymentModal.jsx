import { useEffect, useRef, useState } from 'react'

export default function RejectPaymentModal({ open, payment, loading = false, onCancel, onConfirm, tr }) {
  const [note, setNote] = useState('')
  const textareaRef = useRef(null)
  const modalRef = useRef(null)
  const previousFocusRef = useRef(null)
  const t = (th, en) => tr ? tr(th, en) : th

  useEffect(() => {
    if (!open) {
      setNote('')
      return
    }
    previousFocusRef.current = document.activeElement
    textareaRef.current?.focus()
    return () => {
      if (previousFocusRef.current?.isConnected) previousFocusRef.current.focus()
    }
  }, [open])

  useEffect(() => {
    if (!open) return undefined
    const handleKeyDown = (event) => {
      if (event.key === 'Escape' && !loading) onCancel()
      if (event.key !== 'Tab') return
      const focusable = modalRef.current?.querySelectorAll('button:not(:disabled), textarea:not(:disabled)')
      if (!focusable?.length) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, loading, onCancel])

  if (!open || !payment) return null

  function submit(event) {
    event.preventDefault()
    onConfirm(note.trim())
  }

  return <div className="payment-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !loading) onCancel() }}>
    <section ref={modalRef} className="payment-modal" role="dialog" aria-modal="true" aria-labelledby="reject-payment-title" aria-describedby="reject-payment-summary">
      <div className="payment-modal-header">
        <div><span className="gold-text">REJECT PAYMENT</span><h3 id="reject-payment-title">{t('ปฏิเสธสลิปการชำระเงิน', 'Reject payment slip')}</h3></div>
        <button type="button" className="payment-modal-close" onClick={onCancel} disabled={loading} aria-label={t('ปิดหน้าต่าง', 'Close dialog')}>×</button>
      </div>
      <p id="reject-payment-summary" className="payment-modal-summary">{payment.booking?.booking_code || payment.booking_id} · ฿{Number(payment.amount_thb).toLocaleString('th-TH')}</p>
      <form onSubmit={submit}>
        <label className="payment-modal-field">{t('เหตุผลที่ปฏิเสธ (ไม่บังคับ)', 'Reason for rejection (optional)')}
          <textarea ref={textareaRef} value={note} onChange={(event) => setNote(event.target.value)} rows="4" maxLength="500" placeholder={t('เช่น ยอดเงินไม่ตรงกับยอดมัดจำ หรือรูปสลิปไม่ชัด', 'For example, the amount does not match or the slip is unclear')} disabled={loading} />
        </label>
        <div className="payment-modal-actions"><button type="button" className="secondary" onClick={onCancel} disabled={loading}>{t('ยกเลิก', 'Cancel')}</button><button type="submit" disabled={loading}>{loading ? t('กำลังบันทึก...', 'Saving...') : t('ยืนยันการปฏิเสธ', 'Confirm rejection')}</button></div>
      </form>
    </section>
  </div>
}

import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import RejectPaymentModal from './RejectPaymentModal'

const initialSettings = { enabled: false, promptpay_id: '' }

export function OwnerPaymentSettings({ tr }) {
  const [settings, setSettings] = useState(initialSettings)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const t = (th, en) => tr ? tr(th, en) : th

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase.from('payment_settings').select('enabled,promptpay_id').eq('id', true).maybeSingle()
    if (error) setMessage(error.message)
    else if (data) setSettings({ ...initialSettings, ...data })
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  async function save(event) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    try {
      const promptpayId = settings.promptpay_id.trim()
      if (settings.enabled && !promptpayId) {
        throw new Error(t('\u0e01\u0e23\u0e38\u0e13\u0e32\u0e01\u0e23\u0e2d\u0e01 PromptPay ID', 'PromptPay ID is required when PromptPay is enabled.'))
      }
      const { error } = await supabase.from('payment_settings').upsert({
        id: true,
        enabled: Boolean(settings.enabled),
        promptpay_id: promptpayId || null,
        updated_at: new Date().toISOString(),
      })
      if (error) throw error
      setMessage(t('\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e01\u0e32\u0e23\u0e15\u0e31\u0e49\u0e07\u0e04\u0e48\u0e32 PromptPay \u0e41\u0e25\u0e49\u0e27', 'PromptPay settings saved.'))
    } catch (error) {
      setMessage(error.message)
    } finally {
      setSaving(false)
    }
  }

  return <section className="payment-card auth-card">
    <span className="gold-text">PROMPTPAY SETTINGS</span>
    <h3>{t('\u0e15\u0e31\u0e49\u0e07\u0e04\u0e48\u0e32\u0e01\u0e32\u0e23\u0e42\u0e2d\u0e19\u0e01\u0e48\u0e2d\u0e19\u0e08\u0e2d\u0e07', 'Pre-booking PromptPay settings')}</h3>
    <form className="payment-settings-form" onSubmit={save}>
      <label className="payment-toggle"><input type="checkbox" checked={Boolean(settings.enabled)} onChange={(event) => setSettings((prev) => ({ ...prev, enabled: event.target.checked }))} disabled={loading || saving} /> {t('\u0e40\u0e1b\u0e34\u0e14\u0e43\u0e2b\u0e49\u0e0a\u0e33\u0e23\u0e30\u0e40\u0e07\u0e34\u0e19\u0e40\u0e15\u0e47\u0e21\u0e08\u0e33\u0e19\u0e27\u0e19\u0e1c\u0e48\u0e32\u0e19 PromptPay \u0e01\u0e48\u0e2d\u0e19\u0e08\u0e2d\u0e07', 'Enable full payment via PromptPay before booking')}</label>
      <label>{t('\u0e23\u0e2b\u0e31\u0e2a PromptPay (\u0e40\u0e1a\u0e2d\u0e23\u0e4c\u0e42\u0e17\u0e23\u0e2b\u0e23\u0e37\u0e2d\u0e40\u0e25\u0e02\u0e1a\u0e31\u0e15\u0e23\u0e1b\u0e23\u0e30\u0e0a\u0e32\u0e0a\u0e19)', 'PromptPay ID (phone or national ID)')}<input value={settings.promptpay_id || ''} onChange={(event) => setSettings((prev) => ({ ...prev, promptpay_id: event.target.value }))} placeholder="08XXXXXXXX" disabled={saving} /></label>
      <p className="booking-note">{t('\u0e40\u0e21\u0e37\u0e48\u0e2d\u0e40\u0e1b\u0e34\u0e14\u0e23\u0e30\u0e1a\u0e1a QR \u0e08\u0e30\u0e04\u0e33\u0e19\u0e27\u0e13\u0e22\u0e2d\u0e14\u0e40\u0e15\u0e47\u0e21\u0e15\u0e32\u0e21\u0e23\u0e32\u0e04\u0e32\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23\u0e17\u0e35\u0e48\u0e25\u0e39\u0e01\u0e04\u0e49\u0e32\u0e40\u0e25\u0e37\u0e2d\u0e01 \u0e40\u0e21\u0e37\u0e48\u0e2d\u0e1b\u0e34\u0e14\u0e23\u0e30\u0e1a\u0e1a QR \u0e08\u0e30\u0e08\u0e2d\u0e07\u0e44\u0e14\u0e49\u0e42\u0e14\u0e22\u0e44\u0e21\u0e48\u0e15\u0e49\u0e2d\u0e07\u0e42\u0e2d\u0e19\u0e01\u0e48\u0e2d\u0e19 \u0e41\u0e25\u0e30\u0e0a\u0e33\u0e23\u0e30\u0e17\u0e35\u0e48\u0e23\u0e49\u0e32\u0e19', 'When enabled, the QR amount is calculated from the selected service price. When disabled, customers can book without pre-paying and settle at the shop.')}</p>
      <button type="submit" disabled={loading || saving}>{saving ? t('\u0e01\u0e33\u0e25\u0e31\u0e07\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01...', 'Saving...') : t('\u0e1a\u0e31\u0e19\u0e17\u0e36\u0e01\u0e01\u0e32\u0e23\u0e15\u0e31\u0e49\u0e07\u0e04\u0e48\u0e32', 'Save settings')}</button>
    </form>
    {message && <p className="auth-message" role="alert">{message}</p>}
  </section>
}

export default function OwnerPaymentReview({ tr }) {
  const now = new Date()
  const localMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
  const [payments, setPayments] = useState([])
  const [paymentHistory, setPaymentHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [reviewing, setReviewing] = useState('')
  const [message, setMessage] = useState('')
  const [rejectTarget, setRejectTarget] = useState(null)
  const [selectedMonth, setSelectedMonth] = useState(localMonth)
  const [selectedDay, setSelectedDay] = useState('all')
  const [historyStatus, setHistoryStatus] = useState('all')
  const t = (th, en) => tr ? tr(th, en) : th

  const monthBounds = (month) => {
    const [year, monthNumber] = month.split('-').map(Number)
    return {
      start: new Date(year, monthNumber - 1, 1).toISOString(),
      end: new Date(year, monthNumber, 1).toISOString(),
      days: new Date(year, monthNumber, 0).getDate(),
    }
  }

  const load = useCallback(async () => {
    setLoading(true)
    setMessage('')
    try {
      const bounds = monthBounds(selectedMonth)
      const [{ data, error }, { data: historyData, error: historyError }] = await Promise.all([
        supabase.from('booking_payments').select('id,booking_id,amount_thb,method,status,slip_path,note,submitted_at').eq('method', 'PromptPay').eq('status', 'Submitted').order('submitted_at', { ascending: true }),
        supabase.from('booking_payments').select('id,booking_id,amount_thb,method,status,slip_path,note,submitted_at,reviewed_by,reviewed_at').eq('method', 'PromptPay').in('status', ['Approved', 'Rejected', 'Expired']).gte('reviewed_at', bounds.start).lt('reviewed_at', bounds.end).order('reviewed_at', { ascending: false }).limit(1000),
      ])
      if (error) throw error
      if (historyError) throw historyError
      const enrichPayments = async (rows) => Promise.all((rows || []).map(async (payment) => {
        const { data: booking } = await supabase.from('bookings').select('booking_code,starts_at,service_name_snapshot,status,payment_status,customers(full_name,phone)').eq('id', payment.booking_id).maybeSingle()
        let slipUrl = ''
        if (payment.slip_path) {
          const { data: signed } = await supabase.storage.from('payment-slips').createSignedUrl(payment.slip_path, 300)
          slipUrl = signed?.signedUrl || ''
        }
        return { ...payment, booking, slipUrl }
      }))
      const [enriched, enrichedHistory] = await Promise.all([enrichPayments(data), enrichPayments(historyData)])
      setPayments(enriched)
      setPaymentHistory(enrichedHistory)
    } catch (error) { setMessage(error.message) } finally { setLoading(false) }
  }, [selectedMonth])
  useEffect(() => { load() }, [load])

  async function review(payment, decision, note = '') {
    setReviewing(payment.id); setMessage('')
    try {
      const { error } = await supabase.rpc('owner_review_booking_payment', { p_payment_id: payment.id, p_decision: decision, p_note: note })
      if (error) throw error
      setMessage(decision === 'approve' ? t('อนุมัติการชำระเงินแล้ว', 'Payment approved.') : t('ปฏิเสธการชำระเงินแล้ว', 'Payment rejected.'))
      if (decision === 'reject') setRejectTarget(null)
      await load()
    } catch (error) { setMessage(error.message) } finally { setReviewing('') }
  }

  const dayKey = (value) => value ? new Date(value).toLocaleDateString('en-CA') : ''
  const monthRows = paymentHistory
  const dayRows = selectedDay === 'all'
    ? monthRows
    : monthRows.filter((payment) => dayKey(payment.reviewed_at).endsWith('-' + String(selectedDay).padStart(2, '0')))
  const visibleHistory = historyStatus === 'all'
    ? dayRows
    : dayRows.filter((payment) => payment.status === historyStatus)
  const countFor = (status) => monthRows.filter((payment) => payment.status === status).length
  const moneyFor = (status) => monthRows.filter((payment) => payment.status === status).reduce((sum, payment) => sum + Number(payment.amount_thb || 0), 0)
  const statusLabel = (status) => status === 'Approved'
    ? t('\u0e2d\u0e19\u0e38\u0e21\u0e31\u0e15\u0e34\u0e41\u0e25\u0e49\u0e27', 'Approved')
    : status === 'Rejected'
      ? t('\u0e44\u0e21\u0e48\u0e2d\u0e19\u0e38\u0e21\u0e31\u0e15\u0e34', 'Rejected')
      : status === 'Expired'
        ? t('\u0e2b\u0e21\u0e14\u0e2d\u0e32\u0e22\u0e38', 'Expired')
        : status || '-'
  const bookingStatusLabel = (status) => ({
    Pending: t('\u0e23\u0e2d\u0e22\u0e37\u0e19\u0e22\u0e31\u0e19', 'Pending'),
    Confirmed: t('\u0e22\u0e37\u0e19\u0e22\u0e31\u0e19\u0e41\u0e25\u0e49\u0e27', 'Confirmed'),
    'Checked In': t('\u0e40\u0e0a\u0e47\u0e01\u0e2d\u0e34\u0e19\u0e41\u0e25\u0e49\u0e27', 'Checked In'),
    'In Progress': t('\u0e01\u0e33\u0e25\u0e31\u0e07\u0e43\u0e2b\u0e49\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23', 'In Progress'),
    Completed: t('\u0e40\u0e2a\u0e23\u0e47\u0e08\u0e2a\u0e34\u0e49\u0e19', 'Completed'),
    Cancelled: t('\u0e22\u0e01\u0e40\u0e25\u0e34\u0e01\u0e41\u0e25\u0e49\u0e27', 'Cancelled'),
    Expired: t('\u0e2b\u0e21\u0e14\u0e2d\u0e32\u0e22\u0e38', 'Expired'),
    'No Show': t('\u0e44\u0e21\u0e48\u0e21\u0e32\u0e15\u0e32\u0e21\u0e19\u0e31\u0e14', 'No Show'),
  })[status] || status || '-'
  const bookingPaymentStatusLabel = (status) => ({
    Unpaid: t('\u0e22\u0e31\u0e07\u0e44\u0e21\u0e48\u0e0a\u0e33\u0e23\u0e30', 'Unpaid'),
    Submitted: t('\u0e2a\u0e48\u0e07\u0e2b\u0e25\u0e31\u0e01\u0e10\u0e32\u0e19\u0e41\u0e25\u0e49\u0e27', 'Submitted'),
    Paid: t('\u0e0a\u0e33\u0e23\u0e30\u0e41\u0e25\u0e49\u0e27', 'Paid'),
    Rejected: t('\u0e44\u0e21\u0e48\u0e2d\u0e19\u0e38\u0e21\u0e31\u0e15\u0e34', 'Rejected'),
    Expired: t('\u0e2b\u0e21\u0e14\u0e40\u0e27\u0e25\u0e32\u0e16\u0e37\u0e2d\u0e04\u0e34\u0e27', 'Hold expired'),
    Refunded: t('\u0e04\u0e37\u0e19\u0e40\u0e07\u0e34\u0e19\u0e41\u0e25\u0e49\u0e27', 'Refunded'),
  })[status] || status || '-'

  return <section className="payment-card auth-card">
    <div className="payment-review-heading">
      <div><span className="gold-text">PAYMENT REVIEW</span><h3>{t('คิวตรวจสอบสลิป', 'Payment review queue')}</h3><p className="payment-note">{t('รายการที่ลูกค้าส่งสลิปแล้วและรอการตรวจสอบ', 'Submitted slips waiting for owner review.')}</p></div>
      <button type="button" className="schedule-refresh-button" onClick={load} disabled={loading}>{t('รีเฟรช', 'Refresh')}</button>
    </div>
    <div className="payment-review-list">
      {payments.map((payment) => <article className="payment-review-item" key={payment.id}>
        <div><strong>{payment.booking?.booking_code || payment.booking_id}</strong><p>{payment.booking?.customers?.full_name || '-'} · {payment.booking?.customers?.phone || '-'}</p><p>{payment.booking?.service_name_snapshot || '-'} · ฿{Number(payment.amount_thb).toLocaleString('th-TH')}</p><p>{payment.submitted_at ? new Date(payment.submitted_at).toLocaleString('th-TH') : '-'}</p></div>
        {payment.slipUrl ? <a href={payment.slipUrl} target="_blank" rel="noreferrer">{t('เปิดสลิป', 'Open slip')}</a> : <span>{t('ไม่พบไฟล์สลิป', 'Slip unavailable')}</span>}
        <div className="payment-review-actions"><button type="button" onClick={() => review(payment, 'approve')} disabled={reviewing === payment.id}>{t('อนุมัติ', 'Approve')}</button><button type="button" className="secondary" onClick={() => setRejectTarget(payment)} disabled={reviewing === payment.id}>{t('ไม่อนุมัติ', 'Reject')}</button></div>
      </article>)}
      {!loading && payments.length === 0 && <p className="booking-note">{t('ไม่มีสลิปรอตรวจสอบในขณะนี้', 'No slips are waiting for review.')}</p>}
    </div>

    <div className="payment-history-heading">
      <div><span className="gold-text">PAYMENT HISTORY</span><h3>{t('ประวัติการตรวจสอบสลิป', 'Slip review history')}</h3><p className="payment-note">{t('เลือกเดือน วัน และประเภทผลการตรวจสอบ', 'Filter by month, day and review result.')}</p></div>
      <span className="payment-history-count">{visibleHistory.length} {t('รายการที่แสดง', 'records shown')}</span>
    </div>

    <div className="payment-history-filters">
      <label className="payment-filter-field"><span>{t('เดือน', 'Month')}</span><input type="month" value={selectedMonth} onChange={(event) => { setSelectedMonth(event.target.value); setSelectedDay('all') }} /></label>
      <label className="payment-filter-field"><span>{t('รายวัน', 'Day')}</span><select value={selectedDay} onChange={(event) => setSelectedDay(event.target.value)}><option value="all">{t('ทุกวันในเดือน', 'All days')}</option>{Array.from({ length: monthBounds(selectedMonth).days }, (_, index) => <option key={index + 1} value={String(index + 1)}>{t('วันที่ ', 'Day ')}{index + 1}</option>)}</select></label>
      <label className="payment-filter-field"><span>{t('สถานะรายการ', 'Review status')}</span><select value={historyStatus} onChange={(event) => setHistoryStatus(event.target.value)}><option value="all">{t('ทุกสถานะ', 'All statuses')}</option><option value="Expired">{t('หมดอายุ', 'Expired')}</option><option value="Rejected">{t('ไม่อนุมัติ', 'Rejected')}</option><option value="Approved">{t('อนุมัติ', 'Approved')}</option></select></label>
    </div>
    <div className="payment-history-summary">
      <div className="payment-summary-card"><span>{t('ทั้งหมด', 'All')}</span><strong>{monthRows.length}</strong><small>฿{monthRows.reduce((sum, payment) => sum + Number(payment.amount_thb || 0), 0).toLocaleString('th-TH')}</small></div>
      <div className="payment-summary-card is-approved"><span>{t('อนุมัติแล้ว', 'Approved')}</span><strong>{countFor('Approved')}</strong><small>฿{moneyFor('Approved').toLocaleString('th-TH')}</small></div>
      <div className="payment-summary-card is-rejected"><span>{t('ไม่อนุมัติ', 'Rejected')}</span><strong>{countFor('Rejected')}</strong><small>฿{moneyFor('Rejected').toLocaleString('th-TH')}</small></div>
      <div className="payment-summary-card is-expired"><span>{t('หมดอายุ', 'Expired')}</span><strong>{countFor('Expired')}</strong><small>฿{moneyFor('Expired').toLocaleString('th-TH')}</small></div>
    </div>
    <div className="payment-history-table-wrap">
      {loading && <p className="booking-note">{t('กำลังโหลดข้อมูล...', 'Loading payment history...')}</p>}
      {!loading && visibleHistory.length === 0 && <div className="payment-history-empty"><strong>{t('ไม่พบรายการในตัวกรองนี้', 'No records match these filters.')}</strong><span>{t('ลองเปลี่ยนเดือน วัน หรือประเภทผลการตรวจสอบ', 'Try another month, day or review result.')}</span></div>}
      {!loading && visibleHistory.map((payment) => <article className="payment-review-item payment-history-item" key={payment.id}>
        <div className="payment-history-main"><strong>{payment.booking?.booking_code || payment.booking_id}</strong><p>{payment.booking?.customers?.full_name || '-'} · {payment.booking?.service_name_snapshot || '-'}</p><p>{payment.reviewed_at ? new Date(payment.reviewed_at).toLocaleString('th-TH') : '-'} · ฿{Number(payment.amount_thb).toLocaleString('th-TH')}</p>{payment.note && <p className="payment-history-note">{t('หมายเหตุ: ', 'Note: ')}{payment.note}</p>}</div>
        <div className="payment-history-statuses">
          <div><small>{t('\u0e1c\u0e25\u0e15\u0e23\u0e27\u0e08\u0e2a\u0e25\u0e34\u0e1b', 'Slip review')}</small><span className={`payment-status-badge status-${String(payment.status || '').toLowerCase()}`}>{statusLabel(payment.status)}</span></div>
          <div><small>{t('\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e01\u0e32\u0e23\u0e08\u0e2d\u0e07', 'Booking status')}</small><span className={`payment-status-badge status-booking-${String(payment.booking?.status || '').toLowerCase().replaceAll(' ', '-')}`}>{bookingStatusLabel(payment.booking?.status)}</span></div>
          <div><small>{t('\u0e2a\u0e16\u0e32\u0e19\u0e30\u0e01\u0e32\u0e23\u0e0a\u0e33\u0e23\u0e30\u0e40\u0e07\u0e34\u0e19', 'Booking payment')}</small><span className={`payment-status-badge status-booking-payment-${String(payment.booking?.payment_status || '').toLowerCase()}`}>{bookingPaymentStatusLabel(payment.booking?.payment_status)}</span></div>
        </div>
        {payment.slipUrl ? <a href={payment.slipUrl} target="_blank" rel="noreferrer">{t('เปิดสลิป', 'Open slip')}</a> : <span>{t('ไม่พบไฟล์สลิป', 'Slip unavailable')}</span>}
      </article>)}
    </div>
    {message && <p className="auth-message" role="alert">{message}</p>}
    <RejectPaymentModal
      open={Boolean(rejectTarget)}
      payment={rejectTarget}
      loading={Boolean(rejectTarget && reviewing === rejectTarget.id)}
      tr={tr}
      onCancel={() => setRejectTarget(null)}
      onConfirm={(note) => rejectTarget && review(rejectTarget, 'reject', note)}
    />
  </section>
}

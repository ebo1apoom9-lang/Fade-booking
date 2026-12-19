import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import RejectPaymentModal from './RejectPaymentModal'

const initialSettings = { enabled: false, promptpay_id: '', deposit_amount_thb: 0, hold_minutes: 15 }

export function OwnerPaymentSettings({ tr }) {
  const [settings, setSettings] = useState(initialSettings)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const t = (th, en) => tr ? tr(th, en) : th

  const load = useCallback(async () => {
    setLoading(true)
    const { data, error } = await supabase.from('payment_settings').select('enabled,promptpay_id,deposit_amount_thb,hold_minutes').eq('id', true).maybeSingle()
    if (error) setMessage(error.message)
    else if (data) setSettings({ ...initialSettings, ...data })
    setLoading(false)
  }, [])
  useEffect(() => { load() }, [load])

  async function save(event) {
    event.preventDefault()
    setSaving(true); setMessage('')
    try {
      if (settings.enabled && (!settings.promptpay_id || Number(settings.deposit_amount_thb) <= 0)) throw new Error(t('กรุณากรอก PromptPay ID และยอดมัดจำ', 'PromptPay ID and deposit amount are required.'))
      const { error } = await supabase.from('payment_settings').upsert({ id: true, enabled: Boolean(settings.enabled), promptpay_id: settings.promptpay_id.trim() || null, deposit_amount_thb: Number(settings.deposit_amount_thb) || 0, hold_minutes: Number(settings.hold_minutes) || 15, updated_at: new Date().toISOString() })
      if (error) throw error
      setMessage(t('บันทึกการตั้งค่ามัดจำแล้ว', 'Deposit settings saved.'))
    } catch (error) { setMessage(error.message) } finally { setSaving(false) }
  }

  return <section className="payment-card auth-card">
    <span className="gold-text">PROMPTPAY SETTINGS</span>
    <h3>{t('ตั้งค่ามัดจำการจอง', 'Booking deposit settings')}</h3>
    <form className="payment-settings-form" onSubmit={save}>
      <label className="payment-toggle"><input type="checkbox" checked={Boolean(settings.enabled)} onChange={(event) => setSettings((prev) => ({ ...prev, enabled: event.target.checked }))} disabled={loading || saving} /> {t('เปิดใช้งานมัดจำ PromptPay', 'Enable PromptPay deposit')}</label>
      <label>{t('PromptPay ID (เบอร์โทรหรือเลขบัตรประชาชน)', 'PromptPay ID (phone or national ID)')}<input value={settings.promptpay_id || ''} onChange={(event) => setSettings((prev) => ({ ...prev, promptpay_id: event.target.value }))} placeholder="08XXXXXXXX" disabled={saving} /></label>
      <label>{t('ยอดมัดจำ (บาท)', 'Deposit amount (THB)')}<input type="number" min="1" value={settings.deposit_amount_thb} onChange={(event) => setSettings((prev) => ({ ...prev, deposit_amount_thb: event.target.value }))} disabled={saving} /></label>
      <label>{t('เวลาถือคิว (นาที)', 'Hold time (minutes)')}<input type="number" min="5" max="1440" value={settings.hold_minutes} onChange={(event) => setSettings((prev) => ({ ...prev, hold_minutes: event.target.value }))} disabled={saving} /></label>
      <button type="submit" disabled={loading || saving}>{saving ? t('กำลังบันทึก...', 'Saving...') : t('บันทึกการตั้งค่า', 'Save settings')}</button>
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
        const { data: booking } = await supabase.from('bookings').select('booking_code,starts_at,service_name_snapshot,customers(full_name,phone)').eq('id', payment.booking_id).maybeSingle()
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
  const monthRows = selectedDay === 'all'
    ? paymentHistory
    : paymentHistory.filter((payment) => dayKey(payment.reviewed_at).endsWith(`-${String(selectedDay).padStart(2, '0')}`))
  const visibleHistory = historyStatus === 'all'
    ? monthRows
    : monthRows.filter((payment) => payment.status === historyStatus)
  const countFor = (status) => monthRows.filter((payment) => payment.status === status).length
  const moneyFor = (status) => monthRows.filter((payment) => payment.status === status).reduce((sum, payment) => sum + Number(payment.amount_thb || 0), 0)
  const statusLabel = (status) => status === 'Approved'
    ? t('อนุมัติแล้ว', 'Approved')
    : status === 'Rejected'
      ? t('ไม่อนุมัติ', 'Rejected')
      : t('หมดอายุ', 'Expired')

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
    </div>

    <div className="payment-history-summary">
      <button type="button" className={`payment-summary-card ${historyStatus === 'all' ? 'is-active' : ''}`} onClick={() => setHistoryStatus('all')}><span>{t('ทั้งหมด', 'All')}</span><strong>{monthRows.length}</strong><small>฿{monthRows.reduce((sum, payment) => sum + Number(payment.amount_thb || 0), 0).toLocaleString('th-TH')}</small></button>
      <button type="button" className={`payment-summary-card is-approved ${historyStatus === 'Approved' ? 'is-active' : ''}`} onClick={() => setHistoryStatus('Approved')}><span>{t('อนุมัติแล้ว', 'Approved')}</span><strong>{countFor('Approved')}</strong><small>฿{moneyFor('Approved').toLocaleString('th-TH')}</small></button>
      <button type="button" className={`payment-summary-card is-rejected ${historyStatus === 'Rejected' ? 'is-active' : ''}`} onClick={() => setHistoryStatus('Rejected')}><span>{t('ไม่อนุมัติ', 'Rejected')}</span><strong>{countFor('Rejected')}</strong><small>฿{moneyFor('Rejected').toLocaleString('th-TH')}</small></button>
      <button type="button" className={`payment-summary-card is-expired ${historyStatus === 'Expired' ? 'is-active' : ''}`} onClick={() => setHistoryStatus('Expired')}><span>{t('หมดอายุ', 'Expired')}</span><strong>{countFor('Expired')}</strong><small>฿{moneyFor('Expired').toLocaleString('th-TH')}</small></button>
    </div>

    <div className="payment-history-table-wrap">
      {loading && <p className="booking-note">{t('กำลังโหลดข้อมูล...', 'Loading payment history...')}</p>}
      {!loading && visibleHistory.length === 0 && <div className="payment-history-empty"><strong>{t('ไม่พบรายการในตัวกรองนี้', 'No records match these filters.')}</strong><span>{t('ลองเปลี่ยนเดือน วัน หรือประเภทผลการตรวจสอบ', 'Try another month, day or review result.')}</span></div>}
      {!loading && visibleHistory.map((payment) => <article className="payment-review-item payment-history-item" key={payment.id}>
        <div className="payment-history-main"><strong>{payment.booking?.booking_code || payment.booking_id}</strong><p>{payment.booking?.customers?.full_name || '-'} · {payment.booking?.service_name_snapshot || '-'}</p><p>{payment.reviewed_at ? new Date(payment.reviewed_at).toLocaleString('th-TH') : '-'} · ฿{Number(payment.amount_thb).toLocaleString('th-TH')}</p>{payment.note && <p className="payment-history-note">{t('หมายเหตุ: ', 'Note: ')}{payment.note}</p>}</div>
        <span className={`payment-status-badge status-${String(payment.status || '').toLowerCase()}`}>{statusLabel(payment.status)}</span>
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

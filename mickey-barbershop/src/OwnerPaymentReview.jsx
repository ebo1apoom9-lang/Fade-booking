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
  const [payments, setPayments] = useState([])
  const [paymentHistory, setPaymentHistory] = useState([])
  const [loading, setLoading] = useState(true)
  const [reviewing, setReviewing] = useState('')
  const [message, setMessage] = useState('')
  const [rejectTarget, setRejectTarget] = useState(null)
  const t = (th, en) => tr ? tr(th, en) : th

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [{ data, error }, { data: historyData, error: historyError }] = await Promise.all([
        supabase.from('booking_payments').select('id,booking_id,amount_thb,method,status,slip_path,note,submitted_at').eq('status', 'Submitted').order('submitted_at', { ascending: true }),
        supabase.from('booking_payments').select('id,booking_id,amount_thb,method,status,slip_path,note,submitted_at,reviewed_by,reviewed_at').in('status', ['Approved', 'Rejected', 'Expired']).order('reviewed_at', { ascending: false }).limit(50),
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
  }, [])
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

  return <section className="payment-card auth-card">
    <div className="payment-review-heading"><div><span className="gold-text">PAYMENT REVIEW</span><h3>{t('คิวตรวจสอบสลิป', 'Payment review queue')}</h3></div><button type="button" className="schedule-refresh-button" onClick={load} disabled={loading}>{t('รีเฟรช', 'Refresh')}</button></div>
    {loading && <p>{t('กำลังโหลด...', 'Loading...')}</p>}
    {!loading && payments.length === 0 && <p className="booking-note">{t('ยังไม่มีสลิปรอตรวจสอบ', 'No submitted slips waiting for review.')}</p>}
    <div className="payment-review-list">
      {payments.map((payment) => <article className="payment-review-item" key={payment.id}>
        <div><strong>{payment.booking?.booking_code || payment.booking_id}</strong><p>{payment.booking?.customers?.full_name || '-'} · {payment.booking?.customers?.phone || '-'}</p><p>{payment.booking?.service_name_snapshot || '-'} · ฿{Number(payment.amount_thb).toLocaleString('th-TH')}</p></div>
        {payment.slipUrl ? <a href={payment.slipUrl} target="_blank" rel="noreferrer">{t('เปิดสลิป', 'Open slip')}</a> : <span>{t('ไม่พบไฟล์สลิป', 'Slip unavailable')}</span>}
        <div className="payment-review-actions"><button type="button" onClick={() => review(payment, 'approve')} disabled={reviewing === payment.id}>{t('อนุมัติ', 'Approve')}</button><button type="button" className="secondary" onClick={() => setRejectTarget(payment)} disabled={reviewing === payment.id}>{t('ปฏิเสธ', 'Reject')}</button></div>
      </article>)}
    </div>
    <div className="payment-history-heading">
      <div><span className="gold-text">PAYMENT HISTORY</span><h3>{t('ประวัติการตรวจสอบสลิป', 'Payment review history')}</h3></div>
      <span className="payment-history-count">{paymentHistory.length} {t('รายการล่าสุด', 'recent records')}</span>
    </div>
    {!loading && paymentHistory.length === 0 && <p className="booking-note">{t('ยังไม่มีประวัติการตรวจสอบ', 'No payment review history yet.')}</p>}
    <div className="payment-review-list payment-history-list">
      {paymentHistory.map((payment) => <article className="payment-review-item payment-history-item" key={payment.id}>
        <div><strong>{payment.booking?.booking_code || payment.booking_id}</strong><p>{payment.booking?.customers?.full_name || '-'} · {payment.booking?.service_name_snapshot || '-'}</p><p>฿{Number(payment.amount_thb).toLocaleString('th-TH')} · {payment.reviewed_at ? new Date(payment.reviewed_at).toLocaleString('th-TH') : '-'}</p></div>
        <span className={`payment-status-badge status-${String(payment.status || '').toLowerCase()}`}>{payment.status === 'Approved' ? t('อนุมัติแล้ว', 'Approved') : payment.status === 'Rejected' ? t('ปฏิเสธแล้ว', 'Rejected') : t('หมดอายุ', 'Expired')}</span>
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

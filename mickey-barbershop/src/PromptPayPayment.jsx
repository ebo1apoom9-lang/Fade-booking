import { useCallback, useEffect, useMemo, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import generatePayload from 'promptpay-qr'
import { supabase } from './supabase'
import PaymentSlipDropzone from './PaymentSlipDropzone'

const MAX_FILE_BYTES = 8 * 1024 * 1024
const MAX_PIXELS = 16 * 1000 * 1000

function textFor(tr, thai, english) {
  return tr ? tr(thai, english) : thai
}

async function resizeSlipImage(file) {
  if (!file || !file.type.startsWith('image/')) throw new Error('กรุณาเลือกไฟล์รูปภาพเท่านั้น')
  if (file.size > MAX_FILE_BYTES) throw new Error('ไฟล์สลิปต้องมีขนาดไม่เกิน 8 MB')
  const objectUrl = URL.createObjectURL(file)
  const image = new Image()
  try {
    await new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('อ่านรูปสลิปไม่สำเร็จ')), 10000)
      image.onload = () => { window.clearTimeout(timeout); resolve() }
      image.onerror = () => { window.clearTimeout(timeout); reject(new Error('อ่านรูปสลิปไม่สำเร็จ')) }
      image.src = objectUrl
    })
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > MAX_PIXELS) {
      throw new Error('รูปสลิปมีขนาดพิกเซลใหญ่เกินไป')
    }
    const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('ไม่สามารถเตรียมรูปสลิปได้')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('บีบอัดรูปสลิปไม่สำเร็จ')), 'image/jpeg', 0.86)
    })
  } finally {
    image.src = ''
    URL.revokeObjectURL(objectUrl)
  }
}

export default function PromptPayPayment({ bookingId, tr, onSubmitted }) {
  const [detail, setDetail] = useState(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [selectedFile, setSelectedFile] = useState(null)
  const [fileError, setFileError] = useState('')
  const [secondsLeft, setSecondsLeft] = useState(null)

  const loadDetail = useCallback(async () => {
    if (!bookingId) return
    setLoading(true)
    try {
      const { data, error } = await supabase.rpc('get_booking_deposit', { p_booking_id: bookingId })
      if (error) throw error
      setDetail(Array.isArray(data) ? data[0] || null : data || null)
    } catch (error) {
      setMessage(error.message || 'ไม่สามารถโหลดข้อมูลมัดจำได้')
    } finally {
      setLoading(false)
    }
  }, [bookingId])

  useEffect(() => { loadDetail() }, [loadDetail])

  useEffect(() => {
    const dueAt = detail?.payment_due_at ? new Date(detail.payment_due_at).getTime() : null
    if (!dueAt) { setSecondsLeft(null); return undefined }
    const update = () => setSecondsLeft(Math.max(0, Math.floor((dueAt - Date.now()) / 1000)))
    update()
    const timer = window.setInterval(update, 1000)
    return () => window.clearInterval(timer)
  }, [detail?.payment_due_at])

  const promptpayPayload = useMemo(() => {
    if (!detail?.promptpay_id || !detail.deposit_amount_thb) return ''
    try { return generatePayload(detail.promptpay_id, { amount: Number(detail.deposit_amount_thb) }) } catch { return '' }
  }, [detail?.promptpay_id, detail?.deposit_amount_thb])

  if (loading) return <section className="payment-card auth-card"><p>กำลังโหลดข้อมูลมัดจำ...</p></section>
  if (!detail?.settings_enabled || !detail.deposit_amount_thb) return null

  const submitted = detail.latest_payment_status === 'Submitted' || detail.payment_status === 'Submitted'
  const approved = detail.latest_payment_status === 'Approved' || detail.payment_status === 'Paid'
  const expired = secondsLeft === 0 || detail.payment_status === 'Expired'
  const formatCountdown = (value) => `${String(Math.floor(value / 60)).padStart(2, '0')}:${String(value % 60).padStart(2, '0')}`

  async function submitSlip(event) {
    event.preventDefault()
    if (!selectedFile || submitting || expired || submitted || approved) return
    setSubmitting(true)
    setMessage('')
    let path = ''
    try {
      const blob = await resizeSlipImage(selectedFile)
      path = `${(await supabase.auth.getUser()).data.user.id}/${bookingId}/${crypto.randomUUID()}.jpg`
      const { error: uploadError } = await supabase.storage.from('payment-slips').upload(path, blob, { contentType: 'image/jpeg', upsert: false })
      if (uploadError) throw uploadError
      const { error } = await supabase.rpc('submit_booking_deposit_slip', {
        p_booking_id: bookingId,
        p_slip_path: path,
        p_amount_thb: Number(detail.deposit_amount_thb),
      })
      if (error) throw error
      setMessage(textFor(tr, 'ส่งสลิปแล้ว รอร้านตรวจสอบ', 'Slip submitted. Waiting for owner review.'))
      setSelectedFile(null)
      setFileError('')
      await loadDetail()
      onSubmitted?.()
    } catch (error) {
      if (path) await supabase.storage.from('payment-slips').remove([path])
      setMessage(error.message || textFor(tr, 'ส่งสลิปไม่สำเร็จ', 'Could not submit slip.'))
      await loadDetail()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="payment-card auth-card" aria-labelledby="promptpay-payment-title">
      <span className="gold-text">PROMPTPAY DEPOSIT</span>
      <h3 id="promptpay-payment-title">{textFor(tr, 'ชำระมัดจำเพื่อยืนยันคิว', 'Pay deposit to confirm your booking')}</h3>
      <p>{textFor(tr, 'กรุณาชำระยอดตาม QR และส่งสลิปภายในเวลาที่กำหนด', 'Scan the QR and submit your slip before the hold expires.')}</p>
      {approved ? <p className="payment-success">{textFor(tr, 'ชำระเงินแล้วและยืนยันคิวเรียบร้อย', 'Payment approved and booking confirmed.')}</p> : submitted ? <p className="payment-warning">{textFor(tr, 'ส่งสลิปแล้ว รอร้านตรวจสอบ', 'Slip submitted. Waiting for owner review.')}</p> : expired ? <p className="payment-error">{textFor(tr, 'หมดเวลาชำระมัดจำแล้ว กรุณาติดต่อร้าน', 'The payment hold expired. Please contact the shop.')}</p> : (
        <>
          {promptpayPayload && <div className="promptpay-qr-wrap"><QRCodeSVG value={promptpayPayload} size={220} includeMargin aria-label="PromptPay QR" /></div>}
          <strong className="payment-amount">฿{Number(detail.deposit_amount_thb).toLocaleString('th-TH')}</strong>
          {secondsLeft !== null && <p className="payment-countdown">{textFor(tr, 'เหลือเวลา', 'Time left')}: {formatCountdown(secondsLeft)}</p>}
          <form onSubmit={submitSlip} className="payment-slip-form">
            <PaymentSlipDropzone
              file={selectedFile}
              disabled={submitting}
              tr={tr}
              onChange={(file, error) => {
                setSelectedFile(file)
                setFileError(error || '')
              }}
            />
            <button type="submit" disabled={!selectedFile || submitting}>{submitting ? textFor(tr, 'กำลังส่งสลิป...', 'Submitting...') : textFor(tr, 'ส่งสลิปให้ร้านตรวจสอบ', 'Submit slip for review')}</button>
          </form>
        </>
      )}
      {fileError && <p className="payment-error" role="alert">{fileError}</p>}
      {message && <p className="auth-message" role="alert">{message}</p>}
    </section>
  )
}

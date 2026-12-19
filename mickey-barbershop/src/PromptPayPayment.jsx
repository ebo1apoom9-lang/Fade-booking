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
  if (!file || !file.type.startsWith('image/')) throw new Error('\u0e01\u0e23\u0e38\u0e13\u0e32\u0e40\u0e25\u0e37\u0e2d\u0e01\u0e44\u0e1f\u0e25\u0e4c\u0e23\u0e39\u0e1b\u0e20\u0e32\u0e1e\u0e40\u0e17\u0e48\u0e32\u0e19\u0e31\u0e49\u0e19')
  if (file.size > MAX_FILE_BYTES) throw new Error('\u0e44\u0e1f\u0e25\u0e4c\u0e2a\u0e25\u0e34\u0e1b\u0e15\u0e49\u0e2d\u0e07\u0e21\u0e35\u0e02\u0e19\u0e32\u0e14\u0e44\u0e21\u0e48\u0e40\u0e01\u0e34\u0e19 8 MB')
  const objectUrl = URL.createObjectURL(file)
  const image = new Image()
  try {
    await new Promise((resolve, reject) => {
      const timeout = window.setTimeout(() => reject(new Error('\u0e2d\u0e48\u0e32\u0e19\u0e23\u0e39\u0e1b\u0e2a\u0e25\u0e34\u0e1b\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08')), 10000)
      image.onload = () => { window.clearTimeout(timeout); resolve() }
      image.onerror = () => { window.clearTimeout(timeout); reject(new Error('\u0e2d\u0e48\u0e32\u0e19\u0e23\u0e39\u0e1b\u0e2a\u0e25\u0e34\u0e1b\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08')) }
      image.src = objectUrl
    })
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > MAX_PIXELS) {
      throw new Error('\u0e23\u0e39\u0e1b\u0e2a\u0e25\u0e34\u0e1b\u0e21\u0e35\u0e02\u0e19\u0e32\u0e14\u0e1e\u0e34\u0e01\u0e40\u0e0b\u0e25\u0e43\u0e2b\u0e0d\u0e48\u0e40\u0e01\u0e34\u0e19\u0e44\u0e1b')
    }
    const scale = Math.min(1, 1800 / Math.max(image.naturalWidth, image.naturalHeight))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale))
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('\u0e44\u0e21\u0e48\u0e2a\u0e32\u0e21\u0e32\u0e23\u0e16\u0e40\u0e15\u0e23\u0e35\u0e22\u0e21\u0e23\u0e39\u0e1b\u0e2a\u0e25\u0e34\u0e1b\u0e44\u0e14\u0e49')
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return await new Promise((resolve, reject) => {
      canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error('\u0e1a\u0e35\u0e1a\u0e2d\u0e31\u0e14\u0e23\u0e39\u0e1b\u0e2a\u0e25\u0e34\u0e1b\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08')), 'image/jpeg', 0.86)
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
      const { data, error } = await supabase.rpc('get_booking_payment', { p_booking_id: bookingId })
      if (error) throw error
      setDetail(Array.isArray(data) ? data[0] || null : data || null)
    } catch (error) {
      setMessage(error.message || 'Could not load payment details.')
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

  const amount = Number(detail?.payment_amount_thb || 0)
  const promptpayPayload = useMemo(() => {
    if (!detail?.promptpay_id || amount <= 0) return ''
    try { return generatePayload(detail.promptpay_id, { amount }) } catch { return '' }
  }, [detail?.promptpay_id, amount])

  if (loading) return <section className="payment-card auth-card"><p>{textFor(tr, '\u0e01\u0e33\u0e25\u0e31\u0e07\u0e42\u0e2b\u0e25\u0e14\u0e02\u0e49\u0e2d\u0e21\u0e39\u0e25\u0e01\u0e32\u0e23\u0e0a\u0e33\u0e23\u0e30\u0e40\u0e07\u0e34\u0e19...', 'Loading payment details...')}</p></section>
  if (!detail?.settings_enabled || amount <= 0) return null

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
      const { error } = await supabase.rpc('submit_booking_payment_slip', {
        p_booking_id: bookingId,
        p_slip_path: path,
        p_amount_thb: amount,
      })
      if (error) throw error
      setMessage(textFor(tr, '\u0e2a\u0e48\u0e07\u0e2a\u0e25\u0e34\u0e1b\u0e41\u0e25\u0e49\u0e27 \u0e23\u0e2d\u0e23\u0e49\u0e32\u0e19\u0e15\u0e23\u0e27\u0e08\u0e2a\u0e2d\u0e1a', 'Slip submitted. Waiting for owner review.'))
      setSelectedFile(null)
      setFileError('')
      await loadDetail()
      onSubmitted?.()
    } catch (error) {
      if (path) await supabase.storage.from('payment-slips').remove([path])
      setMessage(error.message || textFor(tr, '\u0e2a\u0e48\u0e07\u0e2a\u0e25\u0e34\u0e1b\u0e44\u0e21\u0e48\u0e2a\u0e33\u0e40\u0e23\u0e47\u0e08', 'Could not submit slip.'))
      await loadDetail()
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <section className="payment-card auth-card" aria-labelledby="promptpay-payment-title">
      <span className="gold-text">PROMPTPAY PAYMENT</span>
      <h3 id="promptpay-payment-title">{textFor(tr, '\u0e0a\u0e33\u0e23\u0e30\u0e04\u0e48\u0e32\u0e1a\u0e23\u0e34\u0e01\u0e32\u0e23\u0e40\u0e15\u0e47\u0e21\u0e08\u0e33\u0e19\u0e27\u0e19', 'Pay the full service amount')}</h3>
      <p>{textFor(tr, '\u0e2a\u0e41\u0e01\u0e19 QR \u0e41\u0e25\u0e30\u0e2a\u0e48\u0e07\u0e2a\u0e25\u0e34\u0e1b\u0e20\u0e32\u0e22\u0e43\u0e19\u0e40\u0e27\u0e25\u0e32\u0e17\u0e35\u0e48\u0e01\u0e33\u0e2b\u0e19\u0e14', 'Scan the QR and submit your slip before the payment hold expires.')}</p>
      {approved ? <p className="payment-success">{textFor(tr, '\u0e0a\u0e33\u0e23\u0e30\u0e40\u0e07\u0e34\u0e19\u0e04\u0e23\u0e1a\u0e40\u0e15\u0e47\u0e21\u0e08\u0e33\u0e19\u0e27\u0e19\u0e41\u0e25\u0e49\u0e27', 'Full payment approved and booking confirmed.')}</p> : submitted ? <p className="payment-warning">{textFor(tr, '\u0e2a\u0e48\u0e07\u0e2a\u0e25\u0e34\u0e1b\u0e41\u0e25\u0e49\u0e27 \u0e23\u0e2d\u0e23\u0e49\u0e32\u0e19\u0e15\u0e23\u0e27\u0e08\u0e2a\u0e2d\u0e1a', 'Slip submitted. Waiting for owner review.')}</p> : expired ? <p className="payment-error">{textFor(tr, '\u0e2b\u0e21\u0e14\u0e40\u0e27\u0e25\u0e32\u0e0a\u0e33\u0e23\u0e30\u0e40\u0e07\u0e34\u0e19\u0e41\u0e25\u0e49\u0e27 \u0e01\u0e23\u0e38\u0e13\u0e32\u0e15\u0e34\u0e14\u0e15\u0e48\u0e2d\u0e23\u0e49\u0e32\u0e19', 'The payment hold expired. Please contact the shop.')}</p> : (
        <>
          {promptpayPayload && <div className="promptpay-qr-wrap"><QRCodeSVG value={promptpayPayload} size={220} includeMargin aria-label="PromptPay QR" /></div>}
          <strong className="payment-amount">{'\u0e3f'}{amount.toLocaleString('th-TH')}</strong>
          {secondsLeft !== null && <p className="payment-countdown">{textFor(tr, '\u0e40\u0e2b\u0e25\u0e37\u0e2d\u0e40\u0e27\u0e25\u0e32', 'Time left')}: {formatCountdown(secondsLeft)}</p>}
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
            <button type="submit" disabled={!selectedFile || submitting || !promptpayPayload}>{submitting ? textFor(tr, '\u0e01\u0e33\u0e25\u0e31\u0e07\u0e2a\u0e48\u0e07\u0e2a\u0e25\u0e34\u0e1b...', 'Submitting...') : textFor(tr, '\u0e2a\u0e48\u0e07\u0e2a\u0e25\u0e34\u0e1b\u0e43\u0e2b\u0e49\u0e23\u0e49\u0e32\u0e19\u0e15\u0e23\u0e27\u0e08\u0e2a\u0e2d\u0e1a', 'Submit slip for review')}</button>
          </form>
        </>
      )}
      {fileError && <p className="payment-error" role="alert">{fileError}</p>}
      {message && <p className="auth-message" role="alert">{message}</p>}
    </section>
  )
}
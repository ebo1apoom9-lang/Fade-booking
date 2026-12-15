import { useEffect, useState } from 'react'

const MAX_FILE_BYTES = 8 * 1024 * 1024

export default function PaymentSlipDropzone({ file, onChange, disabled = false, tr }) {
  const [previewUrl, setPreviewUrl] = useState('')
  const t = (th, en) => tr ? tr(th, en) : th

  useEffect(() => {
    if (!file) {
      setPreviewUrl('')
      return undefined
    }
    const url = URL.createObjectURL(file)
    setPreviewUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [file])

  function selectFile(nextFile) {
    if (!nextFile) return
    if (!['image/jpeg', 'image/png'].includes(nextFile.type)) {
      onChange(null, t('กรุณาเลือกไฟล์ JPG หรือ PNG เท่านั้น', 'Please choose a JPG or PNG image.'))
      return
    }
    if (nextFile.size > MAX_FILE_BYTES) {
      onChange(null, t('ไฟล์สลิปต้องมีขนาดไม่เกิน 8 MB', 'The slip must be 8 MB or smaller.'))
      return
    }
    onChange(nextFile, '')
  }

  function handleInput(event) {
    selectFile(event.target.files?.[0])
    event.target.value = ''
  }

  function handleDrop(event) {
    event.preventDefault()
    if (!disabled) selectFile(event.dataTransfer.files?.[0])
  }

  return <div className={`payment-dropzone${file ? ' has-file' : ''}${disabled ? ' is-disabled' : ''}`} onDragOver={(event) => event.preventDefault()} onDrop={handleDrop}>
    {previewUrl ? <div className="payment-slip-preview">
      <img src={previewUrl} alt={t('ตัวอย่างรูปสลิปการชำระเงิน', 'Payment slip preview')} />
      <div className="payment-slip-preview-meta">
        <strong>{file.name}</strong>
        <span>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
      </div>
      <button type="button" className="payment-remove-file" onClick={() => onChange(null, '')} disabled={disabled}>{t('เลือกรูปใหม่', 'Choose another image')}</button>
    </div> : <label className="payment-dropzone-label">
      <span className="payment-upload-icon" aria-hidden="true">↑</span>
      <strong>{t('ลากสลิปมาวางที่นี่', 'Drop your slip here')}</strong>
      <span>{t('หรือคลิกเพื่อเลือก JPG/PNG ไม่เกิน 8 MB', 'or click to choose JPG/PNG up to 8 MB')}</span>
      <input type="file" accept="image/jpeg,image/png" onChange={handleInput} disabled={disabled} />
    </label>}
  </div>
}

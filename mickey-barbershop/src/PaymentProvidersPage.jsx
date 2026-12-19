import { useCallback, useEffect, useMemo, useState } from 'react'
import './payment-providers.css'

const filters = [
  { id: 'all', th: 'ทั้งหมด', en: 'All providers' },
  { id: 'bank', th: 'ธนาคาร', en: 'Banks' },
  { id: 'gateway', th: 'Payment Gateway', en: 'Gateways' },
  { id: 'verification', th: 'ตรวจสอบสลิป', en: 'Verification' },
]

const fieldLabels = {
  api_key: ['API Key', 'API Key'],
  api_secret: ['API Secret', 'API Secret'],
  client_id: ['Client ID', 'Client ID'],
  client_secret: ['Client Secret', 'Client Secret'],
  webhook_secret: ['Webhook Secret', 'Webhook Secret'],
  certificate: ['Certificate / Certificate Content', 'Certificate / Certificate Content'],
  merchant_key: ['Merchant Key', 'Merchant Key'],
  public_key: ['Public Key', 'Public Key'],
  secret_key: ['Secret Key', 'Secret Key'],
  private_key: ['Private Key', 'Private Key'],
}

const providerNotes = {
  kbank: 'บัญชี K PLUS ส่วนตัวยังคงใช้ QR Image และตรวจสลิป ไม่ได้เชื่อม KBank API',
  easyslip: 'ผู้ให้บริการตรวจสอบสลิป ไม่ใช่ธนาคารหรือช่องทางรับเงิน',
  opn: 'แยก Sandbox และ Live Credential ออกจากกันโดยเด็ดขาด ขณะนี้เปิดให้ทดสอบเฉพาะ Sandbox ส่วน Live ยังไม่เปิดรับเงินจริง',
  gbprimepay: 'Payment Gateway สำหรับพิจารณาเชื่อมต่อ',
  '2c2p': 'Payment Gateway สำหรับรองรับช่องทางชำระเงินหลายรูปแบบ',
}

const capabilities = {
  kbank: ['QR Payment API', 'Payment Inquiry', 'Payment Callback'],
  scb: ['QR Payment', 'Payment Inquiry', 'Webhook / Callback'],
  bbl: ['Payment API', 'Transaction Inquiry', 'Notification'],
  krungsri: ['QR / Payment API', 'Transaction Inquiry', 'Callback'],
  krungthai: ['Payment API', 'QR Payment', 'Transaction Status'],
  ttb: ['Payment Services', 'Transaction Status'],
  uob: ['Corporate Payment Services', 'Transaction Status'],
  gsb: ['Payment Services'],
  opn: ['Sandbox Connection Test'],
  gbprimepay: ['QR / Payment', 'Payment Notification', 'Transaction Status'],
  '2c2p': ['Payment API', 'Payment Notification', 'Transaction Inquiry'],
  easyslip: ['Slip Verification', 'Recipient Check', 'Duplicate Check'],
}

function statusLabel(provider, t) {
  if (provider.connection_state === 'connected') return t('เชื่อมต่อแล้ว', 'CONNECTED')
  if (provider.connection_state === 'error') return t('พบข้อผิดพลาด', 'ERROR')
  if (provider.connection_state === 'disabled') return t('ปิดใช้งาน', 'DISABLED')
  if (provider.connection_state === 'configured') return t('บันทึก Credential แล้ว · ยังไม่ทดสอบ', 'SAVED · NOT TESTED')
  return t('เตรียมรองรับ', 'PLANNED')
}

export default function PaymentProvidersPage({ tr, supabase }) {
  const [filter, setFilter] = useState('all')
  const [search, setSearch] = useState('')
  const [expanded, setExpanded] = useState('')
  const [providers, setProviders] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [activeProvider, setActiveProvider] = useState(null)
  const [activeEnvironment, setActiveEnvironment] = useState('default')
  const [opnEnvironment, setOpnEnvironment] = useState('sandbox')
  const [merchantId, setMerchantId] = useState('')
  const [credentials, setCredentials] = useState({})
  const [showSecrets, setShowSecrets] = useState(false)
  const [saving, setSaving] = useState(false)
  const [testingProvider, setTestingProvider] = useState('')
  const [feedback, setFeedback] = useState('')
  const [feedbackError, setFeedbackError] = useState(false)
  const t = (th, en) => tr ? tr(th, en) : th

  const loadProviders = useCallback(async () => {
    if (!supabase) {
      setLoadError(t('ไม่พบการเชื่อมต่อฐานข้อมูล', 'Database client is unavailable.'))
      setLoading(false)
      return
    }
    setLoading(true)
    const { data, error } = await supabase.rpc('get_owner_payment_providers')
    if (error) {
      setLoadError(error.message)
      setProviders([])
    } else {
      setLoadError('')
      setProviders(data || [])
    }
    setLoading(false)
  }, [supabase])

  useEffect(() => { loadProviders() }, [loadProviders])

  const visibleProviders = useMemo(() => providers.filter((provider) => {
    const matchesFilter = filter === 'all' || provider.category === filter
    const query = search.trim().toLowerCase()
    const matchesSearch = !query || [provider.display_name, provider.provider_id].some((value) => (value || '').toLowerCase().includes(query))
    return matchesFilter && matchesSearch
  }), [providers, filter, search])

  const counts = useMemo(() => ({
    banks: providers.filter((item) => item.category === 'bank').length,
    gateways: providers.filter((item) => item.category === 'gateway').length,
    verification: providers.filter((item) => item.category === 'verification').length,
    configured: providers.filter((item) => item.has_credentials || item.sandbox_has_credentials || item.live_has_credentials).length,
  }), [providers])

  const openConnect = (provider, environment = 'default') => {
    setActiveProvider(provider)
    setActiveEnvironment(environment)
    setMerchantId(provider.provider_id === 'opn' && environment === 'live' ? '' : (provider.merchant_id || ''))
    setCredentials({})
    setShowSecrets(false)
    setFeedback('')
    setFeedbackError(false)
  }

  const closeConnect = () => {
    if (saving) return
    setActiveProvider(null)
    setMerchantId('')
    setCredentials({})
    setShowSecrets(false)
  }

  const testConnection = async (provider, environment = 'default') => {
    if (!supabase || !provider?.adapter_ready || testingProvider) return
    if (provider.provider_id === 'opn' && environment !== 'sandbox') return
    const hasCredentials = provider.provider_id === 'opn'
      ? provider.sandbox_has_credentials
      : provider.has_credentials
    if (!hasCredentials) return

    setTestingProvider(provider.provider_id)
    setFeedback('')
    setFeedbackError(false)
    const { data, error } = await supabase.functions.invoke('provider-runtime', {
      body: { action: 'test_connection', provider_id: provider.provider_id, environment },
    })
    setTestingProvider('')
    if (error) {
      setFeedback(t('ทดสอบไม่สำเร็จ ระบบไม่สามารถยืนยันการเชื่อมต่อได้', 'Connection test could not be completed.'))
      setFeedbackError(true)
    } else if (data?.ok === true) {
      setFeedback(t('เชื่อมต่อ Sandbox ของ Opn สำเร็จ', 'Opn Sandbox connection test succeeded.'))
      setFeedbackError(false)
    } else {
      setFeedback(t('Provider ยังไม่พร้อมใช้งาน: ', 'Provider is not ready: ') + (data?.error || data?.error_code || 'UNKNOWN'))
      setFeedbackError(true)
    }
    await loadProviders()
  }

  const saveCredentials = async (event) => {
    event.preventDefault()
    if (!activeProvider || saving) return
    const payload = Object.fromEntries(Object.entries(credentials).filter(([, value]) => value.trim().length > 0))
    if (Object.keys(payload).length === 0) {
      setFeedback(t('กรอก Credential อย่างน้อยหนึ่งรายการก่อนบันทึก', 'Enter at least one credential before saving.'))
      setFeedbackError(true)
      return
    }
    setSaving(true)
    setFeedback('')
    const { error } = await supabase.rpc('save_owner_payment_provider_credentials', {
      p_provider_id: activeProvider.provider_id,
      p_credentials: payload,
      p_merchant_id: merchantId.trim() || null,
      p_tenant_id: null,
      p_environment: activeEnvironment,
    })
    setSaving(false)
    if (error) {
      setFeedback(t('บันทึกไม่สำเร็จ: ', 'Could not save credentials: ') + error.message)
      setFeedbackError(true)
      return
    }
    setCredentials({})
    setMerchantId('')
    setActiveProvider(null)
    setFeedback(activeProvider.provider_id === 'opn' && activeEnvironment === 'live'
      ? t('บันทึก Live Credential ลง Secure Vault แยกจาก Sandbox แล้ว แต่ยังไม่เปิดใช้งานหรือรับเงินจริง', 'Live credentials saved separately in Secure Vault. Live processing remains locked.')
      : t('บันทึก Credential ลง Secure Vault แล้ว โดยยังไม่จำเป็นต้องทดสอบทันที', 'Credentials saved to Secure Vault. You can test the Sandbox connection later.'))
    setFeedbackError(false)
    await loadProviders()
  }

  return (
    <section className="auth-card payment-providers-page">
      <div className="payment-providers-heading">
        <div>
          <span className="gold-text">FADE PAYMENT INTEGRATION</span>
          <h2>{t('ผู้ให้บริการชำระเงิน', 'Payment Providers')}</h2>
          <p>{t('ตั้งค่า Provider แยกตามร้านค้า พร้อมจัดเก็บ API Credentials ใน Secure Vault', 'Configure payment providers per shop and store API credentials in a secure vault.')}</p>
        </div>
        <span className="provider-directory-status"><i /> TENANT SECURE CONFIG</span>
      </div>

      <div className="provider-security-note">
        <strong>{t('Tenant Isolation + Encrypted Credential Storage', 'Tenant Isolation + Encrypted Credential Storage')}</strong>
        <p>{t('Credential จะถูกส่งไปบันทึกใน Supabase Vault แบบเข้ารหัส ระบบจะไม่ส่ง Secret กลับมาให้หน้าเว็บ และร้านอื่นไม่สามารถอ่าน Credential ของ Tenant นี้ได้', 'Credentials are stored encrypted in Supabase Vault. Secrets are never returned to the browser and cannot be read by another tenant.')}</p>
        <small>{t('การบันทึก Credential ไม่ได้หมายความว่าเชื่อมต่อสำเร็จหรือเปิดรับเงินจริง การทดสอบและเปิดใช้งานเป็นคนละขั้นตอน', 'Saving credentials does not mean the provider is connected or live payments are enabled. Testing and activation are separate steps.')}</small>
      </div>

      {feedback && <div className={feedbackError ? 'provider-feedback is-error' : 'provider-feedback'} role="status">{feedback}</div>}

      <div className="provider-stats">
        <div><span>{t('ธนาคาร', 'Banks')}</span><strong>{counts.banks.toString().padStart(2, '0')}</strong></div>
        <div><span>Payment Gateway</span><strong>{counts.gateways.toString().padStart(2, '0')}</strong></div>
        <div><span>{t('ตั้งค่า Credential แล้ว', 'Credentials saved')}</span><strong>{counts.configured.toString().padStart(2, '0')}</strong></div>
      </div>

      <div className="provider-toolbar">
        <div className="provider-filters" role="group" aria-label={t('กรองผู้ให้บริการ', 'Filter providers')}>
          {filters.map((item) => (
            <button key={item.id} type="button" className={filter === item.id ? 'is-active' : ''} onClick={() => setFilter(item.id)}>
              {t(item.th, item.en)}
            </button>
          ))}
        </div>
        <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder={t('ค้นหาธนาคารหรือ Provider...', 'Search banks or providers...')} aria-label={t('ค้นหาผู้ให้บริการ', 'Search providers')} />
      </div>

      {loading ? (
        <div className="provider-empty" role="status">{t('กำลังโหลด Provider Configuration...', 'Loading provider configuration...')}</div>
      ) : loadError ? (
        <div className="provider-empty provider-load-error" role="alert">
          {t('โหลด Provider Configuration ไม่สำเร็จ: ', 'Could not load provider configuration: ')}{loadError}
          <button type="button" className="provider-details-button" onClick={loadProviders}>{t('ลองอีกครั้ง', 'Retry')}</button>
        </div>
      ) : (
        <div className="provider-grid">
          {visibleProviders.map((provider) => {
            const isExpanded = expanded === provider.provider_id
            const isOpn = provider.provider_id === 'opn'
            const environment = isOpn ? opnEnvironment : 'default'
            const hasCredentials = isOpn
              ? (environment === 'sandbox' ? provider.sandbox_has_credentials : provider.live_has_credentials)
              : provider.has_credentials
            const connectionState = isOpn
              ? (environment === 'sandbox' ? provider.sandbox_connection_state : provider.live_connection_state)
              : provider.connection_state
            const displayProvider = { ...provider, has_credentials: hasCredentials, connection_state: connectionState }
            const categoryLabel = provider.category === 'bank'
              ? t('ธนาคาร', 'BANK')
              : provider.category === 'gateway'
                ? 'PAYMENT GATEWAY'
                : t('ตรวจสอบสลิป', 'VERIFICATION')
            const note = providerNotes[provider.provider_id] || t('เตรียม Adapter แยกจากระบบ Booking Core และตรวจสอบข้อกำหนดของผู้ให้บริการก่อนเปิดใช้งาน', 'Provider adapter is planned separately from the booking core; verify official requirements before activation.')
            return (
              <article className="provider-card" key={provider.provider_id}>
                <div className="provider-card-top">
                  <div className={`provider-mark provider-mark-${provider.category}`}>{provider.display_name.split(' ').map(part => part[0]).join('').slice(0, 4).toUpperCase()}</div>
                  <div className="provider-card-title">
                    <span>{categoryLabel}</span>
                    <h3>{provider.display_name}</h3>
                    <p>{provider.provider_id.toUpperCase()}</p>
                  </div>
                  <span className={`provider-status ${displayProvider.connection_state === 'configured' ? 'is-configured' : ''}`}>{statusLabel(displayProvider, t)}</span>
                </div>

                {isOpn && (
                  <div className="provider-environment">
                    <div className="provider-environment-switch" role="group" aria-label="Opn environment">
                      <button type="button" className={environment === 'sandbox' ? 'is-active' : ''} aria-pressed={environment === 'sandbox'} onClick={() => setOpnEnvironment('sandbox')}>Sandbox</button>
                      <button type="button" className={environment === 'live' ? 'is-active' : ''} aria-pressed={environment === 'live'} onClick={() => setOpnEnvironment('live')}>Live</button>
                    </div>
                    <p>{environment === 'sandbox'
                      ? t('โหมดทดสอบ: ใช้ Test Keys เท่านั้น ไม่มีการรับเงินจริง', 'Testing environment: test keys only; no real payments.')
                      : t('โหมด Live: เก็บ Credential แยกไว้ได้ แต่ยังล็อกการทดสอบและการรับเงินจริง', 'Live credentials can be stored separately, but testing and real payments remain locked.')}</p>
                  </div>
                )}

                <p className="provider-card-note">{note}</p>
                <div className="provider-capability-preview">
                  {(capabilities[provider.provider_id] || []).slice(0, 2).map((capability) => <span key={capability}>{capability}</span>)}
                  {(capabilities[provider.provider_id] || []).length > 2 && <span>+{capabilities[provider.provider_id].length - 2}</span>}
                </div>
                {isExpanded && (
                  <div className="provider-details">
                    <strong>{t('Credential fields ที่ระบบเตรียมไว้', 'Credential fields available')}</strong>
                    <ul>{(provider.credential_fields || []).map((field) => <li key={field}>{fieldLabels[field]?.[0] || field}</li>)}</ul>
                    <p>{t('รายการ Credential เป็นโครงสร้างตั้งต้น ไม่ใช่การยืนยันชื่อฟิลด์จาก API ทุกผลิตภัณฑ์ ต้องตรวจสอบเอกสารของ Provider ก่อนกรอกข้อมูลจริง', 'Credential fields are a starting schema, not a guarantee of exact API requirements. Verify the selected provider product documentation before entering credentials.')}</p>
                    <p>{isOpn
                      ? t('ขอบเขต Adapter ปัจจุบัน: ตรวจสอบการเชื่อมต่อ Sandbox เท่านั้น ยังไม่มี Charge, Webhook หรือ Live Payment', 'Current adapter scope: Sandbox connection test only. Charge creation, webhooks and live payments are not implemented.')
                      : provider.adapter_ready
                        ? t('มี Adapter พร้อมทดสอบ', 'Adapter available for testing')
                        : t('ยังไม่มี Provider Adapter สำหรับทดสอบหรือรับเงินจริง', 'No provider adapter is implemented for connection testing or live payments yet.')}</p>
                  </div>
                )}
                <div className="provider-card-actions">
                  <button className="provider-details-button" type="button" aria-expanded={isExpanded} onClick={() => setExpanded(isExpanded ? '' : provider.provider_id)}>
                    {isExpanded ? t('ซ่อนรายละเอียด', 'Hide details') : t('ดูรายละเอียด', 'View details')} <span aria-hidden="true">{isExpanded ? '−' : '+'}</span>
                  </button>
                  <button
                    className="provider-test-button"
                    type="button"
                    disabled={!provider.adapter_ready || !hasCredentials || Boolean(testingProvider) || (isOpn && environment !== 'sandbox')}
                    title={isOpn && environment === 'live' ? t('Live ยังไม่เปิดทดสอบ', 'Live testing is not available yet') : ''}
                    onClick={() => testConnection(provider, environment)}
                  >
                    {testingProvider === provider.provider_id
                      ? t('กำลังทดสอบ...', 'Testing...')
                      : isOpn && environment === 'live'
                        ? t('ยังไม่เปิดทดสอบ Live', 'Live test locked')
                        : isOpn
                          ? t('ทดสอบ Sandbox', 'Test Sandbox')
                          : t('ทดสอบการเชื่อมต่อ', 'Test connection')}
                  </button>
                  <button className="provider-connect-button" type="button" onClick={() => openConnect(provider, environment)}>
                    {hasCredentials
                      ? t('แก้ไข Credential', 'Update credentials')
                      : isOpn
                        ? t('ตั้งค่า Credential', 'Configure credentials')
                        : t('Connect', 'Connect')}
                  </button>
                </div>
              </article>
            )
          })}
          {visibleProviders.length === 0 && <div className="provider-empty">{t('ไม่พบ Provider ที่ตรงกับคำค้นหา', 'No providers match your search.')}</div>}
        </div>
      )}

      <p className="provider-disclaimer">{t('หมายเหตุ: Opn Sandbox และ Live ใช้ Credential คนละชุด Live ถูกล็อกไว้และไม่มีการส่งคำขอรับเงินจริงในเวอร์ชันนี้ ส่วน PromptPay QR ปัจจุบันยังแยกจากระบบนี้', 'Opn Sandbox and Live use separate credential sets. Live remains locked and no live payment requests are made in this release. Existing PromptPay QR remains independent.')}</p>

      {activeProvider && (
        <div className="provider-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) closeConnect() }}>
          <section className="provider-connect-modal" role="dialog" aria-modal="true" aria-labelledby="provider-connect-title">
            <div className="provider-modal-heading">
              <div>
                <span className="gold-text">SECURE CREDENTIAL VAULT</span>
                <h3 id="provider-connect-title">{t('ตั้งค่า ', 'Configure ')}{activeProvider.display_name}</h3>
                <p>{t('Credential จะถูกเข้ารหัสก่อนจัดเก็บ และไม่สามารถเรียกดูย้อนหลังจากหน้าเว็บได้', 'Credentials are encrypted at rest and cannot be retrieved from the browser after saving.')}</p>
              </div>
              <button type="button" className="provider-modal-close" onClick={closeConnect} disabled={saving} aria-label={t('ปิด', 'Close')}>×</button>
            </div>
            {activeProvider.provider_id === 'opn' && (
              <div className={`provider-modal-environment ${activeEnvironment === 'live' ? 'is-live' : ''}`}>
                <strong>{activeEnvironment === 'sandbox' ? 'SANDBOX CREDENTIALS' : 'LIVE CREDENTIALS — LOCKED'}</strong>
                <p>{activeEnvironment === 'sandbox'
                  ? t('ใช้ pkey_test และ skey_test เท่านั้น', 'Use pkey_test and skey_test keys only.')
                  : t('จัดเก็บแยกใน Vault ได้ แต่ยังไม่สามารถทดสอบหรือใช้รับชำระเงินจริง', 'Stored separately in Vault; cannot be tested or used for live payments yet.')}</p>
              </div>
            )}
            <form onSubmit={saveCredentials}>
              <label className="provider-form-field">
                <span>Merchant ID <small>{t('ถ้ามี', 'Optional')}</small></span>
                <input value={merchantId} onChange={(event) => setMerchantId(event.target.value)} autoComplete="off" maxLength={128} placeholder="Merchant ID" />
              </label>
              <div className="provider-secret-fields">
                {(activeProvider.credential_fields || []).map((field) => (
                  <label className="provider-form-field" key={field}>
                    <span>{fieldLabels[field]?.[0] || field}</span>
                    <input
                      type={showSecrets ? 'text' : 'password'}
                      value={credentials[field] || ''}
                      onChange={(event) => setCredentials((current) => ({ ...current, [field]: event.target.value }))}
                      autoComplete="new-password"
                      spellCheck="false"
                      placeholder={t('กรอกค่า Credential', 'Enter credential value')}
                    />
                  </label>
                ))}
              </div>
              <label className="provider-show-secrets">
                <input type="checkbox" checked={showSecrets} onChange={(event) => setShowSecrets(event.target.checked)} />
                {t('แสดงค่าที่กำลังกรอก', 'Show values while typing')}
              </label>
              <div className="provider-vault-warning">
                {activeProvider.provider_id === 'opn'
                  ? t('Sandbox และ Live จะถูกบันทึกเป็นคนละชุด ห้ามนำ Key ข้ามโหมด ระบบจะตรวจรูปแบบ Key ก่อนจัดเก็บ และการบันทึก Live ไม่ได้เปิดรับเงินจริง', 'Sandbox and Live credentials are stored separately. Keys cannot be mixed between modes. Key formats are validated before storage; saving Live keys does not enable real payments.')
                  : t('เพื่อความปลอดภัย การบันทึกชุดใหม่จะแทนที่ Credential เดิมทั้งหมด กรุณากรอกค่าที่ต้องใช้ให้ครบทุกช่องก่อนบันทึก', 'For security, saving replaces the previous credential set. Re-enter every credential required by this provider before saving.')}
              </div>
              {feedback && <p className={feedbackError ? 'provider-modal-message is-error' : 'provider-modal-message'} role="alert">{feedback}</p>}
              <div className="provider-modal-actions">
                <button type="button" className="provider-cancel-button" onClick={closeConnect} disabled={saving}>{t('ยกเลิก', 'Cancel')}</button>
                <button type="submit" className="provider-connect-button" disabled={saving}>{saving ? t('กำลังบันทึก...', 'Saving...') : t('บันทึกลง Secure Vault', 'Save to Secure Vault')}</button>
              </div>
            </form>
          </section>
        </div>
      )}
    </section>
  )
}

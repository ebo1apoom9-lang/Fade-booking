import { useEffect, useState } from 'react';
import { supabase } from './supabase';
import './phone-verification.css';

export default function PhoneVerificationCard({ phone = '', verifiedAt = null, onVerified, tr }) {
  const [phoneValue, setPhoneValue] = useState(phone || '');
  const [otp, setOtp] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [notice, setNotice] = useState('');

  useEffect(() => setPhoneValue(phone || ''), [phone]);
  useEffect(() => {
    if (secondsLeft <= 0) return undefined;
    const timer = window.setTimeout(() => setSecondsLeft(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [secondsLeft]);

  const message = (key, fallback) => tr ? tr(key, fallback) : fallback;

  async function requestCode() {
    setBusy(true);
    setNotice('');
    try {
      const { data, error } = await supabase.functions.invoke('phone-otp', {
        body: { action: 'send', phone: phoneValue },
      });
      if (error) throw error;
      if (data?.error) {
        const messages = {
          SMS_PROVIDER_NOT_CONFIGURED: 'SMS provider is not configured yet.',
          SMS_DELIVERY_FAILED: 'SMS could not be sent. Please try again later.',
          RESEND_WAIT: 'Please wait before requesting another code.',
          RATE_LIMIT: 'Too many OTP requests. Please try again in 15 minutes.',
          INVALID_PHONE: 'Please enter a valid Thai mobile number.',
        };
        throw new Error(messages[data.error] || data.message || 'Could not send verification code.');
      }
      setSent(true);
      setOtp('');
      setSecondsLeft(data?.resendAfterSeconds || 60);
      setNotice(message('ส่งรหัส OTP แล้ว กรุณาตรวจสอบ SMS', 'Verification code sent. Check your SMS.'));
    } catch (error) {
      setNotice(error.message || 'Could not send verification code.');
    } finally {
      setBusy(false);
    }
  }

  async function verifyCode() {
    setBusy(true);
    setNotice('');
    try {
      const { data, error } = await supabase.functions.invoke('phone-otp', {
        body: { action: 'verify', phone: phoneValue, otp },
      });
      if (error) throw error;
      if (data?.error || !data?.verified) {
        const messages = {
          INVALID: 'Incorrect code. Please check and try again.',
          EXPIRED: 'This code has expired. Request a new one.',
          TOO_MANY_ATTEMPTS: 'Too many incorrect attempts. Request a new code.',
          NOT_FOUND: 'No active code found. Request a new code.',
          ALREADY_USED: 'This code has already been used.',
        };
        throw new Error(messages[data?.error] || 'Phone verification failed.');
      }
      setSent(false);
      setOtp('');
      setNotice(message('ยืนยันเบอร์โทรศัพท์สำเร็จ', 'Phone number verified successfully.'));
      onVerified?.(data.phone);
    } catch (error) {
      setNotice(error.message || 'Phone verification failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="phone-verification-card" aria-live="polite">
      <div className="phone-verification-heading">
        <div>
          <span className="phone-verification-eyebrow">FADE SECURITY</span>
          <h3>{message('ยืนยันเบอร์โทรศัพท์', 'Phone Verification')}</h3>
        </div>
        <span className={verifiedAt ? 'phone-verification-status is-verified' : 'phone-verification-status'}>
          {verifiedAt ? message('ยืนยันแล้ว', 'Verified') : message('ยังไม่ยืนยัน', 'Not verified')}
        </span>
      </div>
      <p>{message('ยืนยันเบอร์โทรศัพท์เพื่อเพิ่มความปลอดภัยให้บัญชี FADE', 'Verify your mobile number to add an extra layer of security to your FADE account.')}</p>
      {verifiedAt ? (
        <div className="phone-verification-success">
          <span aria-hidden="true">✓</span>
          <span>{message('เบอร์โทรศัพท์นี้ได้รับการยืนยันแล้ว', 'This phone number has been verified.')}</span>
        </div>
      ) : (
        <>
          <label>
            {message('เบอร์โทรศัพท์มือถือ', 'Mobile Number')}
            <input
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              value={phoneValue}
              onChange={event => { setPhoneValue(event.target.value); setSent(false); setOtp(''); setNotice(''); }}
              placeholder="08X-XXX-XXXX"
              maxLength={20}
              disabled={busy || sent}
            />
          </label>
          {!sent ? (
            <button type="button" className="phone-verification-send" onClick={requestCode} disabled={busy || !phoneValue.trim()}>
              {busy ? message('กำลังส่ง...', 'Sending...') : message('ส่งรหัส OTP', 'Send OTP')}
            </button>
          ) : (
            <>
              <label>
                {message('รหัส OTP 6 หลัก', '6-digit OTP')}
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  value={otp}
                  onChange={event => setOtp(event.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="000000"
                  disabled={busy}
                />
              </label>
              <div className="phone-verification-actions">
                <button type="button" onClick={verifyCode} disabled={busy || otp.length !== 6}>
                  {busy ? message('กำลังตรวจสอบ...', 'Verifying...') : message('ยืนยันรหัส', 'Verify Code')}
                </button>
                <button type="button" className="phone-verification-resend" onClick={requestCode} disabled={busy || secondsLeft > 0}>
                  {secondsLeft > 0 ? message('ส่งใหม่ใน', 'Resend in') + ' ' + secondsLeft + 's' : message('ส่งรหัสอีกครั้ง', 'Resend Code')}
                </button>
              </div>
            </>
          )}
        </>
      )}
      {notice && <p className="phone-verification-notice">{notice}</p>}
      {!verifiedAt && <small>{message('รหัสมีอายุ 5 นาที และขอรหัสใหม่ได้หลัง 60 วินาที', 'Codes expire in 5 minutes. You can request another code after 60 seconds.')}</small>}
    </section>
  );
}

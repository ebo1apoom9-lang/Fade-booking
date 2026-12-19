import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import './service-management.css'

const blankService = {
  name: '', description: '', price_thb: '0', duration_minutes: '60',
  service_highlights: '', service_steps: '', products_used: '',
  service_image_url: '', is_active: true,
}
const blankAddon = {
  name: '', description: '', price_thb: '0', duration_minutes: '0',
  is_active: true, serviceIds: [],
}
const toLines = value => Array.isArray(value) ? value.join('\n') : ''
const fromLines = value => value.split('\n').map(item => item.trim()).filter(Boolean)

export default function ServiceManagementPage({ tr, onBack }) {
  const [services, setServices] = useState([])
  const [addons, setAddons] = useState([])
  const [links, setLinks] = useState([])
  const [serviceDraft, setServiceDraft] = useState(blankService)
  const [addonDraft, setAddonDraft] = useState(blankAddon)
  const [editingService, setEditingService] = useState(null)
  const [editingAddon, setEditingAddon] = useState(null)
  const [tab, setTab] = useState('services')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    const [serviceResult, addonResult, linkResult] = await Promise.all([
      supabase.from('services').select('*').order('sort_order'),
      supabase.from('global_addons').select('*').order('sort_order'),
      supabase.from('service_global_addons').select('service_id, addon_id'),
    ])
    const error = serviceResult.error || addonResult.error || linkResult.error
    if (error) setNotice(error.message)
    else {
      setServices(serviceResult.data || [])
      setAddons(addonResult.data || [])
      setLinks(linkResult.data || [])
    }
    setLoading(false)
  }, [])

  useEffect(() => { load() }, [load])

  const addonCounts = useMemo(() => {
    const counts = {}
    links.forEach(link => { counts[link.addon_id] = (counts[link.addon_id] || 0) + 1 })
    return counts
  }, [links])

  const startServiceEdit = service => {
    setEditingService(service?.id || null)
    setServiceDraft(service ? {
      name: service.name || '',
      description: service.description || '',
      price_thb: String(service.price_thb ?? 0),
      duration_minutes: String(service.duration_minutes ?? 60),
      service_highlights: toLines(service.service_highlights),
      service_steps: toLines(service.service_steps),
      products_used: toLines(service.products_used),
      service_image_url: service.service_image_url || '',
      is_active: service.is_active !== false,
    } : { ...blankService })
    setNotice('')
  }

  const saveService = async event => {
    event.preventDefault()
    setSaving(true); setNotice('')
    const payload = {
      name: serviceDraft.name.trim(),
      description: serviceDraft.description.trim() || null,
      price_thb: Number(serviceDraft.price_thb),
      duration_minutes: Number(serviceDraft.duration_minutes),
      service_highlights: fromLines(serviceDraft.service_highlights),
      service_steps: fromLines(serviceDraft.service_steps),
      products_used: fromLines(serviceDraft.products_used),
      service_image_url: serviceDraft.service_image_url.trim() || null,
      is_active: serviceDraft.is_active,
      updated_at: new Date().toISOString(),
    }
    const query = editingService
      ? supabase.from('services').update(payload).eq('id', editingService)
      : supabase.from('services').insert({ ...payload, sort_order: services.length + 1 })
    const { error } = await query
    if (error) setNotice(error.message)
    else { setNotice(tr('บันทึกบริการเรียบร้อย', 'Service saved.')); setEditingService(null); setServiceDraft({ ...blankService }); await load() }
    setSaving(false)
  }

  const startAddonEdit = addon => {
    setEditingAddon(addon?.id || null)
    setAddonDraft(addon ? {
      name: addon.name || '', description: addon.description || '',
      price_thb: String(addon.price_thb ?? 0),
      duration_minutes: String(addon.duration_minutes ?? 0),
      is_active: addon.is_active !== false,
      serviceIds: links.filter(link => link.addon_id === addon.id).map(link => link.service_id),
    } : { ...blankAddon })
    setNotice('')
  }

  const toggleServiceForAddon = serviceId => {
    setAddonDraft(current => ({
      ...current,
      serviceIds: current.serviceIds.includes(serviceId)
        ? current.serviceIds.filter(id => id !== serviceId)
        : [...current.serviceIds, serviceId],
    }))
  }

  const saveAddon = async event => {
    event.preventDefault()
    if (!addonDraft.serviceIds.length) {
      setNotice(tr('กรุณาเลือกบริการหลักอย่างน้อยหนึ่งรายการ', 'Choose at least one service for this add-on.'))
      return
    }
    setSaving(true); setNotice('')
    const payload = {
      name: addonDraft.name.trim(),
      description: addonDraft.description.trim() || null,
      price_thb: Number(addonDraft.price_thb),
      duration_minutes: Number(addonDraft.duration_minutes),
      is_active: addonDraft.is_active,
      updated_at: new Date().toISOString(),
    }
    const query = editingAddon
      ? supabase.from('global_addons').update(payload).eq('id', editingAddon).select('id').single()
      : supabase.from('global_addons').insert({ ...payload, sort_order: addons.length + 1 }).select('id').single()
    const { data, error } = await query
    if (error) {
      setNotice(error.message); setSaving(false); return
    }
    const addonId = data.id
    const selected = addonDraft.serviceIds
    const removeQuery = selected.length
      ? supabase.from('service_global_addons').delete().eq('addon_id', addonId).not('service_id', 'in', '(' + selected.join(',') + ')')
      : supabase.from('service_global_addons').delete().eq('addon_id', addonId)
    const removed = await removeQuery
    const inserted = selected.length
      ? await supabase.from('service_global_addons').upsert(selected.map(service_id => ({ service_id, addon_id: addonId })), { onConflict: 'service_id,addon_id' })
      : { error: null }
    if (removed.error || inserted.error) setNotice((removed.error || inserted.error).message)
    else {
      setNotice(tr('บันทึกบริการเสริมเรียบร้อย', 'Add-on saved.'))
      setEditingAddon(null); setAddonDraft({ ...blankAddon }); await load()
    }
    setSaving(false)
  }

  const deactivateAddon = async addon => {
    setSaving(true); setNotice('')
    const { error } = await supabase.from('global_addons').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', addon.id)
    setNotice(error ? error.message : tr('ปิดใช้งานบริการเสริมแล้ว', 'Add-on deactivated.'))
    await load(); setSaving(false)
  }

  const deactivateService = async service => {
    setSaving(true); setNotice('')
    const { error } = await supabase.from('services').update({ is_active: false, updated_at: new Date().toISOString() }).eq('id', service.id)
    setNotice(error ? error.message : tr('ปิดใช้งานบริการแล้ว', 'Service deactivated.'))
    await load(); setSaving(false)
  }

  const restoreService = async service => {
    setSaving(true); setNotice('')
    const { error } = await supabase.from('services').update({ is_active: true, updated_at: new Date().toISOString() }).eq('id', service.id)
    setNotice(error ? error.message : tr('เปิดใช้งานบริการแล้ว', 'Service activated.'))
    await load(); setSaving(false)
  }

  const restoreAddon = async addon => {
    setSaving(true); setNotice('')
    const { error } = await supabase.from('global_addons').update({ is_active: true, updated_at: new Date().toISOString() }).eq('id', addon.id)
    setNotice(error ? error.message : tr('เปิดใช้งานบริการเสริมแล้ว', 'Add-on activated.'))
    await load(); setSaving(false)
  }

  return (
    <section className="auth-card service-management-page">
      <div className="service-management-heading">
        <div>
          <span className="gold-text">FADE · SERVICE MANAGEMENT</span>
          <h2>{tr('จัดการบริการ', 'Service Management')}</h2>
          <p>{tr('จัดการบริการ ราคา ระยะเวลา รายละเอียดประสบการณ์ และบริการเสริมส่วนกลาง', 'Manage services, pricing, duration, service experience and shared add-ons.')}</p>
        </div>
        <button type="button" className="secondary-button" onClick={onBack}>{tr('กลับไปตั้งค่าร้าน', 'Back to Shop Settings')}</button>
      </div>

      <div className="service-management-tabs" role="tablist">
        <button type="button" className={tab === 'services' ? 'active' : ''} onClick={() => { setTab('services'); setNotice('') }}>{tr('บริการหลัก', 'Services')} <span>{services.length}</span></button>
        <button type="button" className={tab === 'addons' ? 'active' : ''} onClick={() => { setTab('addons'); setNotice('') }}>{tr('บริการเสริมส่วนกลาง', 'Global Add-ons')} <span>{addons.length}</span></button>
      </div>

      {notice && <p className="service-management-notice" role="status">{notice}</p>}
      {loading ? <p>{tr('กำลังโหลดข้อมูล...', 'Loading service data...')}</p> : tab === 'services' ? (
        <div className="service-management-layout">
          <div className="service-management-list">
            <div className="service-management-list-head"><strong>{tr('รายการบริการ', 'SERVICE CATALOG')}</strong><button type="button" onClick={() => startServiceEdit(null)}>＋ {tr('เพิ่มบริการ', 'Add Service')}</button></div>
            {services.map(service => (
              <article className={'service-management-item' + (editingService === service.id ? ' selected' : '')} key={service.id}>
                <div className="service-management-item-copy">
                  <strong>{service.name}</strong>
                  <span>{Number(service.price_thb).toLocaleString()} THB · {service.duration_minutes} min</span>
                  <small>{service.is_active ? tr('เปิดให้จอง', 'Active') : tr('ปิดใช้งาน', 'Inactive')}</small>
                </div>
                <div className="service-management-item-actions">
                  <button type="button" onClick={() => startServiceEdit(service)}>{tr('แก้ไข', 'Edit')}</button>
                  {service.is_active
                    ? <button type="button" className="danger" disabled={saving} onClick={() => deactivateService(service)}>{tr('ปิด', 'Disable')}</button>
                    : <button type="button" disabled={saving} onClick={() => restoreService(service)}>{tr('เปิด', 'Enable')}</button>}
                </div>
              </article>
            ))}
          </div>

          <form className="service-management-form" onSubmit={saveService}>
            <h3>{editingService ? tr('แก้ไขบริการ', 'Edit Service') : tr('เพิ่มบริการใหม่', 'New Service')}</h3>
            <label>{tr('ชื่อบริการ', 'Service name')}<input required maxLength={100} value={serviceDraft.name} onChange={e => setServiceDraft({ ...serviceDraft, name: e.target.value })} /></label>
            <label>{tr('คำอธิบายบริการ', 'Description')}<textarea rows={3} maxLength={1200} value={serviceDraft.description} onChange={e => setServiceDraft({ ...serviceDraft, description: e.target.value })} /></label>
            <div className="service-management-fields">
              <label>{tr('ราคา (บาท)', 'Price (THB)')}<input type="number" min="0" step="1" required value={serviceDraft.price_thb} onChange={e => setServiceDraft({ ...serviceDraft, price_thb: e.target.value })} /></label>
              <label>{tr('ระยะเวลา (นาที)', 'Duration (minutes)')}<input type="number" min="1" max="600" required value={serviceDraft.duration_minutes} onChange={e => setServiceDraft({ ...serviceDraft, duration_minutes: e.target.value })} /></label>
            </div>
            <label>{tr('จุดเด่นของบริการ (หนึ่งรายการต่อบรรทัด)', 'Service highlights (one per line)')}<textarea rows={3} value={serviceDraft.service_highlights} onChange={e => setServiceDraft({ ...serviceDraft, service_highlights: e.target.value })} /></label>
            <label>{tr('ขั้นตอนการให้บริการ (หนึ่งขั้นตอนต่อบรรทัด)', 'Service steps (one per line)')}<textarea rows={5} value={serviceDraft.service_steps} onChange={e => setServiceDraft({ ...serviceDraft, service_steps: e.target.value })} /></label>
            <label>{tr('ผลิตภัณฑ์ที่ใช้ (หนึ่งรายการต่อบรรทัด)', 'Products used (one per line)')}<textarea rows={3} value={serviceDraft.products_used} onChange={e => setServiceDraft({ ...serviceDraft, products_used: e.target.value })} /></label>
            <label>{tr('URL ภาพบริการ (ไม่บังคับ)', 'Service image URL (optional)')}<input type="url" value={serviceDraft.service_image_url} onChange={e => setServiceDraft({ ...serviceDraft, service_image_url: e.target.value })} /></label>
            <label className="service-management-check"><input type="checkbox" checked={serviceDraft.is_active} onChange={e => setServiceDraft({ ...serviceDraft, is_active: e.target.checked })} />{tr('เปิดให้ลูกค้าจองบริการนี้', 'Available for customer bookings')}</label>
            <div className="service-management-form-actions"><button type="submit" disabled={saving}>{saving ? tr('กำลังบันทึก...', 'Saving...') : tr('บันทึกบริการ', 'Save Service')}</button><button type="button" className="secondary-button" onClick={() => startServiceEdit(null)}>{tr('ล้างฟอร์ม', 'Clear')}</button></div>
          </form>
        </div>
      ) : (
        <div className="service-management-layout">
          <div className="service-management-list">
            <div className="service-management-list-head"><strong>{tr('บริการเสริมส่วนกลาง', 'GLOBAL ADD-ONS')}</strong><button type="button" onClick={() => startAddonEdit(null)}>＋ {tr('เพิ่ม Add-on', 'Add Add-on')}</button></div>
            {addons.map(addon => (
              <article className={'service-management-item' + (editingAddon === addon.id ? ' selected' : '')} key={addon.id}>
                <div className="service-management-item-copy">
                  <strong>{addon.name}</strong>
                  <span>{Number(addon.price_thb).toLocaleString()} THB · +{addon.duration_minutes} min</span>
                  <small>{addonCounts[addon.id] || 0} {tr('บริการที่รองรับ', 'eligible services')} · {addon.is_active ? tr('เปิดใช้งาน', 'Active') : tr('ปิดใช้งาน', 'Inactive')}</small>
                </div>
                <div className="service-management-item-actions">
                  <button type="button" onClick={() => startAddonEdit(addon)}>{tr('แก้ไข', 'Edit')}</button>
                  {addon.is_active
                    ? <button type="button" className="danger" disabled={saving} onClick={() => deactivateAddon(addon)}>{tr('ปิด', 'Disable')}</button>
                    : <button type="button" disabled={saving} onClick={() => restoreAddon(addon)}>{tr('เปิด', 'Enable')}</button>}
                </div>
              </article>
            ))}
            <p className="service-management-hint">{tr('Add-on หนึ่งรายการสร้างเพียงครั้งเดียว และกำหนดให้ใช้ร่วมกับบริการหลักได้หลายรายการ', 'Create each add-on once, then make it available across multiple main services.')}</p>
          </div>

          <form className="service-management-form" onSubmit={saveAddon}>
            <h3>{editingAddon ? tr('แก้ไขบริการเสริม', 'Edit Add-on') : tr('เพิ่มบริการเสริมใหม่', 'New Global Add-on')}</h3>
            <label>{tr('ชื่อบริการเสริม', 'Add-on name')}<input required maxLength={100} value={addonDraft.name} onChange={e => setAddonDraft({ ...addonDraft, name: e.target.value })} /></label>
            <label>{tr('คำอธิบาย', 'Description')}<textarea rows={3} value={addonDraft.description} onChange={e => setAddonDraft({ ...addonDraft, description: e.target.value })} /></label>
            <div className="service-management-fields">
              <label>{tr('ราคาเพิ่ม (บาท)', 'Additional price (THB)')}<input type="number" min="0" step="1" required value={addonDraft.price_thb} onChange={e => setAddonDraft({ ...addonDraft, price_thb: e.target.value })} /></label>
              <label>{tr('เวลาเพิ่ม (นาที)', 'Additional time (minutes)')}<input type="number" min="0" max="600" required value={addonDraft.duration_minutes} onChange={e => setAddonDraft({ ...addonDraft, duration_minutes: e.target.value })} /></label>
            </div>
            <fieldset className="service-management-service-options">
              <legend>{tr('อนุญาตให้ใช้กับบริการหลัก', 'Available with services')}</legend>
              {services.map(service => <label className="service-management-check" key={service.id}><input type="checkbox" checked={addonDraft.serviceIds.includes(service.id)} onChange={() => toggleServiceForAddon(service.id)} />{service.name}</label>)}
            </fieldset>
            <label className="service-management-check"><input type="checkbox" checked={addonDraft.is_active} onChange={e => setAddonDraft({ ...addonDraft, is_active: e.target.checked })} />{tr('เปิดใช้งาน Add-on นี้', 'Enable this add-on')}</label>
            <div className="service-management-form-actions"><button type="submit" disabled={saving}>{saving ? tr('กำลังบันทึก...', 'Saving...') : tr('บันทึก Add-on', 'Save Add-on')}</button><button type="button" className="secondary-button" onClick={() => startAddonEdit(null)}>{tr('ล้างฟอร์ม', 'Clear')}</button></div>
          </form>
        </div>
      )}
    </section>
  )
}

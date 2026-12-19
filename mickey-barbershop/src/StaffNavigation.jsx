function StaffNavigation({ isBarber, isOwner, mobileSidebarOpen, setMobileSidebarOpen, activeStaffPage, setActiveStaffPage, startBarberAccountEdit, setShowLogoutConfirm, loading, tr }) {
  return (
    <>
      <button
    type="button"
    className="mobile-sidebar-toggle customer-mobile-sidebar-toggle"
    aria-label={tr('เปิดเมนูนำทาง', 'Open navigation menu')}
    aria-controls="staff-navigation"
    aria-expanded={mobileSidebarOpen}
    onClick={() => setMobileSidebarOpen((open) => !open)}
  >
    <span className="hamburger-lines" aria-hidden="true"><i /><i /><i /></span>
  </button>
  {mobileSidebarOpen && <button type="button" className="staff-sidebar-backdrop customer-sidebar-backdrop" aria-label={tr('ปิดเมนูนำทาง', 'Close navigation menu')} onClick={() => setMobileSidebarOpen(false)} />}
  <aside id="staff-navigation" className={"staff-sidebar " + (mobileSidebarOpen ? "is-open" : "")} onClick={(event) => {
    if (event.target.closest('a')) setMobileSidebarOpen(false)
  }}>
  <div className="sidebar-brand">
    FADE<span>BARBER STUDIO</span>
  </div>

  <a
    href="#schedule"
    className={activeStaffPage === 'schedule' ? 'active' : ''}
    onClick={(e) => {
      e.preventDefault()
      setActiveStaffPage('schedule')
    }}
  >
    {tr('ตารางคิวร้าน', 'Shop Schedule')}
  </a>

  {isBarber && (
    <>
    <a
      href="#stock"
      className={activeStaffPage === 'stock' ? 'active' : ''}
      onClick={(e) => {
        e.preventDefault()
        setActiveStaffPage('stock')
      }}
    >
      {tr('สต๊อกสินค้า', 'Stock Inventory')}
    </a>
    <a
      href="#account"
      className={activeStaffPage === 'account' ? 'active' : ''}
      onClick={(e) => {
        e.preventDefault()
        startBarberAccountEdit()
        setActiveStaffPage('account')
        setMobileSidebarOpen(false)
      }}
    >
      {tr('แก้ไขบัญชี', 'Edit Account')}
    </a>
    </>
  )}

  {isOwner && (
    <>
      <a
        href="#reports"
        className={activeStaffPage === 'reports' ? 'active' : ''}
        onClick={(e) => {
  e.preventDefault()
  setActiveStaffPage('reports')
        }}
      >
        {tr('รายงานร้าน', 'Reports')}
      </a>

      <a
        href="#payment-review"
        className={activeStaffPage === 'payment-review' ? 'active' : ''}
        onClick={(e) => {
          e.preventDefault()
          setActiveStaffPage('payment-review')
        }}
      >
        {tr('ตรวจสอบสลิป', 'Payment Review')}
      </a>

      <a
        href="#payment-providers"
        className={activeStaffPage === 'payment-providers' ? 'active' : ''}
        onClick={(e) => {
          e.preventDefault()
          setActiveStaffPage('payment-providers')
        }}
      >
        {tr('ผู้ให้บริการชำระเงิน', 'Payment Providers')}
      </a>

      <a
        href="#customers"
        className={activeStaffPage === 'customers' ? 'active' : ''}
        onClick={(e) => {
  e.preventDefault()
  setActiveStaffPage('customers')
        }}
      >
        {tr('\u0e08\u0e31\u0e14\u0e01\u0e32\u0e23 User', 'User Management')}
      </a>

      <a
        href="#products"
        className={activeStaffPage === 'products' ? 'active' : ''}
        onClick={(e) => {
  e.preventDefault()
  setActiveStaffPage('products')
        }}
      >
        {tr('\u0e08\u0e31\u0e14\u0e01\u0e32\u0e23\u0e2a\u0e34\u0e19\u0e04\u0e49\u0e32', 'Products')}
      </a>

      <a
        href="#barbers"
        className={activeStaffPage === 'barbers' ? 'active' : ''}
        onClick={(e) => {
  e.preventDefault()
  setActiveStaffPage('barbers')
        }}
      >
        {tr('จัดการช่างตัดผม', 'Barbers')}
      </a>

      <a
        href="#settings"
        className={activeStaffPage === 'settings' ? 'active' : ''}
        onClick={(e) => {
  e.preventDefault()
  setActiveStaffPage('settings')
        }}
      >
        {tr('ตั้งค่าร้าน', 'Settings')}
      </a>
    </>
  )}

  <button
    type="button"
    className="customer-sidebar-logout"
    onClick={() => setShowLogoutConfirm(true)}
    disabled={loading}
  >
    {tr('ออกจากระบบ', 'Sign Out')}
  </button>
</aside>
    </>
  )
}

export default StaffNavigation

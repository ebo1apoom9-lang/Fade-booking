function StaffNavigation({
  isBarber,
  isOwner,
  isManager,
  canViewSchedule,
  canManageSchedule,
  mobileSidebarOpen,
  setMobileSidebarOpen,
  activeStaffPage,
  setActiveStaffPage,
  startBarberAccountEdit,
  setShowLogoutConfirm,
  loading,
  tr,
}) {
  const navItem = (key, label, href = key) => (
    <a
      href={`#${href}`}
      className={activeStaffPage === key ? 'active' : ''}
      onClick={(event) => {
        event.preventDefault()
        setActiveStaffPage(key)
        setMobileSidebarOpen(false)
      }}
    >
      {label}
    </a>
  )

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
      {mobileSidebarOpen && (
        <button
          type="button"
          className="staff-sidebar-backdrop customer-sidebar-backdrop"
          aria-label={tr('ปิดเมนูนำทาง', 'Close navigation menu')}
          onClick={() => setMobileSidebarOpen(false)}
        />
      )}
      <aside
        id="staff-navigation"
        className={"staff-sidebar " + (mobileSidebarOpen ? "is-open" : "")}
        onClick={(event) => {
          if (event.target.closest('a')) setMobileSidebarOpen(false)
        }}
      >
        <div className="sidebar-brand">
          FADE<span>BARBER STUDIO</span>
        </div>

        {(!isManager || canViewSchedule) && navItem('schedule', tr('ตารางคิวร้าน', 'Shop Schedule'))}

        {isBarber && (
          <>
            {navItem('stock', tr('สต๊อกสินค้า', 'Stock Inventory'))}
            <a
              href="#account"
              className={activeStaffPage === 'account' ? 'active' : ''}
              onClick={(event) => {
                event.preventDefault()
                startBarberAccountEdit()
                setActiveStaffPage('account')
                setMobileSidebarOpen(false)
              }}
            >
              {tr('แก้ไขบัญชี', 'Edit Account')}
            </a>
          </>
        )}

        {isManager && canManageSchedule && navItem('barbers', tr('จัดการตารางทีม', 'Team Availability'))}

        {isOwner && (
          <>
            {navItem('reports', tr('รายงานร้าน', 'Reports'))}
            {navItem('payment-review', tr('ตรวจสอบสลิป', 'Payment Review'))}
            {navItem('payment-providers', tr('ผู้ให้บริการชำระเงิน', 'Payment Providers'))}
            {navItem('customers', tr('จัดการ User', 'User Management'))}
            {navItem('products', tr('จัดการสินค้า', 'Products'))}
            {navItem('barbers', tr('จัดการทีม', 'Team Management'))}
            {navItem('settings', tr('ตั้งค่าร้าน', 'Settings'))}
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

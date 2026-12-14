import AnimatedNumber from './AnimatedNumber'

function OwnerReports({
  todayBookings,
  todayOnline,
  todayWalkIn,
  todayCompleted,
  todayCancelled,
  todayNoShow,
  todayRevenue,
  monthRevenue,
  monthCompleted,
  completedServicePerformance,
  onRefresh,
  loading,
  money,
  tr,
}) {
  return (
    <section id="owner-reports" className="auth-card owner-reports-section">
      <span className="gold-text">OWNER REPORTS</span>
      <h2>{tr('รายงานประจำวันและสรุปยอดบริการ', 'Daily & Service Reports')}</h2>

      <section className="auth-card today-overview">
        <span className="gold-text">TODAY OVERVIEW</span>
        <h2>{tr('ภาพรวมประจำวัน', 'Daily Overview')}</h2>

        <div className="booking-summary">
          <div className="summary-row">
            <span>{tr('คิวที่จองวันนี้', "Today's Bookings")}</span>
            <strong>
              {todayBookings} {tr('รายการ', 'bookings')}
            </strong>
          </div>

          <div className="summary-row">
            <span>{tr('คิวออนไลน์วันนี้', 'Online Bookings Today')}</span>
            <strong>{todayOnline} {tr('รายการ', 'bookings')}</strong>
          </div>

          <div className="summary-row">
            <span>{tr('ลูกค้า Walk-in วันนี้', 'Walk-in Today')}</span>
            <strong>{todayWalkIn} {tr('รายการ', 'bookings')}</strong>
          </div>

          <div className="summary-row">
            <span>{tr('คิวที่ให้บริการเสร็จสิ้นวันนี้', 'Completed Today')}</span>
            <strong>{todayCompleted} {tr('รายการ', 'bookings')}</strong>
          </div>

          <div className="summary-row">
            <span>{tr('คิวที่ยกเลิกวันนี้', 'Cancelled Today')}</span>
            <strong>{todayCancelled} {tr('รายการ', 'bookings')}</strong>
          </div>

          <div className="summary-row">
            <span>{tr('ลูกค้าที่ไม่มาตามนัดวันนี้', 'No-show Today')}</span>
            <strong>{todayNoShow} {tr('รายการ', 'bookings')}</strong>
          </div>

          <div className="summary-row summary-revenue">
            <span>{tr('รายได้จากบริการที่เสร็จสิ้นวันนี้', "Today's Revenue")}</span>
            <strong>{money(todayRevenue)}</strong>
          </div>
        </div>

        <button
          type="button"
          className="refresh-button"
          onClick={onRefresh}
          disabled={loading}
        >
          {tr('รีเฟรชข้อมูล', 'Refresh Data')}
        </button>
      </section>

      <div className="booking-summary">
        <div className="summary-row">
          <span>
            {tr(
              'รายได้เดือนนี้ (เฉพาะคิวที่เสร็จสิ้น)',
              'Monthly Revenue (Completed Only)',
            )}
          </span>
          <strong>{money(monthRevenue)}</strong>
        </div>

        <div className="summary-row">
          <span>
            {tr(
              'จำนวนบริการที่เสร็จสิ้นในเดือนนี้',
              'Completed Services This Month',
            )}
          </span>
          <strong>
            <AnimatedNumber value={monthCompleted} />
          </strong>
        </div>
      </div>

      <p className="booking-note">
        {tr(
          'รายงานนี้นับเฉพาะคิวที่มีสถานะเสร็จสิ้น และอ้างอิงข้อมูลการจองจากระบบ',
          'Reports count Completed bookings only and use bookings currently loaded from the system.',
        )}
      </p>
    </section>
  )
}

export default OwnerReports

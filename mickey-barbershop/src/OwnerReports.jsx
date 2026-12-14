import AnimatedNumber from './AnimatedNumber'

function OwnerReports({
  todayBookings,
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
      <h2>{tr('รายงานยอดขายและบริการ', 'Sales & Service Reports')}</h2>

      <section className="auth-card today-overview">
        <span className="gold-text">TODAY OVERVIEW</span>
        <h2>{tr('ภาพรวมวันนี้', 'Today Overview')}</h2>

        <div className="booking-summary">
          <div className="summary-row">
            <span>{tr('คิววันนี้', "Today's Bookings")}</span>
            <strong>
              {todayBookings} {tr('รายการ', 'bookings')}
            </strong>
          </div>

          <div className="summary-row">
            <span>{tr('คิวที่เสร็จสิ้นวันนี้', 'Completed Today')}</span>
            <strong>{todayCompleted} {tr('รายการ', 'bookings')}</strong>
          </div>

          <div className="summary-row">
            <span>{tr('ยกเลิกวันนี้', 'Cancelled Today')}</span>
            <strong>{todayCancelled} {tr('รายการ', 'bookings')}</strong>
          </div>

          <div className="summary-row">
            <span>{tr('ไม่มาตามนัดวันนี้', 'No-show Today')}</span>
            <strong>{todayNoShow} {tr('รายการ', 'bookings')}</strong>
          </div>

          <div className="summary-row summary-revenue">
            <span>{tr('ยอดบริการที่เสร็จสิ้นวันนี้', "Today's Revenue")}</span>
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
              'รายได้เดือนนี้ (เฉพาะ Completed)',
              'Monthly Revenue (Completed Only)',
            )}
          </span>
          <strong>{money(monthRevenue)}</strong>
        </div>

        <div className="summary-row">
          <span>
            {tr(
              'จำนวนบริการที่เสร็จสิ้นเดือนนี้',
              'Completed Services This Month',
            )}
          </span>
          <strong>
            <AnimatedNumber value={monthCompleted} />
          </strong>
        </div>
      </div>

      <h3>{tr('บริการยอดนิยมแยกตามช่าง', 'Popular Services by Barber')}</h3>
      <div className="owner-table-wrap">
        <table className="owner-booking-table">
          <thead>
            <tr>
              <th>{tr('บริการ', 'Service')}</th>
              <th>{tr('ช่าง', 'Barber')}</th>
              <th>{tr('จำนวนที่ให้บริการจริง', 'Completed')}</th>
              <th>{tr('รายได้', 'Revenue')}</th>
            </tr>
          </thead>
          <tbody>
            {completedServicePerformance.map((item) => (
              <tr key={`${item.service}-${item.barber}`}>
                <td>{item.service}</td>
                <td>{item.barber}</td>
                <td>{item.count}</td>
                <td>{money(item.revenue)}</td>
              </tr>
            ))}

            {!completedServicePerformance.length && (
              <tr>
                <td colSpan={4}>
                  {tr(
                    'ยังไม่มีรายการ Completed สำหรับรายงาน',
                    'No completed bookings available for reports yet.',
                  )}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <p className="booking-note">
        {tr(
          'รายงานนี้นับเฉพาะคิว Completed และอ้างอิงรายการจองที่โหลดจากระบบ',
          'Reports count Completed bookings only and use bookings currently loaded from the system.',
        )}
      </p>
    </section>
  )
}

export default OwnerReports

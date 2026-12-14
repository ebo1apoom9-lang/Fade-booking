import AnimatedNumber from './AnimatedNumber'
import OwnerOverviewCards from './OwnerOverviewCards'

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
      <h2>{tr('เธฃเธฒเธขเธเธฒเธเธขเธญเธ”เธเธฒเธขเนเธฅเธฐเธเธฃเธดเธเธฒเธฃ', 'Sales & Service Reports')}</h2>

      <OwnerOverviewCards
        total={todayBookings}
        online={todayOnline}
        walkIn={todayWalkIn}
        completed={todayCompleted}
        cancelled={todayCancelled}
        noShow={todayNoShow}
        revenue={money(todayRevenue)}
        tr={tr}
      />
      <button type="button" className="refresh-button" onClick={onRefresh} disabled={loading}>
        {tr('รีเฟรชข้อมูล', 'Refresh Data')}
      </button>

      <div className="booking-summary">
        <div className="summary-row">
          <span>
            {tr(
              'เธฃเธฒเธขเนเธ”เนเน€เธ”เธทเธญเธเธเธตเน (เน€เธเธเธฒเธฐ Completed)',
              'Monthly Revenue (Completed Only)',
            )}
          </span>
          <strong>{money(monthRevenue)}</strong>
        </div>

        <div className="summary-row">
          <span>
            {tr(
              'เธเธณเธเธงเธเธเธฃเธดเธเธฒเธฃเธ—เธตเนเน€เธชเธฃเนเธเธชเธดเนเธเน€เธ”เธทเธญเธเธเธตเน',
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
          'เธฃเธฒเธขเธเธฒเธเธเธตเนเธเธฑเธเน€เธเธเธฒเธฐเธเธดเธง Completed เนเธฅเธฐเธญเนเธฒเธเธญเธดเธเธฃเธฒเธขเธเธฒเธฃเธเธญเธเธ—เธตเนเนเธซเธฅเธ”เธเธฒเธเธฃเธฐเธเธ',
          'Reports count Completed bookings only and use bookings currently loaded from the system.',
        )}
      </p>
    </section>
  )
}

export default OwnerReports


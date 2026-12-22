import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from './supabase'
import { money, bangkokDate, formatDateTime, statusLabel } from './utils'
import CustomerNavigation from './CustomerNavigation'
import StaffPageSkeleton from './StaffPageSkeleton'
import AnimatedNumber from './AnimatedNumber'
import CalendarDatePicker from './CalendarDatePicker'
import WorkspaceHeading from './WorkspaceHeading'
import StaffNavigation from './StaffNavigation'
import OwnerReports from './OwnerReports'
import PromptPayPayment from './PromptPayPayment'
import OwnerPaymentReview, { OwnerPaymentSettings } from './OwnerPaymentReview'
import GlassRefractionBackdrop from './GlassRefractionBackdrop'

const ProductsPage = lazy(() => import('./ProductsPage'))
const StockPage = lazy(() => import('./StockPage'))
const PaymentProvidersPage = lazy(() => import('./PaymentProvidersPage'))
const ServiceManagementPage = lazy(() => import('./ServiceManagementPage'))
function App() {
  const [user, setUser] = useState(null)
  const [customer, setCustomer] = useState(null)
  const [staffProfile, setStaffProfile] = useState(null)
  const [managerPermissions, setManagerPermissions] = useState([])
  const [authInitialized, setAuthInitialized] = useState(false)
  const [profileLoading, setProfileLoading] = useState(true)

 const [route, setRoute] = useState(window.location.pathname || '/login')
const [showBrandSplash, setShowBrandSplash] = useState(() => sessionStorage.getItem('mickey-splash-seen') !== '1')

useEffect(() => {
  if (!showBrandSplash) return
  const timer = window.setTimeout(() => {
    setShowBrandSplash(false)
    sessionStorage.setItem('mickey-splash-seen', '1')
  }, 950)
  return () => window.clearTimeout(timer)
}, [showBrandSplash])

const [activeStaffPage, setActiveStaffPage] = useState('schedule')
const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false)
const [mobileCustomerNavOpen, setMobileCustomerNavOpen] = useState(false)
const [showLogoutConfirm, setShowLogoutConfirm] = useState(false)

// Always dismiss mobile drawers when the active route changes or browser history navigates.
useEffect(() => {
  setMobileCustomerNavOpen(false)
  setMobileSidebarOpen(false)
}, [route])

const [language, setLanguage] = useState(() => {
  return localStorage.getItem('mickey-language') || 'th'
})

useEffect(() => {
  localStorage.setItem('mickey-language', language)
}, [language])

  const tr = (thai, english) => {
  return language === 'th' ? thai : english
}

  async function copyBookingCode(code) {
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setMessage(tr('เธเธฑเธ”เธฅเธญเธเธฃเธซเธฑเธชเธเธฒเธฃเธเธญเธเนเธฅเนเธง', 'Booking reference copied.'))
    } catch {
      const input = document.createElement('textarea')
      input.value = code
      input.setAttribute('readonly', '')
      input.style.position = 'fixed'
      input.style.opacity = '0'
      document.body.appendChild(input)
      input.select()
      const copied = document.execCommand('copy')
      input.remove()
      setMessage(copied ? tr('เธเธฑเธ”เธฅเธญเธเธฃเธซเธฑเธชเธเธฒเธฃเธเธญเธเนเธฅเนเธง', 'Booking reference copied.') : tr('เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเธฑเธ”เธฅเธญเธเธฃเธซเธฑเธชเนเธ”เน', 'Could not copy the booking reference.'))
    }
  }
  const [mode, setMode] = useState('login')
  const [loading, setLoading] = useState(false)
  const [bookingActionLoading, setBookingActionLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [, setClockTick] = useState(0)

  // Re-render schedule availability as time passes, without requiring a page refresh.
  useEffect(() => {
    const timer = window.setInterval(() => setClockTick((tick) => tick + 1), 15000)
    return () => window.clearInterval(timer)
  }, [])

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
const [confirmPassword, setConfirmPassword] = useState('')
const [recoveryReady, setRecoveryReady] = useState(false)

  const [services, setServices] = useState([])
  const [barbers, setBarbers] = useState([])
  const [bookings, setBookings] = useState([])
  const [ownerBookings, setOwnerBookings] = useState([])
const [ownerCustomers, setOwnerCustomers] = useState([])
const [staffTimeBlocks, setStaffTimeBlocks] = useState([])
const [weeklyDaysOff, setWeeklyDaysOff] = useState([])
const [barberLeaves, setBarberLeaves] = useState([])
const [leaveStartDate, setLeaveStartDate] = useState(bangkokDate())
const [leaveEndDate, setLeaveEndDate] = useState(bangkokDate())
const [leaveNote, setLeaveNote] = useState('')
const [editingLeaveId, setEditingLeaveId] = useState('')
const [shopClosedDates, setShopClosedDates] = useState([])
const [closedDateDraft, setClosedDateDraft] = useState(bangkokDate())
const [selectedDayOffBarberId, setSelectedDayOffBarberId] = useState('')
const [customerSearch, setCustomerSearch] = useState('')
const [selectedCustomer, setSelectedCustomer] = useState(null)

  const [editingCustomerId, setEditingCustomerId] = useState('')
  const [customerEditName, setCustomerEditName] = useState('')
  const [customerEditPhone, setCustomerEditPhone] = useState('')
  const [customerEditNotes, setCustomerEditNotes] = useState('')
  const [customerEditSaving, setCustomerEditSaving] = useState(false)
const [accountEditing, setAccountEditing] = useState(false)
const [accountEditName, setAccountEditName] = useState('')
const [accountEditPhone, setAccountEditPhone] = useState('')
const [accountSaving, setAccountSaving] = useState(false)
const [barberAccountName, setBarberAccountName] = useState('')
const [barberAccountPhone, setBarberAccountPhone] = useState('')
const [barberAccountSaving, setBarberAccountSaving] = useState(false)
const [avatarUploading, setAvatarUploading] = useState(false)
const [avatarFileInputKey, setAvatarFileInputKey] = useState(0)

  const [selectedService, setSelectedService] = useState('')
  const [selectedBarber, setSelectedBarber] = useState('')
  const [selectedDate, setSelectedDate] = useState(bangkokDate())
  const [scheduleDate, setScheduleDate] = useState(bangkokDate())
  const [selectedTime, setSelectedTime] = useState('')
  const [showBookingModal, setShowBookingModal] = useState(false)
  const [cancellationPolicyAccepted, setCancellationPolicyAccepted] = useState(false)
  const [dismissedBookingDurationNotice, setDismissedBookingDurationNotice] = useState(false)
  const [selectedStaffBooking, setSelectedStaffBooking] = useState(null)
  const [selectedScheduleAction, setSelectedScheduleAction] = useState(null)
  const [showOwnerAddBooking, setShowOwnerAddBooking] = useState(false)
  const [ownerWalkInName, setOwnerWalkInName] = useState('')
  const [ownerWalkInPhone, setOwnerWalkInPhone] = useState('')
  const [ownerWalkInEmail, setOwnerWalkInEmail] = useState('')
  const [ownerWalkInService, setOwnerWalkInService] = useState('')
  const [showWalkInServiceOptions, setShowWalkInServiceOptions] = useState(false)
  const [ownerWalkInBarber, setOwnerWalkInBarber] = useState('')
  const [ownerWalkInTime, setOwnerWalkInTime] = useState('')
  const [ownerWalkInSaving, setOwnerWalkInSaving] = useState(false)
  const [bookingResult, setBookingResult] = useState(null)
  const [publicAvailability, setPublicAvailability] = useState([])
  const [availabilityLoading, setAvailabilityLoading] = useState(false)
  const [availabilityError, setAvailabilityError] = useState('')

 const isOwner = staffProfile?.role === 'owner'
const isManager = staffProfile?.role === 'manager'
const isBarber = ['barber', 'baber'].includes(staffProfile?.role)
const canViewSchedule = isOwner || (isManager && (managerPermissions.includes('schedule.view') || managerPermissions.includes('schedule.manage')))
const canManageSchedule = isOwner || (isManager && managerPermissions.includes('schedule.manage'))
const isStaffDashboard = isOwner || isManager || isBarber

  const navigate = useCallback((path, replace = false) => {
    if (window.location.pathname !== path) {
      if (replace) {
        window.history.replaceState({}, '', path)
      } else {
        window.history.pushState({}, '', path)
      }
    }
    setRoute(path)
  }, [])

  // Keep the route in sync with browser Back / Forward.
  useEffect(() => {
    const handlePopState = () => setRoute(window.location.pathname || '/login')
    window.addEventListener('popstate', handlePopState)
    return () => window.removeEventListener('popstate', handlePopState)
  }, [])

  // Initialize Supabase authentication.
  useEffect(() => {
    let mounted = true

    const initialize = async () => {
      const { data, error } = await supabase.auth.getSession()
      if (!mounted) return
      if (error) setMessage(error.message)
      setUser(data?.session?.user ?? null)
      setAuthInitialized(true)
    }

    initialize()

    const {
  data: { subscription },
} = supabase.auth.onAuthStateChange((event, session) => {
  setUser(session?.user ?? null)

  if (event === 'PASSWORD_RECOVERY') {
    setRecoveryReady(true)
    navigate('/reset-password', true)
  }

  setAuthInitialized(true)
})

return () => {
  mounted = false
  subscription.unsubscribe()
}
}, [])

  // Load the signed-in user's staff profile first, then customer profile if needed.
  useEffect(() => {
    let active = true

    const loadProfile = async () => {
      if (!authInitialized) return

      if (!user) {
        setCustomer(null)
        setStaffProfile(null)
        setManagerPermissions([])
        setProfileLoading(false)
        return
      }

      setProfileLoading(true)
      setCustomer(null)
      setStaffProfile(null)
      setManagerPermissions([])

      const { data: profile, error: profileError } = await supabase
        .from('profiles')
        .select('id, full_name, phone, role, is_active, avatar_url')
        .eq('id', user.id)
        .maybeSingle()

      if (!active) return

      if (profileError) {
        setMessage('เธ•เธฃเธงเธเธชเธญเธเธ•เธณเนเธซเธเนเธเธเธฑเธเธเธตเนเธกเนเธชเธณเน€เธฃเนเธ: ' + profileError.message)
        setProfileLoading(false)
        return
      }

      setStaffProfile(profile)

      // An inactive account must not enter any role workspace.
      if (profile?.is_active === false) {
        setMessage(tr('เธเธฑเธเธเธตเธเธตเนเธ–เธนเธเธฃเธฐเธเธฑเธเธเธฒเธฃเนเธเนเธเธฒเธ เธเธฃเธธเธ“เธฒเธ•เธดเธ”เธ•เนเธญเน€เธเนเธฒเธเธญเธเธฃเนเธฒเธ', 'This account is inactive. Please contact the shop owner.'))
        setProfileLoading(false)
        await supabase.auth.signOut()
        return
      }

     // Staff accounts do not need a customer record. Load Manager permissions before entering the workspace.
if (profile?.role === 'manager') {
  const { data: permissionRows, error: permissionError } = await supabase
    .from('staff_permissions')
    .select('permission_key, enabled')
    .eq('user_id', user.id)
  if (!active) return
  if (permissionError) {
    setManagerPermissions([])
    setMessage(tr('เนเธซเธฅเธ”เธชเธดเธ—เธเธดเนเธเธนเนเธเธฑเธ”เธเธฒเธฃเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not load Manager permissions: ') + permissionError.message)
  } else {
    setManagerPermissions((permissionRows || []).filter(item => item.enabled).map(item => item.permission_key))
  }
  setProfileLoading(false)
  return
}
if (profile?.role === 'owner' || ['barber', 'baber'].includes(profile?.role)) {
  setManagerPermissions([])
  setProfileLoading(false)
  return
}

      const { data: customerData, error: customerError } = await supabase
        .from('customers')
        .select('id, full_name, phone, email')
        .eq('auth_user_id', user.id)
        .maybeSingle()

      if (!active) return

      if (customerError) {
        setMessage('เธ•เธฃเธงเธเธชเธญเธเธเนเธญเธกเธนเธฅเธชเธกเธฒเธเธดเธเนเธกเนเธชเธณเน€เธฃเนเธ: ' + customerError.message)
        setCustomer(null)
      } else {
        setCustomer(customerData)

        if (!customerData) {
          setFullName(
            user.user_metadata?.full_name ||
              user.user_metadata?.name ||
              ''
          )
          setPhone(user.user_metadata?.phone || '')
        }
      }

      setProfileLoading(false)
    }

    loadProfile()

    return () => {
      active = false
    }
  }, [user, authInitialized])

// Route users according to their authenticated role.
useEffect(() => {
  if (!authInitialized || profileLoading) return

  // Keep the password recovery page open.
  if (recoveryReady && route === '/reset-password') {
    return
  }

  if (!user) {
    if (route !== '/login') navigate('/login', true)
    return
  }

  if (isOwner) {
    if (route !== '/owner') navigate('/owner', true)
    return
  }

  if (isBarber) {
    if (route !== '/barber') navigate('/barber', true)
    return
  }

  if (isManager) {
    if (route !== '/manager') navigate('/manager', true)
    return
  }

  if (!['/booking', '/booking-history', '/account'].includes(route)) {
    navigate('/booking', true)
  }
}, [
  authInitialized,
  profileLoading,
  user,
  isOwner,
  isManager,
  isBarber,
  route,
  navigate,
  recoveryReady,
])

// Load services and active barbers.
const loadBookingData = useCallback(async () => {
  const [serviceResult, barberResult] = await Promise.all([
    supabase
      .from('services')
      .select('id, name, price_thb, duration_minutes')
      .eq('is_active', true)
      .order('name'),

    supabase
      .from('active_barbers')
      .select('id, full_name, avatar_url')
      .order('full_name'),
  ])

if (serviceResult.error) {
  setMessage(tr('เนเธซเธฅเธ”เธเธฃเธดเธเธฒเธฃเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Failed to load services: ') + serviceResult.error.message)
} else {
  setServices(serviceResult.data || [])
}

if (barberResult.error) {
  setMessage(tr('เนเธซเธฅเธ”เธฃเธฒเธขเธเธทเนเธญเธเนเธฒเธเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Failed to load barbers: ') + barberResult.error.message)
} else {
  setBarbers(barberResult.data || [])
}
}, [language])

// Customer-safe availability: the RPC returns only barber IDs and occupied time ranges.
const loadPublicAvailability = useCallback(async () => {
  if (!user || !selectedDate) return
  setAvailabilityLoading(true)
  setAvailabilityError('')
  const [{ data, error }, shopDatesResult] = await Promise.all([
    supabase.rpc('get_public_booking_availability', { p_date: selectedDate }),
    supabase.from('shop_closed_dates').select('closed_date'),
  ])
  if (!shopDatesResult.error) setShopClosedDates((shopDatesResult.data || []).map(item => item.closed_date))
  if (error) {
    setAvailabilityError(tr('เนเธซเธฅเธ”เธ•เธฒเธฃเธฒเธเธเธดเธงเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not load the schedule: ') + error.message)
    setPublicAvailability([])
  } else {
    setPublicAvailability(data || [])
  }
  setAvailabilityLoading(false)
}, [user, selectedDate, language])

useEffect(() => {
  if (user && customer && route === '/booking') loadPublicAvailability()
}, [user, customer, route, selectedDate, loadPublicAvailability])

// Load customer bookings.
const loadBookings = useCallback(async () => {
  const { data, error } = await supabase
    .from('bookings')
    .select(`
      id,
      booking_code,
      created_at,
      service_name_snapshot,
      price_thb_snapshot,
      duration_minutes_snapshot,
      starts_at,
      ends_at,
      status,
      barber:profiles!bookings_barber_id_fkey(full_name)
    `)
    .order('starts_at', { ascending: false })
    .limit(50)

  if (error) {
    setMessage('เนเธซเธฅเธ”เธเธฃเธฐเธงเธฑเธ•เธดเธเธฒเธฃเธเธญเธเนเธกเนเธชเธณเน€เธฃเนเธ: ' + error.message)
    return
  }

  setBookings(data || [])
}, [])

useEffect(() => {
  if (user && customer && route === '/booking-history') loadBookings()
}, [user, customer, route, loadBookings])

    const loadOwnerBookings = useCallback(async () => {
  if (isManager) {
    const { data, error } = await supabase.rpc('get_manager_booking_schedule')
    if (error) {
      setMessage(tr('เนเธซเธฅเธ”เธ•เธฒเธฃเธฒเธเธ—เธตเธกเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not load team schedule: ') + error.message)
      return
    }
    setOwnerBookings((data || []).map(item => ({
      ...item,
      customer: { full_name: item.customer_name || '', phone: item.customer_phone || '' },
      barber: { full_name: item.barber_name || '' },
      handled_by_name: item.handled_by_name || '',
      payment_received_by_name: item.payment_received_by_name || '',
      closed_by_name: item.closed_by_name || '',
    })))
    return
  }

  const bookingFields = isBarber
    ? [
        'id', 'booking_code', 'service_name_snapshot', 'price_thb_snapshot', 'duration_minutes_snapshot',
        'starts_at', 'ends_at', 'status', 'payment_status', 'source', 'barber_id',
        'handled_by', 'handled_at', 'payment_received_by', 'payment_received_at', 'closed_by', 'closed_at', 'created_by', 'updated_by',
        'customer:customers!bookings_customer_id_fkey(id, full_name, phone, notes)',
        'barber:profiles!bookings_barber_id_fkey(full_name)',
        'handled_by_profile:profiles!bookings_handled_by_fkey(full_name)',
        'payment_received_by_profile:profiles!bookings_payment_received_by_fkey(full_name)',
        'closed_by_profile:profiles!bookings_closed_by_fkey(full_name)',
      ].join(',')
    : [
        'id', 'booking_code', 'service_name_snapshot', 'price_thb_snapshot',
        'duration_minutes_snapshot', 'starts_at', 'ends_at', 'status',
        'payment_status', 'source', 'barber_id',
        'handled_by', 'handled_at', 'payment_received_by', 'payment_received_at', 'closed_by', 'closed_at', 'created_by', 'updated_by',
        'customer:customers!bookings_customer_id_fkey(id, full_name, phone, notes)',
        'barber:profiles!bookings_barber_id_fkey(full_name)',
        'handled_by_profile:profiles!bookings_handled_by_fkey(full_name)',
        'payment_received_by_profile:profiles!bookings_payment_received_by_fkey(full_name)',
        'closed_by_profile:profiles!bookings_closed_by_fkey(full_name)',
      ].join(',')
  let query = supabase.from('bookings').select(bookingFields)
    .order('starts_at', { ascending: false })
    .limit(1000)
    const { data, error } = await query

    if (error) {
      setMessage('เนเธซเธฅเธ”เธฃเธฒเธขเธเธฒเธฃเธเธญเธเธเธญเธเธฃเนเธฒเธเนเธกเนเธชเธณเน€เธฃเนเธ: ' + error.message)
      return
    }

    setOwnerBookings(data || [])
  }, [isManager, isBarber, user?.id, language])
  // Load customer list for owner management.
const loadOwnerCustomers = useCallback(async () => {
  const { data, error } = await supabase
    .from('customers')
    .select(`
      id,
      full_name,
      phone,
      email,
      notes,
      favorite_barber_id,
      auth_user_id,
      created_at
    `)
    .order('created_at', { ascending: false })
    .limit(500)

  if (error) {
    setMessage('เนเธซเธฅเธ”เธฃเธฒเธขเธเธทเนเธญเธฅเธนเธเธเนเธฒเนเธกเนเธชเธณเน€เธฃเนเธ: ' + error.message)
    return
  }

  const linkedUserIds = (data || []).map(item => item.auth_user_id).filter(Boolean)
  let roleByUserId = {}
  if (linkedUserIds.length) {
    const { data: profiles, error: profilesError } = await supabase
      .from('profiles')
      .select('id, role')
      .in('id', linkedUserIds)
    if (profilesError) {
      setMessage('เนเธซเธฅเธ” Role เธฅเธนเธเธเนเธฒเนเธกเนเธชเธณเน€เธฃเนเธ: ' + profilesError.message)
    } else {
      roleByUserId = Object.fromEntries((profiles || []).map(profile => [profile.id, profile.role]))
    }
  }

  const managerIds = linkedUserIds.filter(id => roleByUserId[id] === 'manager')
  let permissionsByUserId = {}
  if (managerIds.length) {
    const { data: permissionRows, error: permissionError } = await supabase
      .from('staff_permissions')
      .select('user_id, permission_key, enabled')
      .in('user_id', managerIds)
    if (permissionError) {
      setMessage('เนเธซเธฅเธ”เธชเธดเธ—เธเธดเนเธเธนเนเธเธฑเธ”เธเธฒเธฃเนเธกเนเธชเธณเน€เธฃเนเธ: ' + permissionError.message)
    } else {
      permissionsByUserId = (permissionRows || []).reduce((result, item) => {
        if (item.enabled) result[item.user_id] = [...(result[item.user_id] || []), item.permission_key]
        return result
      }, {})
    }
  }

  setOwnerCustomers((data || []).map(item => ({
    ...item,
    role: item.auth_user_id ? (roleByUserId[item.auth_user_id] || 'customer') : 'customer',
    managerPermissions: item.auth_user_id ? (permissionsByUserId[item.auth_user_id] || []) : [],
  })))
}, [])

const loadStaffAvailability = useCallback(async () => {
  const [blocksResult, daysOffResult, leavesResult, shopDatesResult] = await Promise.all([
    supabase
      .from('barber_time_blocks')
      .select('id, barber_id, starts_at, ends_at')
      .order('starts_at'),
    supabase
      .from('barber_weekly_days_off')
      .select('id, barber_id, weekday')
      .order('weekday'),
    supabase
      .from('barber_leaves')
      .select('id, barber_id, start_date, end_date, note, created_at')
      .order('start_date'),
    supabase
      .from('shop_closed_dates')
      .select('closed_date')
      .order('closed_date'),
  ])

  if (blocksResult.error) {
    setMessage(tr('เนเธซเธฅเธ”เธเนเธงเธเน€เธงเธฅเธฒเธ—เธตเน Block เนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not load blocked times: ') + blocksResult.error.message)
  } else {
    setStaffTimeBlocks(blocksResult.data || [])
  }

  if (daysOffResult.error) {
    setMessage(tr('เนเธซเธฅเธ”เธงเธฑเธเธซเธขเธธเธ”เธเนเธฒเธเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not load barber days off: ') + daysOffResult.error.message)
  } else {
    setWeeklyDaysOff(daysOffResult.data || [])
  }
  if (leavesResult.error) {
    setMessage(tr('เนเธซเธฅเธ”เธเนเธญเธกเธนเธฅเธงเธฑเธเธฅเธฒเธเนเธฒเธเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not load barber leave: ') + leavesResult.error.message)
  } else {
    setBarberLeaves(leavesResult.data || [])
  }
  if (shopDatesResult.error) {
    setMessage(tr('เนเธซเธฅเธ”เธงเธฑเธเธเธดเธ”เธฃเนเธฒเธเนเธกเนเธชเธณเน€เธฃเนเธเธญเธข: ', 'Could not load shop closed dates: ') + shopDatesResult.error.message)
  } else {
    setShopClosedDates((shopDatesResult.data || []).map(item => item.closed_date))
  }
}, [])

  useEffect(() => {
    if (!authInitialized || profileLoading || !user) {
      setServices([])
      setBarbers([])
      setBookings([])
      setOwnerBookings([])
      setOwnerCustomers([])
      return
    }

    if (isStaffDashboard) {
  if (isOwner || isBarber || canViewSchedule) loadBookingData()
  if (isOwner || isBarber || canViewSchedule) {
    loadOwnerBookings()
    loadStaffAvailability()
  }
  if (isOwner) loadOwnerCustomers()
} else if (customer) {
  loadBookingData()
}
  }, [
    authInitialized,
    profileLoading,
    user,
    customer,
    isStaffDashboard,
    isOwner,
    isBarber,
    canViewSchedule,
    loadBookingData,
    loadOwnerBookings,
    loadOwnerCustomers,
    loadStaffAvailability,
  ])

  async function handleSubmit(event) {
    event.preventDefault()
    setLoading(true)
    setMessage('')

        try {
      if (mode === 'register') {
        const normalizedPhone = phone.replace(/[^0-9]/g, '')

        if (!fullName.trim()) {
          throw new Error(tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเธเธทเนเธญ-เธเธฒเธกเธชเธเธธเธฅ', 'Please enter your full name.'))
        }
        if (normalizedPhone.length < 9 || normalizedPhone.length > 15) {
          throw new Error(   tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน 9โ€“15 เธซเธฅเธฑเธ', 'Please enter a phone number with 9โ€“15 digits.') )
        }
        if (password.length < 6) {
          throw new Error(   tr('เธฃเธซเธฑเธชเธเนเธฒเธเธ•เนเธญเธเธกเธตเธญเธขเนเธฒเธเธเนเธญเธข 6 เธ•เธฑเธงเธญเธฑเธเธฉเธฃ', 'Password must be at least 6 characters.') )
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              phone: normalizedPhone,
            },
          },
        })

        if (error) throw error

      setMessage(
  data.session
    ? tr('เธชเธกเธฑเธเธฃเธชเธกเธฒเธเธดเธเธชเธณเน€เธฃเนเธ', 'Registration successful')
    : tr(
        'เธชเธกเธฑเธเธฃเธชเธกเธฒเธเธดเธเธชเธณเน€เธฃเนเธ เธเธฃเธธเธ“เธฒเธ•เธฃเธงเธเธชเธญเธเธญเธตเน€เธกเธฅเน€เธเธทเนเธญเธขเธทเธเธขเธฑเธเธเธฑเธเธเธต',
        'Registration successful. Please check your email to confirm your account.'
      )
)
} else {
  const { error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  })
  if (error) throw error
  setMessage(tr('เน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธเธชเธณเน€เธฃเนเธ', 'Login successful'))
}
} catch (error) {
  setMessage(
    error.message || tr('เน€เธเธดเธ”เธเนเธญเธเธดเธ”เธเธฅเธฒเธ” เธเธฃเธธเธ“เธฒเธฅเธญเธเนเธซเธกเน', 'Something went wrong. Please try again.')
  )
}finally {
  setLoading(false)
}
}

  async function handleGoogleLogin() {
    setLoading(true)
    setMessage('')

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: `${window.location.origin}/booking`,
      },
    })

    if (error) {
      setMessage(tr(
        `เน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธเธ”เนเธงเธข Google เนเธกเนเธชเธณเน€เธฃเนเธ: ${error.message}`,
        `Google sign-in failed: ${error.message}`
      ))
      setLoading(false)
    }
  }

  async function handleAppleLogin() {
    setLoading(true)
    setMessage('')

    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'apple',
      options: {
        redirectTo: `${window.location.origin}/booking`,
        scopes: 'name email',
      },
    })

    if (error) {
      setMessage(tr(
        `เน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธเธ”เนเธงเธข Apple เนเธกเนเธชเธณเน€เธฃเนเธ: ${error.message}`,
        `Apple sign-in failed: ${error.message}`
      ))
      setLoading(false)
    }
  }

  async function handleCompleteProfile(event) {
    event.preventDefault()
    if (!user) return

    setLoading(true)
    setMessage('')

    try {
      const normalizedPhone = phone.replace(/[^0-9]/g, '')
      const normalizedName = fullName.trim()

      if (!normalizedName) throw new Error(tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเธเธทเนเธญ-เธเธฒเธกเธชเธเธธเธฅ', 'Please enter your full name.'))
      if (normalizedPhone.length < 9 || normalizedPhone.length > 15) {
        throw new Error(   tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน 9โ€“15 เธซเธฅเธฑเธ', 'Please enter a phone number with 9โ€“15 digits.') )
      }

      const { data, error } = await supabase
        .from('customers')
        .insert({
          auth_user_id: user.id,
          full_name: normalizedName,
          phone: normalizedPhone,
          email: user.email,
          marketing_consent: false,
        })
        .select('id, full_name, phone, email')
        .single()

      if (error) {
        if (error.code === '23505') {
          const { data: existing, error: readError } = await supabase
            .from('customers')
            .select('id, full_name, phone, email')
            .eq('auth_user_id', user.id)
            .maybeSingle()

          if (readError) throw readError
          if (existing) {
  setCustomer(existing)
  setMessage(tr('เธเธเธเนเธญเธกเธนเธฅเธชเธกเธฒเธเธดเธเน€เธ”เธดเธกเนเธฅเนเธง', 'Existing member information found.'))
  return
}
}
throw error
}

setCustomer(data)
setMessage(tr('เธเธฑเธเธ—เธถเธเธเนเธญเธกเธนเธฅเธชเธกเธฒเธเธดเธเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Member information saved successfully.'))
} catch (error) {
  setMessage(
    error.message || tr('เธเธฑเธเธ—เธถเธเธเนเธญเธกเธนเธฅเนเธกเนเธชเธณเน€เธฃเนเธ', 'Failed to save member information.')
  )
} finally {
  setLoading(false)
}
}

  function startAccountEdit() {
    setAccountEditName(customer?.full_name || '')
    setAccountEditPhone(customer?.phone || '')
    setAccountEditing(true)
    setMessage('')
  }

  function startBarberAccountEdit() {
    setBarberAccountName(staffProfile?.full_name || '')
    setBarberAccountPhone(staffProfile?.phone || '')
    setMessage('')
  }

  async function handleBarberAvatarUpload(event) {
    const file = event.target.files?.[0]
    if (!file || !user || !isBarber) return
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) { setMessage(tr('เธเธฃเธธเธ“เธฒเน€เธฅเธทเธญเธเธฃเธนเธ JPG, PNG เธซเธฃเธทเธญ WebP', 'Choose a JPG, PNG, or WebP image.')); setAvatarFileInputKey(v => v + 1); return }
    if (file.size > 5 * 1024 * 1024) { setMessage(tr('\u0e02\u0e19\u0e32\u0e14\u0e44\u0e1f\u0e25\u0e4c\u0e15\u0e49\u0e2d\u0e07\u0e44\u0e21\u0e48\u0e40\u0e01\u0e34\u0e19 5 MB', 'Image must be 5 MB or smaller.')); setAvatarFileInputKey(v => v + 1); return }
    setAvatarUploading(true); setMessage('')
    try {
      const image = new Image(); const sourceUrl = URL.createObjectURL(file)
      try {
        await new Promise((resolve, reject) => { image.onload = resolve; image.onerror = () => reject(new Error('Could not read this image.')); image.src = sourceUrl })
        const scale = Math.min(1, 640 / Math.max(image.naturalWidth, image.naturalHeight))
        const canvas = document.createElement('canvas'); canvas.width = Math.max(1, Math.round(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.round(image.naturalHeight * scale))
        const context = canvas.getContext('2d'); if (!context) throw new Error('Image processing is not supported on this device.')
        context.drawImage(image, 0, 0, canvas.width, canvas.height)
        const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86)); if (!blob) throw new Error('Could not process this image.')
        const path = user.id + '/avatar.jpg'
        const { error: uploadError } = await supabase.storage.from('fade-avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true, cacheControl: '3600' }); if (uploadError) throw uploadError
        const { data: publicData } = supabase.storage.from('fade-avatars').getPublicUrl(path)
        const { data, error } = await supabase.from('profiles').update({ avatar_url: publicData.publicUrl + '?v=' + Date.now() }).eq('id', user.id).eq('role', 'barber').select('id, full_name, phone, role, is_active, avatar_url').single()
        if (error) throw error; setStaffProfile(data); setMessage(tr('เธญเธฑเธเน€เธ”เธ•เธฃเธนเธเนเธเธฃเนเธเธฅเนเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Profile photo updated successfully.'))
      } finally { URL.revokeObjectURL(sourceUrl) }
    } catch (error) { console.error('handleBarberAvatarUpload:', error); setMessage(error.message || tr('เธญเธฑเธเนเธซเธฅเธ”เธฃเธนเธเนเธกเนเธชเธณเน€เธฃเนเธ', 'Could not upload profile photo.')) }
    finally { setAvatarUploading(false); setAvatarFileInputKey(v => v + 1) }
  }
  async function removeBarberAvatar() {
    if (!user || !isBarber || !staffProfile?.avatar_url || avatarUploading) return
    if (!window.confirm(tr('\u0e15\u0e49\u0e2d\u0e07\u0e01\u0e32\u0e23\u0e19\u0e33\u0e23\u0e39\u0e1b\u0e42\u0e1b\u0e23\u0e44\u0e1f\u0e25\u0e4c\u0e2d\u0e2d\u0e01\u0e43\u0e0a\u0e48\u0e2b\u0e23\u0e37\u0e2d\u0e44\u0e21\u0e48?', 'Remove your profile photo?'))) return
    setAvatarUploading(true); setMessage('')
    try {
      const { data, error } = await supabase.from('profiles').update({ avatar_url: null }).eq('id', user.id).eq('role', 'barber').select('id, full_name, phone, role, is_active, avatar_url').single()
      if (error) throw error
      const { error: storageError } = await supabase.storage.from('fade-avatars').remove([user.id + '/avatar.jpg'])
      if (storageError) console.warn('Avatar file cleanup:', storageError.message)
      setStaffProfile(data); setMessage(tr('\u0e19\u0e33\u0e23\u0e39\u0e1b\u0e42\u0e1b\u0e23\u0e44\u0e1f\u0e25\u0e4c\u0e2d\u0e2d\u0e01\u0e41\u0e25\u0e49\u0e27', 'Profile photo removed.'))
      await loadBookingData()
    } catch (error) { console.error('removeBarberAvatar:', error); setMessage(error.message || tr('\u0e44\u0e21\u0e48\u0e2a\u0e32\u0e21\u0e32\u0e23\u0e16\u0e19\u0e33\u0e23\u0e39\u0e1b\u0e2d\u0e2d\u0e01\u0e44\u0e14\u0e49', 'Could not remove profile photo.')) }
    finally { setAvatarUploading(false) }
  }

  async function saveBarberAccountDetails(event) {
    event.preventDefault()
    if (!user || !isBarber) return
    const normalizedName = barberAccountName.trim()
    const normalizedPhone = barberAccountPhone.replace(/[^0-9]/g, '')
    if (!normalizedName) {
      setMessage(tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเธเธทเนเธญ-เธเธฒเธกเธชเธเธธเธฅ', 'Please enter your full name.'))
      return
    }
    if (normalizedPhone.length < 9 || normalizedPhone.length > 15) {
      setMessage(tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน 9โ€“15 เธซเธฅเธฑเธ', 'Please enter a phone number with 9โ€“15 digits.'))
      return
    }
    setBarberAccountSaving(true)
    setMessage('')
    try {
      const { data, error } = await supabase
        .from('profiles')
        .update({ full_name: normalizedName, phone: normalizedPhone })
        .eq('id', user.id)
        .select('id, full_name, phone, role, is_active, avatar_url')
        .single()
      if (error) throw error
      if (!data) throw new Error(tr('เนเธกเนเธเธเธเนเธญเธกเธนเธฅเธเธฑเธเธเธตเธเนเธฒเธ', 'Barber account could not be found.'))
      setStaffProfile(data)
      await supabase.auth.updateUser({
        data: { ...user.user_metadata, full_name: normalizedName, phone: normalizedPhone },
      })
      setMessage(tr('เธเธฑเธเธ—เธถเธเธเนเธญเธกเธนเธฅเธเธฑเธเธเธตเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Account details saved successfully.'))
    } catch (error) {
      console.error('saveBarberAccountDetails:', error)
      setMessage(error.message || tr('เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเธฑเธเธ—เธถเธเธเนเธญเธกเธนเธฅเธเธฑเธเธเธตเนเธ”เน', 'Could not save account details.'))
    } finally {
      setBarberAccountSaving(false)
    }
  }

  async function saveAccountDetails(event) {
    event.preventDefault()
    if (!user || !customer?.id) return
    const normalizedName = accountEditName.trim()
    const normalizedPhone = accountEditPhone.replace(/[^0-9]/g, '')
    if (!normalizedName) {
      setMessage(tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเธเธทเนเธญ-เธเธฒเธกเธชเธเธธเธฅ', 'Please enter your full name.'))
      return
    }
    if (normalizedPhone.length < 9 || normalizedPhone.length > 15) {
      setMessage(tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน 9โ€“15 เธซเธฅเธฑเธ', 'Please enter a phone number with 9โ€“15 digits.'))
      return
    }
    setAccountSaving(true)
    setMessage('')
    try {
      const { data, error } = await supabase
        .from('customers')
        .update({ full_name: normalizedName, phone: normalizedPhone })
        .eq('id', customer.id)
        .eq('auth_user_id', user.id)
        .select('id, full_name, phone, email')
        .single()
      if (error) throw error
      if (!data) throw new Error(tr('เนเธกเนเธเธเธเนเธญเธกเธนเธฅเธชเธกเธฒเธเธดเธเธ—เธตเนเธ•เนเธญเธเธเธฒเธฃเนเธเนเนเธ', 'Member profile could not be found.'))
      setCustomer(data)
      setAccountEditing(false)
      const { error: metadataError } = await supabase.auth.updateUser({
        data: { ...user.user_metadata, full_name: normalizedName, phone: normalizedPhone },
      })
      if (metadataError) console.warn('Could not sync account metadata:', metadataError.message)
      setMessage(tr('เธญเธฑเธเน€เธ”เธ•เธเธทเนเธญเนเธฅเธฐเน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เนเนเธเธฃเธฐเธเธเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Your name and phone number have been updated.'))
    } catch (error) {
      console.error('saveAccountDetails:', error)
      setMessage(error.message || tr('เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธญเธฑเธเน€เธ”เธ•เธเนเธญเธกเธนเธฅเธเธฑเธเธเธตเนเธ”เน', 'Could not update account details.'))
    } finally {
      setAccountSaving(false)
    }
  }

 async function handleBooking(event) {
  event.preventDefault()
  setLoading(true)
  setMessage('')
  setBookingResult(null)

  try {
    if (!cancellationPolicyAccepted) {
      throw new Error(tr('เธเธฃเธธเธ“เธฒเธญเนเธฒเธเนเธฅเธฐเธขเธญเธกเธฃเธฑเธเธเธเธฃเธฐเน€เธเธตเธขเธเธเธฒเธฃเธขเธเน€เธฅเธดเธเธเธดเธงเธเนเธญเธเธขเธทเธเธขเธฑเธเธเธฒเธฃเธเธญเธ', 'Please read and accept the cancellation policy before confirming your booking.'))
    }
    if (!user || !customer) {
      throw new Error(tr('เธเธฃเธธเธ“เธฒเน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธเธเนเธญเธเธเธญเธเธเธดเธง', 'Please log in before booking.'))
    }

    if (!selectedService) {
      throw new Error(tr('เธเธฃเธธเธ“เธฒเน€เธฅเธทเธญเธเธเธฃเธดเธเธฒเธฃ', 'Please select a service.'))
    }

    if (!selectedDate || !selectedTime) {
      throw new Error(tr('เธเธฃเธธเธ“เธฒเน€เธฅเธทเธญเธเธงเธฑเธเธ—เธตเนเนเธฅเธฐเน€เธงเธฅเธฒ', 'Please select a date and time.'))
    }
    if (shopClosedDates.includes(selectedDate)) {
      throw new Error(tr('เธฃเนเธฒเธเธเธดเธ”เนเธซเนเธเธฃเธดเธเธฒเธฃเนเธเธงเธฑเธเธ—เธตเนเน€เธฅเธทเธญเธ', 'The shop is closed on the selected date.'))
    }

    const startsAt = new Date(`${selectedDate}T${selectedTime}:00+07:00`)

    if (Number.isNaN(startsAt.getTime()) || startsAt <= new Date()) {
      throw new Error(tr('เธเธฃเธธเธ“เธฒเน€เธฅเธทเธญเธเน€เธงเธฅเธฒเนเธเธญเธเธฒเธเธ•', 'Please select a future time.'))
    }

    const maxDate = new Date()
    maxDate.setDate(maxDate.getDate() + 14)

    if (startsAt > maxDate) {
      throw new Error(tr('เธเธญเธเธฅเนเธงเธเธซเธเนเธฒเนเธ”เนเนเธกเนเน€เธเธดเธ 14 เธงเธฑเธ', 'Bookings can be made up to 14 days in advance.'))
    }

    const { data, error } = await supabase.rpc('create_customer_booking', {
      p_service_id: selectedService,
      p_starts_at: startsAt.toISOString(),
      p_barber_id: selectedBarber || null,
    })

    if (error) throw error

    const result = Array.isArray(data) ? data[0] : data

    if (!result) {
      throw new Error(tr('เธฃเธฐเธเธเนเธกเนเนเธ”เนเธชเนเธเธเนเธญเธกเธนเธฅเธขเธทเธเธขเธฑเธเธเธฒเธฃเธเธญเธเธเธฅเธฑเธเธกเธฒ', 'The booking system did not return confirmation details.'))
    }

    setBookingResult(result)
    setShowBookingModal(false)
    await loadPublicAvailability()
    setMessage(tr('เธเธญเธเธเธดเธงเธชเธณเน€เธฃเนเธเนเธฅเนเธง!', 'Booking successful!'))

    await loadBookings()
  } catch (error) {
    setMessage(error.message || tr('เธเธญเธเธเธดเธงเนเธกเนเธชเธณเน€เธฃเนเธ', 'Booking failed.'))
  } finally {
    setLoading(false)
  }
}

  async function handleCancelBooking(bookingId) {
    if (!window.confirm(tr('เธ•เนเธญเธเธเธฒเธฃเธขเธเน€เธฅเธดเธเธเธฒเธฃเธเธญเธเธเธดเธงเธเธตเนเนเธเนเธซเธฃเธทเธญเนเธกเน?', 'Are you sure you want to cancel this booking?'))) return

    setLoading(true)
    setMessage('')

    try {
      const { error } = await supabase.rpc('cancel_customer_booking', {
        p_booking_id: bookingId,
      })
      if (error) throw error

      setMessage(tr('เธขเธเน€เธฅเธดเธเธเธฒเธฃเธเธญเธเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Booking cancelled successfully.'))
      await loadBookings()
    } catch (error) {
      setMessage(error.message || tr('เธขเธเน€เธฅเธดเธเธเธฒเธฃเธเธญเธเนเธกเนเธชเธณเน€เธฃเนเธ', 'Failed to cancel booking.'))
    } finally {
      setLoading(false)
    }
  }

  async function handleCustomerRoleChange(customer, nextRole) {
    if (!isOwner || !customer?.id || !customer.auth_user_id) return
    const currentRole = customer.role || 'customer'
    if (!['customer', 'barber', 'manager', 'owner'].includes(nextRole) || nextRole === currentRole) return
    const roleNames = { customer: 'Customer', barber: 'Barber', manager: 'Manager', owner: 'Owner' }
    if (!window.confirm(tr(
      `เธขเธทเธเธขเธฑเธเน€เธเธฅเธตเนเธขเธ Role เธเธฒเธ ${roleNames[currentRole]} เน€เธเนเธ ${roleNames[nextRole]} เนเธเนเธซเธฃเธทเธญเนเธกเน?`,
      `Change role from ${roleNames[currentRole]} to ${roleNames[nextRole]}?`
    ))) return

    setCustomerEditSaving(true)
    try {
      const { data, error } = await supabase.rpc('owner_set_customer_role', {
        p_customer_id: customer.id,
        p_role: nextRole,
      })
      if (error) throw error
      const updatedRole = Array.isArray(data) ? data[0]?.role : data?.role
      if (updatedRole !== nextRole) throw new Error(tr('เธฃเธฐเธเธเนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธขเธทเธเธขเธฑเธ Role เนเธซเธกเนเนเธ”เน', 'The new role could not be verified.'))
      setSelectedCustomer(prev => prev && String(prev.id) === String(customer.id) ? { ...prev, role: nextRole } : prev)
      setOwnerCustomers(prev => prev.map(item => String(item.id) === String(customer.id) ? { ...item, role: nextRole } : item))
      await Promise.all([loadOwnerCustomers(), loadBookingData()])
      setSelectedCustomer(null)
      alert(tr('เน€เธเธฅเธตเนเธขเธ Role เธชเธณเน€เธฃเนเธเนเธฅเนเธง', 'Account role updated successfully.'))
    } catch (error) {
      console.error('handleCustomerRoleChange:', error)
      alert(error.message || tr('เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เน€เธเธฅเธตเนเธขเธ Role เนเธ”เน', 'Could not update account role.'))
    } finally {
      setCustomerEditSaving(false)
    }
  }

  async function handleManagerPermissionsSave(customer) {
    if (!isOwner || !customer?.auth_user_id || customer.role !== 'manager') return
    const permissions = [...new Set(customer.managerPermissions || [])]
    if (permissions.includes('schedule.manage') && !permissions.includes('schedule.view')) permissions.push('schedule.view')
    setCustomerEditSaving(true)
    try {
      const { data, error } = await supabase.rpc('owner_set_manager_permissions', {
        p_user_id: customer.auth_user_id,
        p_permissions: permissions,
      })
      if (error) throw error
      const savedPermissions = (data || []).filter(item => item.enabled).map(item => item.permission_key)
      setSelectedCustomer(prev => prev && String(prev.id) === String(customer.id) ? { ...prev, managerPermissions: savedPermissions } : prev)
      setOwnerCustomers(prev => prev.map(item => String(item.id) === String(customer.id) ? { ...item, managerPermissions: savedPermissions } : item))
      setMessage(tr('เธเธฑเธเธ—เธถเธเธชเธดเธ—เธเธดเนเธเธนเนเธเธฑเธ”เธเธฒเธฃเนเธฅเนเธง', 'Manager permissions saved.'))
    } catch (error) {
      console.error('handleManagerPermissionsSave:', error)
      setMessage(error.message || tr('เธเธฑเธเธ—เธถเธเธชเธดเธ—เธเธดเนเนเธกเนเธชเธณเน€เธฃเนเธ', 'Could not save permissions.'))
    } finally {
      setCustomerEditSaving(false)
    }
  }

  function startCustomerEdit(customer) {
    if (!customer?.id) return
    setEditingCustomerId(String(customer.id))
    setCustomerEditName(customer.full_name || '')
    setCustomerEditPhone(customer.phone || '')
    setCustomerEditNotes(customer.notes || '')
  }

  async function saveCustomerDetails(customerId) {
    if (!customerId || !customerEditName.trim() || !customerEditPhone.trim()) {
      alert(tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเธเธทเนเธญเธฅเธนเธเธเนเธฒเนเธฅเธฐเน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน', 'Please enter the customer name and phone number.'))
      return
    }

    setCustomerEditSaving(true)
    try {
      const { data, error } = await supabase.rpc('update_customer_staff_details', {
        p_customer_id: customerId,
        p_full_name: customerEditName.trim(),
        p_phone: customerEditPhone.trim(),
        p_notes: customerEditNotes.trim() || null,
      })
      if (error) throw error

      const updated = data || {
        id: customerId,
        full_name: customerEditName.trim(),
        phone: customerEditPhone.trim(),
        notes: customerEditNotes.trim() || null,
      }

      setSelectedCustomer(prev =>
        prev && String(prev.id) === String(customerId) ? { ...prev, ...updated } : prev
      )
      setOwnerCustomers(prev =>
        prev.map(item => String(item.id) === String(customerId) ? { ...item, ...updated } : item)
      )
      setOwnerBookings(prev =>
        prev.map(item =>
          String(item.customer?.id) === String(customerId)
            ? { ...item, customer: { ...item.customer, ...updated } }
            : item
        )
      )
      setSelectedStaffBooking(prev =>
        prev && String(prev.customer?.id) === String(customerId)
          ? { ...prev, customer: { ...prev.customer, ...updated } }
          : prev
      )

      setEditingCustomerId('')
      alert(tr('เธเธฑเธเธ—เธถเธเธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Customer details saved successfully.'))
    } catch (error) {
      console.error('saveCustomerDetails:', error)
      alert(error.message || tr('เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเธฑเธเธ—เธถเธเธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒเนเธ”เน', 'Could not save customer details.'))
    } finally {
      setCustomerEditSaving(false)
    }
  }

  function renderCustomerEditForm(customerId) {
    return (
      <div className="customer-edit-form">
        <label>
          {tr('เธเธทเนเธญเธฅเธนเธเธเนเธฒ', 'Customer name')}
          <input
            value={customerEditName}
            onChange={event => setCustomerEditName(event.target.value)}
            disabled={customerEditSaving}
          />
        </label>
        <label>
          {tr('เน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน', 'Phone number')}
          <input
            value={customerEditPhone}
            onChange={event => setCustomerEditPhone(event.target.value)}
            disabled={customerEditSaving}
          />
        </label>
        <label>
          {customerEditNotes.trim()
            ? tr('โ๏ธ เนเธเนเนเธเธเธฑเธเธ—เธถเธ', 'โ๏ธ Edit notes')
            : tr('+ เน€เธเธดเนเธกเธเธฑเธเธ—เธถเธเน€เธเธดเนเธกเน€เธ•เธดเธก', '+ Add notes')}
          <textarea
            value={customerEditNotes}
            onChange={event => setCustomerEditNotes(event.target.value)}
            rows={3}
            disabled={customerEditSaving}
          />
        </label>
        <div className="staff-modal-actions">
          <button
            type="button"
            onClick={() => saveCustomerDetails(customerId)}
            disabled={customerEditSaving}
          >
            {customerEditSaving ? tr('เธเธณเธฅเธฑเธเธเธฑเธเธ—เธถเธ...', 'Saving...') : tr('เธเธฑเธเธ—เธถเธ', 'Save')}
          </button>
          <button
            type="button"
            onClick={() => setEditingCustomerId('')}
            disabled={customerEditSaving}
          >
            {tr('เธขเธเน€เธฅเธดเธ', 'Cancel')}
          </button>
        </div>
      </div>
    )
  }

  async function handleStaffBookingUpdate(bookingId, updates) {
    setBookingActionLoading(true)
    setMessage('')
    try {
      const statusActions = {
        Confirmed: 'confirm',
        'Checked In': 'check_in',
        'In Progress': 'start',
        Completed: 'complete',
        Cancelled: 'cancel',
        'No Show': 'no_show',
      }
      const action = updates.action || (updates.status ? statusActions[updates.status] : null)
        || (updates.payment_status === 'Paid' ? 'mark_paid' : null)

      if (action && (!isOwner || ['complete', 'mark_paid'].includes(action))) {
        const { data, error } = await supabase.rpc('staff_update_booking_workflow', {
          p_booking_id: bookingId,
          p_action: action,
          p_note: updates.note || null,
        })
        if (error) throw error
        const updated = Array.isArray(data) ? data[0] : data
        if (!updated?.id) throw new Error(tr('เธฃเธฐเธเธเนเธกเนเธขเธทเธเธขเธฑเธเธเธฒเธฃเธญเธฑเธเน€เธ”เธ•เธเธดเธง', 'The booking update was not confirmed by the server.'))
      } else {
        const { data, error } = await supabase
          .from('bookings')
          .update(updates)
          .eq('id', bookingId)
          .select('id')
          .maybeSingle()
        if (error) throw error
        if (!data?.id) throw new Error(tr('เนเธกเนเธเธเธเธดเธงเธซเธฃเธทเธญเนเธกเนเธกเธตเธชเธดเธ—เธเธดเนเนเธเนเนเธ', 'Booking not found or you do not have permission to update it.'))
      }

      setMessage(tr('เธญเธฑเธเน€เธ”เธ•เธเธดเธงเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Booking updated.'))
      await loadOwnerBookings()
      return true
    } catch (error) {
      setMessage(error.message || tr('เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธญเธฑเธเน€เธ”เธ•เธเธดเธงเนเธ”เน', 'Could not update booking.'))
      return false
    } finally {
      setBookingActionLoading(false)
    }
  }

  async function handleOwnerAddWalkInBooking(event) {
    event.preventDefault()
    if (!isStaffDashboard || ownerWalkInSaving) return
    const service = services.find(item => String(item.id) === String(ownerWalkInService))
    if (!service || !ownerWalkInBarber || !ownerWalkInTime) {
      setMessage(tr('เธเธฃเธธเธ“เธฒเน€เธฅเธทเธญเธเธเธฃเธดเธเธฒเธฃ เธเนเธฒเธ เนเธฅเธฐเน€เธงเธฅเธฒเนเธซเนเธเธฃเธเธ–เนเธงเธ', 'Please select a service, barber and time.'))
      return
    }
    const today = bangkokDate()
    const startsAt = new Date(today + 'T' + ownerWalkInTime + ':00+07:00')
    const endsAt = new Date(startsAt.getTime() + Number(service.duration_minutes || 60) * 60000)
    const shopClose = new Date(today + 'T20:00:00+07:00')
    if (endsAt > shopClose) {
      setMessage(tr('เธเธฃเธดเธเธฒเธฃเธเธตเนเธชเธดเนเธเธชเธธเธ”เน€เธเธดเธเน€เธงเธฅเธฒเธเธดเธ”เธฃเนเธฒเธ 20:00 เธ.', 'This service would finish after the 20:00 closing time.'))
      return
    }
    setOwnerWalkInSaving(true)
    setMessage('')
    try {
      const { data, error } = await supabase.rpc('create_owner_walkin_booking', {
        p_customer_name: ownerWalkInName.trim(),
        p_customer_phone: ownerWalkInPhone.trim(),
        p_customer_email: ownerWalkInEmail.trim(),
        p_service_id: ownerWalkInService,
        p_starts_at: startsAt.toISOString(),
        p_barber_id: ownerWalkInBarber,
      })
      if (error) throw error
      const created = Array.isArray(data) ? data[0] : data
      if (!created?.booking_id) {
        throw new Error(tr('เธฃเธฐเธเธเนเธกเนเนเธ”เนเธชเนเธเธเนเธญเธกเธนเธฅเธขเธทเธเธขเธฑเธเธเธฒเธฃเน€เธเธดเนเธกเธเธดเธงเธเธฅเธฑเธเธกเธฒ', 'The booking system did not return confirmation details.'))
      }
      setMessage(tr('เน€เธเธดเนเธกเธเธดเธงเธซเธเนเธฒเธฃเนเธฒเธเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Walk-in booking added successfully.') + (created.queue_number ? ' ยท ' + tr('เธเธดเธงเธ—เธตเน', 'Queue') + ' ' + created.queue_number : ''))
      setOwnerWalkInName('')
      setOwnerWalkInPhone('')
      setOwnerWalkInEmail('')
      setOwnerWalkInService('')
      setShowWalkInServiceOptions(false)
      setOwnerWalkInBarber('')
      setOwnerWalkInTime('')
      setShowOwnerAddBooking(false)
      await Promise.all([loadOwnerBookings(), loadStaffAvailability()])
    } catch (error) {
      setMessage(error?.message || tr('เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เน€เธเธดเนเธกเธเธดเธงเนเธ”เน เธเธฃเธธเธ“เธฒเธฅเธญเธเธญเธตเธเธเธฃเธฑเนเธ', 'Could not add the booking. Please try again.'))
    } finally {
      setOwnerWalkInSaving(false)
    }
  }

  async function handleStaffCancelBooking(booking) {
    if (!isStaffDashboard || !booking?.id || ['Cancelled', 'Completed', 'No Show'].includes(booking.status)) return
    const customerName = booking.customer?.full_name || tr('\u0e25\u0e39\u0e01\u0e04\u0e49\u0e32', 'this customer')
    if (!window.confirm('Cancel ' + customerName + "'s booking? This will release the time slot.")) return
    setBookingActionLoading(true)
    try {
      if (isOwner) {
        const { error } = await supabase.rpc('owner_cancel_booking', {
          p_booking_id: booking.id,
          p_reason: 'Cancelled by shop owner',
        })
        if (error) throw error
      } else {
        const { error } = await supabase.rpc('staff_update_booking_workflow', {
          p_booking_id: booking.id,
          p_action: 'cancel',
          p_note: 'Cancelled by staff',
        })
        if (error) throw error
      }
      setSelectedStaffBooking(prev => prev && String(prev.id) === String(booking.id) ? { ...prev, status: 'Cancelled' } : prev)
      setMessage(tr('\u0e22\u0e01\u0e40\u0e25\u0e34\u0e01\u0e04\u0e34\u0e27\u0e40\u0e23\u0e35\u0e22\u0e1a\u0e23\u0e49\u0e2d\u0e22\u0e41\u0e25\u0e49\u0e27', 'Booking cancelled successfully.'))
      await loadOwnerBookings()
    } catch (error) {
      setMessage(error.message || tr('\u0e44\u0e21\u0e48\u0e2a\u0e32\u0e21\u0e32\u0e23\u0e16\u0e22\u0e01\u0e40\u0e25\u0e34\u0e01\u0e04\u0e34\u0e27\u0e44\u0e14\u0e49', 'Could not cancel booking.'))
    } finally {
      setBookingActionLoading(false)
    }
  }
  async function handleToggleScheduleBlock(barberId, hour) {
    if (!canManageSchedule) return
    const existingBlock = getScheduleBlock(barberId, hour)

    if (existingBlock) {
      if (!window.confirm(tr('เธ•เนเธญเธเธเธฒเธฃเธเธฅเธ” Block เธเนเธงเธเน€เธงเธฅเธฒเธเธตเนเนเธเนเธซเธฃเธทเธญเนเธกเน?', 'Unblock this time slot?'))) return
      setLoading(true)
      const { error } = await supabase
        .from('barber_time_blocks')
        .delete()
        .eq('id', existingBlock.id)
      if (error) {
        setMessage(error.message)
      } else {
        setMessage(tr('เน€เธเธดเธ”เธเนเธงเธเน€เธงเธฅเธฒเธเธฅเธฑเธเธกเธฒเนเธฅเนเธง', 'Time slot is open again.'))
      }
      await loadStaffAvailability()
      setLoading(false)
      return
    }

    if (getScheduleBooking(barberId, hour) || isScheduleDayOff(barberId)) {
      setMessage(tr('เธเนเธงเธเน€เธงเธฅเธฒเธเธตเนเธกเธตเธเธดเธงเธซเธฃเธทเธญเน€เธเนเธเธงเธฑเธเธซเธขเธธเธ”เธญเธขเธนเนเนเธฅเนเธง', 'This slot is already booked or is a day off.'))
      return
    }

    const startsAt = new Date(
      `${scheduleDate}T${String(hour).padStart(2, '0')}:00:00+07:00`
    )
    const endsAt = new Date(startsAt.getTime() + 60 * 60 * 1000)
    if (startsAt <= new Date()) {
      setMessage(tr('เนเธกเนเธชเธฒเธกเธฒเธฃเธ– Block เน€เธงเธฅเธฒเนเธเธญเธ”เธตเธ•เนเธ”เน', 'Past time slots cannot be blocked.'))
      return
    }

    setLoading(true)
    const { error } = await supabase.from('barber_time_blocks').insert({
      barber_id: barberId,
      starts_at: startsAt.toISOString(),
      ends_at: endsAt.toISOString(),
    })
    if (error) {
      setMessage(error.message)
    } else {
      setMessage(tr('Block เธเนเธงเธเน€เธงเธฅเธฒเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Time slot blocked.'))
    }
    await loadStaffAvailability()
    setLoading(false)
  }

  async function handleShopClosedDateChange(closedDate, enabled) {
    if (!closedDate) return
    setLoading(true)
    setMessage('')
    const result = enabled
      ? await supabase.from('shop_closed_dates').upsert({ closed_date: closedDate }, { onConflict: 'closed_date' })
      : await supabase.from('shop_closed_dates').delete().eq('closed_date', closedDate)
    if (result.error) setMessage(result.error.message)
    else {
      setMessage(enabled ? tr('เน€เธเธดเนเธกเธงเธฑเธเธเธดเธ”เธฃเนเธฒเธเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Closed date added.') : tr('เธขเธเน€เธฅเธดเธเธงเธฑเธเธเธดเธ”เธฃเนเธฒเธเนเธฅเนเธง', 'Closed date removed.'))
      setClosedDateDraft(bangkokDate())
    }
    await loadStaffAvailability()
    setLoading(false)
  }

  async function handleWeeklyDayOffChange(barberId, weekday, enabled) {
    if (!canManageSchedule) return
    const existing = weeklyDaysOff.find(
      (item) =>
        String(item.barber_id) === String(barberId) &&
        Number(item.weekday) === Number(weekday)
    )

    setLoading(true)
    let error = null
    if (enabled && !existing) {
      const result = await supabase
        .from('barber_weekly_days_off')
        .insert({ barber_id: barberId, weekday: Number(weekday) })
      error = result.error
    } else if (!enabled && existing) {
      const result = await supabase
        .from('barber_weekly_days_off')
        .delete()
        .eq('barber_id', barberId)
        .eq('weekday', Number(weekday))
      error = result.error
    }

    if (error) {
      setMessage(error.message)
    } else {
      setMessage(tr('เธเธฑเธเธ—เธถเธเธงเธฑเธเธซเธขเธธเธ”เธเธฃเธฐเธเธณเธชเธฑเธเธ”เธฒเธซเนเนเธฅเนเธง', 'Weekly day off saved.'))
    }
    await loadStaffAvailability()
    setLoading(false)
  }

  function startBarberLeaveEdit(leave) {
    setEditingLeaveId(leave.id)
    setLeaveStartDate(leave.start_date)
    setLeaveEndDate(leave.end_date)
    setLeaveNote(leave.note || '')
  }

  function resetBarberLeaveForm() {
    setEditingLeaveId('')
    setLeaveStartDate(bangkokDate())
    setLeaveEndDate(bangkokDate())
    setLeaveNote('')
  }

  async function handleSaveBarberLeave(event) {
    event.preventDefault()
    const barberId = selectedDayOffBarberId || barbers[0]?.id
    if (!canManageSchedule || !barberId || !leaveStartDate || !leaveEndDate) return
    if (leaveEndDate < leaveStartDate) {
      setMessage(tr('เธงเธฑเธเธ—เธตเนเธชเธดเนเธเธชเธธเธ”เธ•เนเธญเธเนเธกเนเธเนเธญเธเธงเธฑเธเธ—เธตเนเน€เธฃเธดเนเธกเธฅเธฒ', 'End date cannot be before start date.'))
      return
    }

    setLoading(true)
    let activeBookingCount = 0
    if (isManager) {
      const { data: conflictCount, error: bookingCheckError } = await supabase.rpc('get_manager_leave_conflict_count', {
        p_barber_id: barberId,
        p_start_date: leaveStartDate,
        p_end_date: leaveEndDate,
      })
      if (bookingCheckError) {
        setMessage(tr('เธ•เธฃเธงเธเธชเธญเธเธเธดเธงเธ—เธตเนเธกเธตเธญเธขเธนเนเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not check existing bookings: ') + bookingCheckError.message)
        setLoading(false)
        return
      }
      activeBookingCount = Number(conflictCount || 0)
    } else {
      const rangeStart = new Date(`${leaveStartDate}T00:00:00+07:00`)
      const rangeEnd = new Date(new Date(`${leaveEndDate}T00:00:00+07:00`).getTime() + 86400000)
      const { data: existingBookings, error: bookingCheckError } = await supabase
        .from('bookings')
        .select('id, status, starts_at')
        .eq('barber_id', barberId)
        .lt('starts_at', rangeEnd.toISOString())
        .gt('ends_at', rangeStart.toISOString())

      if (bookingCheckError) {
        setMessage(tr('เธ•เธฃเธงเธเธชเธญเธเธเธดเธงเธ—เธตเนเธกเธตเธญเธขเธนเนเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not check existing bookings: ') + bookingCheckError.message)
        setLoading(false)
        return
      }
      activeBookingCount = (existingBookings || []).filter(item => ['Pending', 'Confirmed', 'Checked In', 'In Progress'].includes(item.status)).length
    }

    if (activeBookingCount) {
      const confirmed = window.confirm(tr(
        `เธเธเธเธดเธงเธ—เธตเนเธขเธฑเธเนเธเนเธเธฒเธเธญเธขเธนเน ${activeBookingCount} เธเธดเธงเนเธเธเนเธงเธเธงเธฑเธเธ—เธตเนเธฅเธฒ เธซเธฒเธเธ”เธณเน€เธเธดเธเธเธฒเธฃ เธงเธฑเธเธ”เธฑเธเธเธฅเนเธฒเธงเธเธฐเธเธดเธ”เธฃเธฑเธเธเธญเธเนเธซเธกเน เนเธ•เนเธเธดเธงเน€เธ”เธดเธกเธเธฐเนเธกเนเธ–เธนเธเธขเธเน€เธฅเธดเธเธญเธฑเธ•เนเธเธกเธฑเธ•เธด เธ•เนเธญเธเธเธฒเธฃเธ”เธณเน€เธเธดเธเธเธฒเธฃเธ•เนเธญเธซเธฃเธทเธญเนเธกเน?`,
        `There are ${activeBookingCount} active booking(s) during this leave. New bookings will be blocked, but existing bookings will NOT be cancelled. Continue?`
      ))
      if (!confirmed) {
        setLoading(false)
        return
      }
    }

    const payload = {
      barber_id: barberId,
      start_date: leaveStartDate,
      end_date: leaveEndDate,
      note: leaveNote.trim() || null,
    }
    const result = editingLeaveId
      ? await supabase.from('barber_leaves').update(payload).eq('id', editingLeaveId)
      : await supabase.from('barber_leaves').insert(payload)

    if (result.error) {
      setMessage(tr('เธเธฑเธเธ—เธถเธเธงเธฑเธเธฅเธฒเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not save barber leave: ') + result.error.message)
    } else {
      setMessage(tr('เธเธฑเธเธ—เธถเธเธงเธฑเธเธฅเธฒเธเธญเธเธเนเธฒเธเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Barber leave saved.'))
      resetBarberLeaveForm()
      await loadStaffAvailability()
    }
    setLoading(false)
  }

  async function handleDeleteBarberLeave(leave) {
    if (!canManageSchedule || !leave?.id) return
    const confirmed = window.confirm(tr('เธขเธทเธเธขเธฑเธเธฅเธเธงเธฑเธเธฅเธฒเธเธตเนเธซเธฃเธทเธญเนเธกเน? เธฃเธฐเธเธเธเธฐเธเธฅเธฑเธเธกเธฒเน€เธเธดเธ”เธฃเธฑเธเธเธญเธเธ•เธฒเธกเธ•เธฒเธฃเธฒเธเธเธเธ•เธด', 'Delete this leave? The barber will become bookable again according to the normal schedule.'))
    if (!confirmed) return
    setLoading(true)
    const { error } = await supabase.from('barber_leaves').delete().eq('id', leave.id)
    if (error) setMessage(tr('เธฅเธเธงเธฑเธเธฅเธฒเนเธกเนเธชเธณเน€เธฃเนเธ: ', 'Could not delete leave: ') + error.message)
    else {
      if (editingLeaveId === leave.id) resetBarberLeaveForm()
      setMessage(tr('เธฅเธเธงเธฑเธเธฅเธฒเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Leave deleted.'))
      await loadStaffAvailability()
    }
    setLoading(false)
  }

  async function handleDeleteStaffBooking(booking) {
    if (!isOwner || !booking?.id) return
    const confirmed = window.confirm(tr('เธขเธทเธเธขเธฑเธเธฅเธเธเธดเธงเธเธตเนเธ–เธฒเธงเธฃเนเธเนเธซเธฃเธทเธญเนเธกเน? เน€เธกเธทเนเธญเธฅเธเนเธฅเนเธงเธเธฐเนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเธนเนเธเธทเธเนเธ”เน เนเธฅเธฐเธชเธฒเธกเธฒเธฃเธ–เธชเธฃเนเธฒเธเธเธดเธงเนเธซเธกเนเนเธ”เน', 'Permanently delete this booking? This cannot be undone. You can create a new booking afterward.'))
    if (!confirmed) return
    setLoading(true)
    const { error } = await supabase.from('bookings').delete().eq('id', booking.id)
    if (error) {
      setMessage(error.message)
      setLoading(false)
      return
    }
    setOwnerBookings((previous) => previous.filter((item) => item.id !== booking.id))
    setSelectedStaffBooking(null)
    setMessage(tr('เธฅเธเธเธดเธงเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง เธชเธฒเธกเธฒเธฃเธ–เธฅเธเธเธดเธงเนเธซเธกเนเนเธ”เน', 'Booking deleted. You can create a new booking.'))
    setLoading(false)
  }
  async function handleLogout() {
    setLoading(true)
    setMessage('')

    const { error } = await supabase.auth.signOut()
    if (error) {
      setMessage(error.message)
      setLoading(false)
      return
    }

    setShowLogoutConfirm(false)
    setCustomer(null)
    setStaffProfile(null)
    setManagerPermissions([])
    setBookingResult(null)
    setOwnerBookings([])
    navigate('/login', true)
    setLoading(false)
  }

 async function handleForgotPassword() {
  if (!email.trim()) {
    setMessage(tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเธญเธตเน€เธกเธฅเธเนเธญเธ', 'Please enter your email address first.'))
    return
  }

  setLoading(true)
  setMessage('')

  const { error } = await supabase.auth.resetPasswordForEmail(
    email.trim(),
    { redirectTo: `${window.location.origin}/reset-password` }
  )

  setMessage(
    error
      ? error.message
      : tr(
          'เธชเนเธเธฅเธดเธเธเนเธ•เธฑเนเธเธฃเธซเธฑเธชเธเนเธฒเธเนเธซเธกเนเนเธเธขเธฑเธเธญเธตเน€เธกเธฅเนเธฅเนเธง',
          'A password reset link has been sent to your email.'
        )
  )

  setLoading(false)
}

async function handleUpdatePassword() {
  setMessage('')

  if (newPassword.length < 6) {
    setMessage(tr('เธฃเธซเธฑเธชเธเนเธฒเธเธ•เนเธญเธเธกเธตเธญเธขเนเธฒเธเธเนเธญเธข 6 เธ•เธฑเธงเธญเธฑเธเธฉเธฃ', 'Password must be at least 6 characters.'))
    return
  }

  if (newPassword !== confirmPassword) {
    setMessage(tr('เธฃเธซเธฑเธชเธเนเธฒเธเธ—เธฑเนเธเธชเธญเธเธเนเธญเธเนเธกเนเธ•เธฃเธเธเธฑเธ', 'The passwords do not match.'))
    return
  }

  setLoading(true)

  const { error } = await supabase.auth.updateUser({
    password: newPassword,
  })

  if (error) {
    setMessage(error.message)
    setLoading(false)
    return
  }

  const { error: signOutError } = await supabase.auth.signOut()

  if (signOutError) {
    setMessage(tr('เน€เธเธฅเธตเนเธขเธเธฃเธซเธฑเธชเธเนเธฒเธเธชเธณเน€เธฃเนเธ เธเธฃเธธเธ“เธฒเน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธเนเธซเธกเน', 'Password changed successfully. Please sign in again.'))
    setLoading(false)
    return
  }

  setNewPassword('')
  setConfirmPassword('')
  setRecoveryReady(false)
  setMessage(tr('เน€เธเธฅเธตเนเธขเธเธฃเธซเธฑเธชเธเนเธฒเธเธชเธณเน€เธฃเนเธ เธเธฃเธธเธ“เธฒเน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธเธ”เนเธงเธขเธฃเธซเธฑเธชเธเนเธฒเธเนเธซเธกเน', 'Password changed successfully. Please sign in with your new password.'))

  navigate('/login', true)
  setLoading(false)
}

  const chosenService = useMemo(
    () => services.find((service) => service.id === selectedService),
    [services, selectedService]
  )
  const chosenBarber = useMemo(
    () => barbers.find((barber) => String(barber.id) === String(selectedBarber)),
    [barbers, selectedBarber]
  )

  const availableTimes = useMemo(() => {
    const times = []

    for (let hour = 10; hour <= 20; hour += 1) {
      const time = `${String(hour).padStart(2, '0')}:00`

      if (
        chosenService &&
        hour * 60 + Number(chosenService.duration_minutes || 0) > 20 * 60
      ) {
        continue
      }

      const slot = new Date(`${selectedDate}T${time}:00+07:00`)
      const duration = Number(chosenService?.duration_minutes || 60)
      const slotEnd = new Date(slot.getTime() + duration * 60 * 1000)
      const closing = new Date(`${selectedDate}T20:00:00+07:00`)
      if (slot <= new Date() || slotEnd > closing) continue

      const eligibleBarbers = selectedBarber
        ? barbers.filter((barber) => barber.id === selectedBarber)
        : barbers
      const hasAvailableBarber = eligibleBarbers.some((barber) => {
        return !publicAvailability.some((item) => {
          if (item.barber_id !== barber.id) return false
          return slot < new Date(item.ends_at) && slotEnd > new Date(item.starts_at)
        })
      })
      if (hasAvailableBarber) times.push(time)
    }

    return times
  }, [selectedDate, chosenService, selectedBarber, barbers, publicAvailability])

  const today = bangkokDate()
const scheduleBookings = ownerBookings.filter((booking) => {
  return bangkokDate(new Date(booking.starts_at)) === scheduleDate
})

const scheduleHours = Array.from(
  { length: 10 },
  (_, index) => index + 10
)

const isSelectedDateShopClosed = shopClosedDates.includes(selectedDate)

const isSelectedDurationWindowUnavailable = (() => {
  const duration = Number(chosenService?.duration_minutes || 0)
  if (duration <= 60 || !selectedTime || isSelectedDateShopClosed) return false
  const start = new Date(selectedDate + 'T' + selectedTime + ':00+07:00')
  if (start <= new Date()) return false
  const end = new Date(start.getTime() + duration * 60000)
  const closing = new Date(selectedDate + 'T20:00:00+07:00')
  if (end > closing) return true
  const eligibleBarbers = selectedBarber
    ? barbers.filter((barber) => barber.id === selectedBarber)
    : barbers
  if (!eligibleBarbers.length) return false
  return !eligibleBarbers.some((barber) => !publicAvailability.some((item) => {
    if (item.barber_id !== barber.id) return false
    return start < new Date(item.ends_at) && end > new Date(item.starts_at)
  }))
})()
const isCustomerSlotAvailable = (barberId, hour) => {
  if (isSelectedDateShopClosed || availabilityLoading || availabilityError) return false
  const duration = Number(chosenService?.duration_minutes || 60)
  const start = new Date(`${selectedDate}T${String(hour).padStart(2, '0')}:00:00+07:00`)
  const end = new Date(start.getTime() + duration * 60 * 1000)
  const closing = new Date(`${selectedDate}T20:00:00+07:00`)
  if (end > closing || start <= new Date()) return false
  return !publicAvailability.some((item) => {
    if (item.barber_id !== barberId) return false
    const occupiedStart = new Date(item.starts_at)
    const occupiedEnd = new Date(item.ends_at)
    return start < occupiedEnd && end > occupiedStart
  })
}

const getScheduleBooking = (barberId, hour) => {
  return scheduleBookings.find((booking) => {
    if (booking.barber_id !== barberId) return false
    if (['Cancelled', 'Expired', 'No Show'].includes(booking.status)) return false

    const start = new Date(booking.starts_at)
    const end = new Date(booking.ends_at)
    const slotStart = new Date(
      `${scheduleDate}T${String(hour).padStart(2, '0')}:00:00+07:00`
    )
    const slotEnd = new Date(slotStart.getTime() + 60 * 60 * 1000)
    return start < slotEnd && end > slotStart
  })
}

const scheduleWeekday = new Date(`${scheduleDate}T12:00:00+07:00`).getUTCDay()

const getScheduleBlock = (barberId, hour) => {
  const slotStart = new Date(
    `${scheduleDate}T${String(hour).padStart(2, '0')}:00:00+07:00`
  )
  const slotEnd = new Date(slotStart.getTime() + 60 * 60 * 1000)
  return staffTimeBlocks.find((block) => {
    if (String(block.barber_id) !== String(barberId)) return false
    return new Date(block.starts_at) < slotEnd && new Date(block.ends_at) > slotStart
  })
}

const scheduleIsShopClosed = shopClosedDates.includes(scheduleDate)

const getScheduleLeave = (barberId) => barberLeaves.find(leave =>
  String(leave.barber_id) === String(barberId) &&
  leave.start_date <= scheduleDate &&
  leave.end_date >= scheduleDate
)

const isScheduleDayOff = (barberId) => scheduleIsShopClosed || Boolean(getScheduleLeave(barberId)) || weeklyDaysOff.some(
  (dayOff) =>
    String(dayOff.barber_id) === String(barberId) &&
    Number(dayOff.weekday) === scheduleWeekday
)

const renderStaffScheduleCell = (barber, hour) => {
  const booking = getScheduleBooking(barber.id, hour)
  if (booking) {
    return (
      <button
        type="button"
        className={`staff-booking-cell status-${String(booking.status || '').toLowerCase().replace(/\s+/g, '-')}`}
        onClick={() => setSelectedStaffBooking(booking)}
      >
        <strong>{booking.customer?.full_name || tr('เธฅเธนเธเธเนเธฒ', 'Customer')}</strong>
        <small>{booking.service_name_snapshot || '-'}</small>
        {booking.booking_code && <small className="schedule-booking-reference">{booking.booking_code}</small>}
        {booking.source === 'Walk-in' && <small>{tr('Walk-in', 'Walk-in')}</small>}
      </button>
    )
  }

  if (scheduleIsShopClosed) {
    return <span className="staff-day-off-slot">{tr('เธฃเนเธฒเธเธเธดเธ”', 'SHOP CLOSED')}</span>
  }

  if (isScheduleDayOff(barber.id)) {
    const leave = getScheduleLeave(barber.id)
    return <span className="staff-day-off-slot">{leave ? tr('เธงเธฑเธเธฅเธฒ', 'ON LEAVE') : tr('เธงเธฑเธเธซเธขเธธเธ”', 'DAY OFF')}</span>
  }

  const block = getScheduleBlock(barber.id, hour)
  if (block) {
    if (!canManageSchedule) return <span className="staff-blocked-slot">BLOCKED</span>
    return (
      <button
        type="button"
        className="staff-blocked-slot"
        onClick={() => setSelectedScheduleAction({ barber, hour, blocked: true })}
        disabled={loading}
        title={tr('เธเธ”เน€เธเธทเนเธญเธเธฅเธ” Block', 'Click to unblock this time')}
      >
        {tr('BLOCKED ยท เธเธฅเธ”', 'BLOCKED ยท OPEN')}
      </button>
    )
  }

  const scheduleSlotStart = new Date(`${scheduleDate}T${String(hour).padStart(2, '0')}:00:00+07:00`)
  if (scheduleSlotStart <= new Date()) {
    return <span className="staff-day-off-slot">CLOSED</span>
  }

  if (!canManageSchedule) return <span className="staff-day-off-slot">โ€”</span>
  return (
    <button
      type="button"
      className="staff-open-slot"
      onClick={() => setSelectedScheduleAction({ barber, hour, blocked: false })}
      disabled={loading}
      title={tr('เธเธ”เน€เธเธทเนเธญ Block เน€เธงเธฅเธฒเธเธตเน', 'Click to block this time')}
    >
      +
    </button>
  )
}
  const maxBookingDate = bangkokDate(
    new Date(Date.now() + 14 * 24 * 60 * 60 * 1000)
  )

  const todayOwnerBookings = ownerBookings.filter(
    (booking) => bangkokDate(new Date(booking.starts_at)) === today
  )
  const todayWalkInBookings = todayOwnerBookings.filter((booking) => booking.source === 'Walk-in')
  const todayOnlineBookings = todayOwnerBookings.filter((booking) => booking.source !== 'Walk-in')
  const confirmedOwnerBookings = ownerBookings.filter(
    (booking) => booking.status === 'Confirmed'
  )
  const completedOwnerBookings = ownerBookings.filter(
    (booking) => booking.status === 'Completed'
  )
  const todayCompletedBookings = todayOwnerBookings.filter((booking) => booking.status === 'Completed')
  const todayCancelledBookings = todayOwnerBookings.filter((booking) => booking.status === 'Cancelled')
  const todayNoShowBookings = todayOwnerBookings.filter((booking) => booking.status === 'No Show')
  const todayRevenue = todayCompletedBookings.filter((booking) => booking.payment_status === 'Paid').reduce(
    (total, booking) => total + Number(booking.price_thb_snapshot || 0),
    0
  )
  const monthCompletedBookings = completedOwnerBookings.filter((booking) =>
    bangkokDate(new Date(booking.starts_at)).startsWith(today.slice(0, 7))
  )
  const monthRevenue = monthCompletedBookings.filter((booking) => booking.payment_status === 'Paid').reduce(
    (total, booking) => total + Number(booking.price_thb_snapshot || 0),
    0
  )
  const completedServicePerformance = Object.values(
    completedOwnerBookings.reduce((groups, booking) => {
      const key = `${booking.service_name_snapshot || 'Service'}|||${booking.handled_by_profile?.full_name || booking.handled_by_name || booking.barber?.full_name || 'Unassigned'}`
      if (!groups[key]) groups[key] = {
        service: booking.service_name_snapshot || 'Service',
        barber: booking.barber?.full_name || 'Unassigned',
        count: 0,
        revenue: 0,
      }
      groups[key].count += 1
      if (booking.payment_status === 'Paid') groups[key].revenue += Number(booking.price_thb_snapshot || 0)
      return groups
    }, {})
  ).sort((a, b) => b.count - a.count)

  const selectedCustomerBookings = selectedCustomer
    ? ownerBookings.filter((booking) => String(booking.customer?.id) === String(selectedCustomer.id))
    : []
  const selectedCustomerCompleted = selectedCustomerBookings.filter((booking) => booking.status === 'Completed')
  const selectedCustomerSpend = selectedCustomerCompleted.filter((booking) => booking.payment_status === 'Paid').reduce((sum, booking) => sum + Number(booking.price_thb_snapshot || 0), 0)
  const selectedCustomerLastVisit = selectedCustomerCompleted
    .slice().sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at))[0]
  const selectedCustomerServices = Object.values(selectedCustomerCompleted.reduce((groups, booking) => {
    const name = booking.service_name_snapshot || 'Service'
    groups[name] = (groups[name] || 0) + 1
    return groups
  }, {})).length
    ? Object.entries(selectedCustomerCompleted.reduce((groups, booking) => {
        const name = booking.service_name_snapshot || 'Service'
        groups[name] = (groups[name] || 0) + 1
        return groups
      }, {})).sort((a, b) => b[1] - a[1])[0][0]
    : '-'

  if (!authInitialized || (user && profileLoading)) {
    return (
      <div className="app-shell">
        <header><div className="fade-reference-brand"><span>FADE</span><small>BARBER STUDIO</small></div></header>
        <main className="main">
          <StaffPageSkeleton />
          <p className="sr-only" role="status">เธเธณเธฅเธฑเธเธ•เธฃเธงเธเธชเธญเธเธเธฑเธเธเธตเธเธญเธเธเธธเธ“...</p>
        </main>
        {showBrandSplash && <div className="mickey-splash" aria-hidden="true"><strong>FADE</strong></div>}
        <footer>FADE BARBER STUDIO ยฉ 2026</footer>
      </div>
    )
  }

  return (
    <div className="app-shell">
<header className="app-header">
  <div className="fade-reference-brand"><span>FADE</span><small>BARBER STUDIO</small></div>

  {(['/', '/login', '/reset-password', '/booking', '/booking-history', '/account', '/owner', '/manager', '/barber'].includes(route)) && (
    <div className="language-switch">
      <button
        type="button"
        className={language === 'th' ? 'active' : ''}
        onClick={() => setLanguage('th')}
      >
        TH
      </button>

      <button
        type="button"
        className={language === 'en' ? 'active' : ''}
        onClick={() => setLanguage('en')}
      >
        EN
      </button>
    </div>
  )}
</header>
      <main key={`${route}-${isStaffDashboard ? activeStaffPage : 'customer'}`} className="main">
        {user && !isOwner && customer && ['/booking', '/booking-history', '/account'].includes(route) && (
          <WorkspaceHeading
            className="customer-workspace-heading"
            eyebrow="POOM BARBER STUDIO ยท CUSTOMER PORTAL"
            title={route === '/booking' ? tr('เธเธญเธเธเธดเธง', 'Book an Appointment') : route === '/booking-history' ? tr('เธเธฃเธฐเธงเธฑเธ•เธดเธเธฒเธฃเธเธญเธ', 'Booking History') : tr('เนเธเธฃเนเธเธฅเนเธเธญเธเธเธฑเธ', 'MY PROFILE')}
            description={`${tr('เธขเธดเธเธ”เธตเธ•เนเธญเธเธฃเธฑเธ', 'Welcome')}, ${customer.full_name || user.email}`}
            language={language}
          />
        )}
        {route === '/reset-password' && recoveryReady && (
          <section className="auth-card">
            <span className="gold-text">POOM MEMBER</span>
            <h2>{tr('เธ•เธฑเนเธเธฃเธซเธฑเธชเธเนเธฒเธเนเธซเธกเน', 'Reset Password')}</h2>
<p className="auth-description">
  {tr('เธเธฃเธธเธ“เธฒเธเธฃเธญเธเธฃเธซเธฑเธชเธเนเธฒเธเนเธซเธกเนเธเธญเธเธเธธเธ“', 'Please enter your new password.')}
</p>

            <form
              onSubmit={(event) => {
                event.preventDefault()
                handleUpdatePassword()
              }}
            >
              <label>{tr('เธฃเธซเธฑเธชเธเนเธฒเธเนเธซเธกเน', 'New Password')}</label>
              <input
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                minLength={6}
                required
              />

              <label>{tr('เธขเธทเธเธขเธฑเธเธฃเธซเธฑเธชเธเนเธฒเธเนเธซเธกเน', 'Confirm New Password')}</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                minLength={6}
                required
              />

              {message && <p>{message}</p>}

              <button type="submit" disabled={loading}>
              {loading
  ? tr('เธเธณเธฅเธฑเธเธเธฑเธเธ—เธถเธ...', 'Saving...')
  : tr('เธเธฑเธเธ—เธถเธเธฃเธซเธฑเธชเธเนเธฒเธเนเธซเธกเน', 'Save New Password')}
              </button>
            </form>
          </section>
        )}

        {!user && route === '/login' && (
          <div className="login-glass-scene">
            <GlassRefractionBackdrop />
            <section className="auth-card signin-card">
            <span className="fade-member-label">FADE MEMBER</span>
            <h2>{tr('เน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธ', 'Welcome Back')}</h2>
            <p className="auth-description">
              {tr('เน€เธฅเธทเธญเธเธเธฑเธเธเธตเน€เธเธทเนเธญเน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธ FADE', 'Choose an account to continue to FADE.')}
            </p>

            <div className="social-auth-actions">
              <button
                type="button"
                className="social-auth-button google-auth-button"
                onClick={handleGoogleLogin}
                disabled={loading}
              >
                <span className="social-auth-icon google-auth-icon" aria-hidden="true">G</span>
                <span>{loading ? tr('เธเธณเธฅเธฑเธเน€เธเธทเนเธญเธกเธ•เนเธญ...', 'Connecting...') : tr('เธ”เธณเน€เธเธดเธเธเธฒเธฃเธ•เนเธญเธ”เนเธงเธข Google', 'Continue with Google')}</span>
              </button>
            </div>

            {message && <p className="auth-message" role="alert">{message}</p>}
            </section>
          </div>
        )}

        {user && (isOwner || isManager || isBarber) && (route === '/owner' || route === '/manager' || route === '/barber') && (
          <>
          <StaffNavigation
            isBarber={isBarber}
            isOwner={isOwner}
            isManager={isManager}
            canViewSchedule={canViewSchedule}
            canManageSchedule={canManageSchedule}
            mobileSidebarOpen={mobileSidebarOpen}
            setMobileSidebarOpen={setMobileSidebarOpen}
            activeStaffPage={activeStaffPage}
            setActiveStaffPage={setActiveStaffPage}
            startBarberAccountEdit={startBarberAccountEdit}
            setShowLogoutConfirm={setShowLogoutConfirm}
            loading={loading}
            tr={tr}
          />
          <WorkspaceHeading
            eyebrow={`FADE BARBER STUDIO ยท ${isOwner ? 'OWNER CONSOLE' : isManager ? 'MANAGER WORKSPACE' : 'BARBER WORKSPACE'}`}
            title={isOwner ? tr('เธฃเธฐเธเธเธเธฑเธ”เธเธฒเธฃเธฃเนเธฒเธ', 'Management Dashboard') : isManager ? tr('เธเธทเนเธเธ—เธตเนเธ—เธณเธเธฒเธเธเธนเนเธเธฑเธ”เธเธฒเธฃ', 'Manager Workspace') : tr('เธเธทเนเธเธ—เธตเนเธ—เธณเธเธฒเธเธเนเธฒเธ', 'Barber Workspace')}
            description={`${tr('เธขเธดเธเธ”เธตเธ•เนเธญเธเธฃเธฑเธ', 'Welcome')}, ${staffProfile?.full_name || user.email}`}
            language={language}
            onlineLabel={tr('เธฃเธฐเธเธเธเธฃเนเธญเธกเนเธเนเธเธฒเธ', 'SYSTEM ONLINE')}
          />
          </>
        )}

        {user && (isOwner || isManager) && (route === '/owner' || route === '/manager') && (
          <>
            {isManager && !canViewSchedule && (
              <section className="auth-card">
                <span className="gold-text">MANAGER ACCESS</span>
                <h2>{tr('เธขเธฑเธเนเธกเนเธกเธตเธชเธดเธ—เธเธดเนเน€เธเนเธฒเธ–เธถเธเธ•เธฒเธฃเธฒเธเธ—เธตเธก', 'Schedule access is not enabled')}</h2>
                <p>{tr('เธเธฃเธธเธ“เธฒเธ•เธดเธ”เธ•เนเธญ Owner เน€เธเธทเนเธญเธเธณเธซเธเธ”เธชเธดเธ—เธเธดเนเธเธฒเธฃเนเธเนเธเธฒเธเนเธซเนเธเธฑเธเธเธตเธเธนเนเธเธฑเธ”เธเธฒเธฃ', 'Contact the Owner to configure permissions for this Manager account.')}</p>
              </section>
            )}
            {activeStaffPage === 'schedule' && canViewSchedule && (
              <>
            <section id="staff-schedule" className="auth-card staff-schedule-section">
              <span className="gold-text">SHOP & BARBER DAILY SCHEDULE</span>
              <div className="staff-schedule-heading">
                <div>
                  <h2>{tr('เธ•เธฒเธฃเธฒเธเธเธดเธงเธเนเธฒเธเนเธฅเธฐเธเธดเธงเธฃเนเธฒเธ', 'Shop & Barber Schedule')}</h2>
                  <p>{isManager ? tr('ดูคิวทีม ช่วยรับช่วงงาน รับเงิน และปิดจ๊อบตามสิทธิ์ที่ได้รับ', 'Manage team bookings and help with handoffs, payment collection and job closure.') : isBarber ? tr('แสดงคิวของทีม คุณสามารถรับช่วงคิวที่ยังไม่มีผู้รับผิดชอบได้', 'Showing team bookings. You can take an unclaimed booking when you can help.') : tr('เธกเธญเธเน€เธซเนเธเธเนเธฒเธเธ—เธธเธเธเธเนเธเธซเธเนเธฒเน€เธ”เธตเธขเธง: เนเธ–เธงเน€เธงเธฅเธฒเนเธฅเธฐเธเธญเธฅเธฑเธกเธเนเธเนเธฒเธ เธเธฅเธดเธเธเธดเธงเน€เธเธทเนเธญเธเธฑเธ”เธเธฒเธฃ เธซเธฃเธทเธญเธเธ” + เน€เธเธทเนเธญเน€เธฅเธทเธญเธเธเธฒเธฃเธ”เธณเน€เธเธดเธเธเธฒเธฃ', 'All barbers in one view: time rows and barber columns. Select a booking to manage it, or press + to choose an action.')}</p>
                </div>
                <label className="staff-date-picker-field">{tr('เธงเธฑเธเธ—เธตเน', 'Date')}
                  <CalendarDatePicker value={scheduleDate} onChange={setScheduleDate} language={language} label={tr('เน€เธฅเธทเธญเธเธงเธฑเธเธ—เธตเนเธ•เธฒเธฃเธฒเธเธเธดเธง', 'Choose schedule date')} />
                </label>
              </div>
              <div className="customer-schedule-scroll">
                <table className="staff-schedule-table schedule-time-grid">
                  <thead>
                    <tr>
                      <th>{tr('เน€เธงเธฅเธฒ', 'Time')}</th>
                      {barbers.map((barber) => <th key={barber.id}><div className="customer-barber-heading">{barber.avatar_url ? <img src={barber.avatar_url} alt="" loading="lazy" /> : <span className="customer-barber-avatar-fallback">{(barber.full_name || 'B').trim().charAt(0).toUpperCase()}</span>}<span>{barber.full_name}</span></div></th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {scheduleHours.map((hour) => (
                      <tr key={hour}>
                        <th>{String(hour).padStart(2, '0')}:00</th>
                        {barbers.map((barber) => (
                          <td key={barber.id}>{renderStaffScheduleCell(barber, hour)}</td>
                        ))}
                      </tr>
                    ))}
                    {!barbers.length && <tr><td colSpan={1}>{tr('เนเธกเนเธเธเธฃเธฒเธขเธเธทเนเธญเธเนเธฒเธ', 'No barbers found.')}</td></tr>}
                  </tbody>
                </table>
              </div>
              <div className="schedule-refresh-footer">
                <button type="button" className="schedule-refresh-button" onClick={() => { loadOwnerBookings(); loadStaffAvailability() }} disabled={loading}>
                  {loading ? tr('เธเธณเธฅเธฑเธเนเธซเธฅเธ”...','Loading...') : tr('เธฃเธตเน€เธเธฃเธเธ•เธฒเธฃเธฒเธ','Refresh Schedule')}
                </button>
              </div>

            </section>
              </>
            )}

            {isOwner && activeStaffPage === 'payment-review' && (
              <>
                <OwnerPaymentSettings tr={tr} />
                <OwnerPaymentReview tr={tr} />
              </>
            )}

            {isOwner && activeStaffPage === 'payment-providers' && (
              <Suspense fallback={<div className="auth-card" role="status" aria-live="polite">{tr('เธเธณเธฅเธฑเธเนเธซเธฅเธ”เธเธนเนเนเธซเนเธเธฃเธดเธเธฒเธฃเธเธณเธฃเธฐเน€เธเธดเธ...', 'Loading payment providers...')}</div>}>
                <PaymentProvidersPage tr={tr} supabase={supabase} />
              </Suspense>
            )}

            {isOwner && activeStaffPage === 'products' && (
              <Suspense fallback={<div className="auth-card" role="status" aria-live="polite">{tr('เธเธณเธฅเธฑเธเนเธซเธฅเธ”เธซเธเนเธฒเธชเธดเธเธเนเธฒ...', 'Loading products...')}</div>}>
                <ProductsPage tr={tr} />
              </Suspense>
            )}
            {isOwner && activeStaffPage === 'reports' && (
              <OwnerReports
                todayBookings={todayOwnerBookings.length}
                todayOnline={todayOnlineBookings.length}
                todayWalkIn={todayWalkInBookings.length}
                todayCompleted={todayCompletedBookings.length}
                todayCancelled={todayCancelledBookings.length}
                todayNoShow={todayNoShowBookings.length}
                todayRevenue={todayRevenue}
                monthRevenue={monthRevenue}
                monthCompleted={monthCompletedBookings.length}
                completedServicePerformance={completedServicePerformance}
                onRefresh={loadOwnerBookings}
                loading={loading}
                money={money}
                tr={tr}
              />
            )}
            {isOwner && activeStaffPage === 'customers' && (
              <section className="auth-card customer-management">
              <span id="owner-customers" className="gold-text">USER MANAGEMENT | CUSTOMERS</span>
              <h2>{tr('\u0e08\u0e31\u0e14\u0e01\u0e32\u0e23 User', 'User Management')}</h2>

              <p>
                {tr('\u0e25\u0e39\u0e01\u0e04\u0e49\u0e32\u0e17\u0e31\u0e49\u0e07\u0e2b\u0e21\u0e14', 'Total Customers')} {ownerCustomers.filter(item => (item.role || 'customer') === 'customer').length} {tr('\u0e04\u0e19', 'customers')}
              </p>

              <input
                type="search"
                placeholder={tr('เธเนเธเธซเธฒเธเธทเนเธญเธซเธฃเธทเธญเน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน...', 'Search name or phone number...')}
                value={customerSearch}
                onChange={(event) =>
                  setCustomerSearch(event.target.value)
                }
              />

              <div className="owner-table-wrap">
                <table className="owner-booking-table">
                  <thead>
                    <tr>
    <th>{tr('เธเธทเนเธญเธฅเธนเธเธเนเธฒ', 'Customer Name')}</th>
    <th>{tr('เน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน', 'Phone Number')}</th>
    <th>{tr('เธญเธตเน€เธกเธฅ', 'Email')}</th>
    <th>{tr('เธฃเธฒเธขเธฅเธฐเน€เธญเธตเธขเธ”', 'Details')}</th>
  </tr>
</thead>

                  <tbody>
                    {ownerCustomers
                      .filter((item) => {
                        if ((item.role || 'customer') !== 'customer') return false
                        const search = customerSearch.toLowerCase()
                        return (
                          (item.full_name || '').toLowerCase().includes(search) ||
                          (item.phone || '').includes(customerSearch)
                        )
                      })
                      .map((item) => (
                        <tr key={item.id}>
                          <td>{item.full_name || '-'}</td>
                          <td>{item.phone || '-'}</td>
                          <td>{item.email || '-'}</td>
                          <td>
                            <button
                              type="button"
                              className="refresh-button user-management-view-button"
                              onClick={() => setSelectedCustomer(item)}
                            >
                              {tr('เธ”เธนเธเนเธญเธกเธนเธฅ', 'View Details')}
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {ownerCustomers.length === 0 && (
                <p className="booking-note">
                  {tr('เธขเธฑเธเนเธกเนเธเธเธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒ', 'No customer information found.')}
                </p>
              )}

              <section className="customer-profile-section owner-barber-accounts" aria-labelledby="owner-barber-accounts-title">
                <div className="customer-profile-section-title">
                  <span id="owner-barber-accounts-title">{tr('เธเธฑเธเธเธตเธเนเธฒเธเธ•เธฑเธ”เธเธก', 'BARBER ACCOUNTS')}</span>
                  <small>{tr('เธเธฑเธเธเธตเธ—เธตเนเน€เธเธฅเธตเนเธขเธ Role เน€เธเนเธ Barber เธเธฐเนเธชเธ”เธเนเธขเธเนเธเธ•เธฒเธฃเธฒเธเธเธตเน', 'Accounts assigned the Barber role are listed separately here.')}</small>
                </div>
                <p>{tr('เธเธฑเธเธเธตเธเนเธฒเธเธ—เธฑเนเธเธซเธกเธ”', 'Total Barber Accounts')} {ownerCustomers.filter(item => item.role === 'barber').length} {tr('เธเธฑเธเธเธต', 'accounts')}</p>
                <div className="owner-table-wrap">
                  <table className="owner-booking-table">
                    <thead><tr>
                      <th>{tr('เธเธทเนเธญเธเนเธฒเธ', 'Barber Name')}</th>
                      <th>{tr('เน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน', 'Phone Number')}</th>
                      <th>{tr('เธญเธตเน€เธกเธฅ', 'Email')}</th>
                      <th>{tr('เธฃเธฒเธขเธฅเธฐเน€เธญเธตเธขเธ”', 'Details')}</th>
                    </tr></thead>
                    <tbody>
                      {ownerCustomers.filter(item => item.role === 'barber').filter(item => {
                        const search = customerSearch.toLowerCase()
                        return (item.full_name || '').toLowerCase().includes(search) || (item.phone || '').includes(customerSearch) || (item.email || '').toLowerCase().includes(search)
                      }).map(item => <tr key={item.id}>
                        <td>{item.full_name || '-'}</td>
                        <td>{item.phone || '-'}</td>
                        <td>{item.email || '-'}</td>
                        <td><button type="button" className="refresh-button user-management-view-button" onClick={() => setSelectedCustomer(item)}>{tr('เธ”เธนเธเนเธญเธกเธนเธฅ', 'View Details')}</button></td>
                      </tr>)}
                      {!ownerCustomers.some(item => item.role === 'barber') && <tr><td colSpan={4}>{tr('เธขเธฑเธเนเธกเนเธกเธตเธเธฑเธเธเธตเธ—เธตเนเธเธณเธซเธเธ” Role เน€เธเนเธ Barber', 'No accounts have the Barber role yet.')}</td></tr>}
                    </tbody>
                  </table>
                </div>
              </section>
              <section className="customer-profile-section owner-barber-accounts" aria-labelledby="owner-manager-accounts-title">
                <div className="customer-profile-section-title">
                  <span id="owner-manager-accounts-title">{tr('เธเธฑเธเธเธตเธเธนเนเธเธฑเธ”เธเธฒเธฃ', 'MANAGER ACCOUNTS')}</span>
                  <small>{tr('เธเธณเธซเธเธ”เธชเธดเธ—เธเธดเนเธเธฒเธฃเน€เธเนเธฒเธ–เธถเธเนเธซเนเธเธนเนเธเธฑเธ”เธเธฒเธฃเนเธ•เนเธฅเธฐเธเธ', 'Configure access permissions for each Manager.')}</small>
                </div>
                <p>{tr('เธเธนเนเธเธฑเธ”เธเธฒเธฃเธ—เธตเนเนเธเนเธเธฒเธ', 'Active Managers')} {ownerCustomers.filter(item => item.role === 'manager').length} {tr('เธเธฑเธเธเธต', 'accounts')}</p>
                <div className="owner-table-wrap">
                  <table className="owner-booking-table">
                    <thead><tr>
                      <th>{tr('เธเธทเนเธญเธเธนเนเธเธฑเธ”เธเธฒเธฃ', 'Manager Name')}</th>
                      <th>{tr('เน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน', 'Phone Number')}</th>
                      <th>{tr('เธชเธดเธ—เธเธดเนเธ—เธตเนเนเธ”เนเธฃเธฑเธ', 'Granted Access')}</th>
                      <th>{tr('เธฃเธฒเธขเธฅเธฐเน€เธญเธตเธขเธ”', 'Details')}</th>
                    </tr></thead>
                    <tbody>
                      {ownerCustomers.filter(item => item.role === 'manager').filter(item => {
                        const search = customerSearch.toLowerCase()
                        return (item.full_name || '').toLowerCase().includes(search) || (item.phone || '').includes(customerSearch) || (item.email || '').toLowerCase().includes(search)
                      }).map(item => <tr key={item.id}>
                        <td>{item.full_name || '-'}</td>
                        <td>{item.phone || '-'}</td>
                        <td>{(item.managerPermissions || []).includes('schedule.manage') ? tr('เธ”เธนเนเธฅเธฐเธเธฑเธ”เธเธฒเธฃเธ•เธฒเธฃเธฒเธเธ—เธตเธก', 'View & manage schedule') : (item.managerPermissions || []).includes('schedule.view') ? tr('เธ”เธนเธ•เธฒเธฃเธฒเธเธ—เธตเธก', 'View schedule') : tr('เธขเธฑเธเนเธกเนเธกเธตเธชเธดเธ—เธเธดเน', 'No access')}</td>
                        <td><button type="button" className="refresh-button user-management-view-button" onClick={() => setSelectedCustomer(item)}>{tr('เธเธฑเธ”เธเธฒเธฃเธชเธดเธ—เธเธดเน', 'Manage Access')}</button></td>
                      </tr>)}
                      {!ownerCustomers.some(item => item.role === 'manager') && <tr><td colSpan={4}>{tr('เธขเธฑเธเนเธกเนเธกเธตเธเธฑเธเธเธตเธเธนเนเธเธฑเธ”เธเธฒเธฃ', 'No Manager accounts yet.')}</td></tr>}
                    </tbody>
                  </table>
                </div>
              </section>
              {selectedCustomer && (
                <div className="customer-modal-backdrop" onMouseDown={(event) => {
                  if (event.target === event.currentTarget && !customerEditSaving) {
                    setEditingCustomerId('');
                    setSelectedCustomer(null);
                  }
                }}>
                  <section className="customer-profile-modal" role="dialog" aria-modal="true" aria-labelledby="customer-profile-title">
                    <button
                      type="button"
                      className="customer-profile-close"
                      aria-label="Close"
                      onClick={() => {
                        if (!customerEditSaving) {
                          setEditingCustomerId('');
                          setSelectedCustomer(null);
                        }
                      }}
                    >ร—</button>
                    {String(editingCustomerId) === String(selectedCustomer.id) ? (
                      <>
                        <div className="customer-profile-modal-heading">
                          <span className="gold-text">CUSTOMER PROFILE ยท EDIT</span>
                          <h3 id="customer-profile-title">{tr('เนเธเนเนเธเธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒ', 'Edit Customer Details')}</h3>
                          <p>{tr('เนเธเนเนเธเธเนเธญเธกเธนเธฅเธ—เธตเนเธ•เนเธญเธเธเธฒเธฃ เนเธฅเนเธงเธเธ”เธเธฑเธเธ—เธถเธเน€เธเธทเนเธญเธญเธฑเธเน€เธ”เธ•เธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒ', 'Update the customer information and save your changes.')}</p>
                        </div>
                        {renderCustomerEditForm(selectedCustomer.id)}
                      </>
                    ) : (
                      <>
                        <div className="customer-profile-modal-heading">
                          <span className="gold-text">MICKEY BARBERSHOP ยท CUSTOMER PROFILE</span>
                          <h3 id="customer-profile-title">{tr('เนเธเธฃเนเธเธฅเนเธฅเธนเธเธเนเธฒ', 'Customer Profile')}</h3>
                          <p>{tr('เธ เธฒเธเธฃเธงเธกเธเนเธญเธกเธนเธฅ เธเธฃเธฐเธงเธฑเธ•เธดเธเธฒเธฃเนเธเนเธเธฃเธดเธเธฒเธฃ เนเธฅเธฐเธขเธญเธ”เนเธเนเธเนเธฒเธขเธเธญเธเธฅเธนเธเธเนเธฒ', 'A complete overview of customer details, visits and spending.')}</p>
                        </div>
                        <div className="customer-profile-identity">
                          <div className="customer-profile-avatar">{(selectedCustomer.full_name || 'M').trim().charAt(0).toUpperCase()}</div>
                          <div><strong>{selectedCustomer.full_name || '-'}</strong><span>{tr('เธชเธกเธฒเธเธดเธ MICKEY BARBERSHOP', 'MICKEY BARBERSHOP CUSTOMER')}</span><small>{selectedCustomer.phone || '-'}</small></div>
                          {selectedCustomerCompleted.length >= 5 && <b className="customer-profile-loyalty">{tr('เธฅเธนเธเธเนเธฒเธเธฃเธฐเธเธณ', 'FREQUENT')}</b>}
                        </div>
                        <div className="customer-profile-stats">
                          <div><span>{tr('เนเธเนเธเธฃเธดเธเธฒเธฃเนเธฅเนเธง', 'TOTAL VISITS')}</span><strong>{selectedCustomerCompleted.length}</strong><small>{tr('เธเธฃเธฑเนเธ', 'visits')}</small></div>
                          <div><span>{tr('เธขเธญเธ”เนเธเนเธเนเธฒเธขเธชเธฐเธชเธก', 'TOTAL SPENT')}</span><strong>{money(selectedCustomerSpend)}</strong><small>{tr('เน€เธเธเธฒเธฐเธเธฃเธดเธเธฒเธฃเธ—เธตเนเธเธณเธฃเธฐเน€เธเธดเธเนเธฅเนเธง', 'Paid completed services only')}</small></div>
                          <div><span>{tr('เนเธเนเธเธฃเธดเธเธฒเธฃเธฅเนเธฒเธชเธธเธ”', 'LAST VISIT')}</span><strong>{selectedCustomerLastVisit ? formatDateTime(selectedCustomerLastVisit.starts_at, language) : '-'}</strong><small>{tr('เธงเธฑเธเธ—เธตเนเธกเธฒเนเธเนเธเธฃเธดเธเธฒเธฃ', 'Most recent completed visit')}</small></div>
                        </div>
                        <div className="customer-profile-section">
                          <div className="customer-profile-section-title"><span>{tr('เธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒ', 'CUSTOMER INFORMATION')}</span><small>{tr('เธเนเธญเธกเธนเธฅเธ•เธดเธ”เธ•เนเธญเนเธฅเธฐเธเธฑเธเธ—เธถเธเธชเนเธงเธเธ•เธฑเธง', 'Contact details and personal notes')}</small></div>
                          <div className="customer-profile-fields">
                            <div className="customer-profile-field customer-profile-role-field">
                              <span>{tr('เธชเธดเธ—เธเธดเนเธเธฑเธเธเธต (ROLE)', 'ACCOUNT ROLE')}</span>
                              <strong className={`customer-role-badge role-${selectedCustomer.role || 'customer'}`}>{({ customer: 'CUSTOMER', barber: 'BARBER', manager: 'MANAGER', owner: 'OWNER' })[selectedCustomer.role || 'customer']}</strong>
                              {isOwner && selectedCustomer.auth_user_id ? (
                                <div className="customer-role-controls">
                                  <select
                                    value={selectedCustomer.role || 'customer'}
                                    disabled={customerEditSaving}
                                    onChange={event => setSelectedCustomer(prev => ({ ...prev, role: event.target.value }))}
                                  >
                                    <option value="customer">Customer</option>
                                    <option value="barber">Barber</option>
                                    <option value="manager">Manager</option>
                                    <option value="owner">Owner</option>
                                  </select>
                                  <button
                                    type="button"
                                    disabled={customerEditSaving || (selectedCustomer.role || 'customer') === (ownerCustomers.find(item => String(item.id) === String(selectedCustomer.id))?.role || 'customer')}
                                    onClick={() => {
                                      const originalRole = ownerCustomers.find(item => String(item.id) === String(selectedCustomer.id))?.role || 'customer'
                                      handleCustomerRoleChange({ ...selectedCustomer, role: originalRole }, selectedCustomer.role || 'customer')
                                    }}
                                  >{customerEditSaving ? tr('เธเธณเธฅเธฑเธเธเธฑเธเธ—เธถเธ...', 'Saving...') : tr('เธเธฑเธเธ—เธถเธ Role', 'Save Role')}</button>
                                </div>
                              ) : (
                                <small>{selectedCustomer.auth_user_id ? tr('เน€เธเธฅเธตเนเธขเธเนเธ”เนเนเธ”เธข Owner เน€เธ—เนเธฒเธเธฑเนเธ', 'Only the Owner can change roles') : tr('เธเธฑเธเธเธตเธเธตเนเธขเธฑเธเนเธกเนเนเธ”เนเน€เธเธทเนเธญเธกเธเธฑเธเธเธฑเธเธเธตเน€เธเนเธฒเธชเธนเนเธฃเธฐเธเธ', 'This customer is not linked to a login account')}</small>
                              )}
                              {selectedCustomer.role === 'manager' && selectedCustomer.auth_user_id && ownerCustomers.some(item => String(item.id) === String(selectedCustomer.id) && item.role === 'manager') && (
                                <div className="manager-permission-panel">
                                  <div className="customer-profile-section-title">
                                    <span>{tr('เธชเธดเธ—เธเธดเนเธเธนเนเธเธฑเธ”เธเธฒเธฃ', 'MANAGER PERMISSIONS')}</span>
                                    <small>{tr('Owner เน€เธเนเธเธเธนเนเธเธณเธซเธเธ”เธชเธดเธ—เธเธดเนเธเธฒเธฃเน€เธเนเธฒเธ–เธถเธ', 'Permissions are controlled by the Owner')}</small>
                                  </div>
                                  <label className="manager-permission-option">
                                    <input
                                      type="checkbox"
                                      checked={(selectedCustomer.managerPermissions || []).includes('schedule.view') || (selectedCustomer.managerPermissions || []).includes('schedule.manage')}
                                      onChange={event => setSelectedCustomer(prev => ({ ...prev, managerPermissions: event.target.checked ? [...new Set([...(prev.managerPermissions || []), 'schedule.view'])] : (prev.managerPermissions || []).filter(key => !['schedule.view', 'schedule.manage'].includes(key)) }))}
                                      disabled={customerEditSaving}
                                    />
                                    <span><strong>{tr('เธ”เธนเธ•เธฒเธฃเธฒเธเธเธดเธงเธ—เธตเธก', 'View team schedule')}</strong><small>{tr('เธ”เธนเธ•เธฒเธฃเธฒเธเธเธดเธงเธเธญเธเธเนเธฒเธเธ—เธธเธเธเธ เนเธ”เธขเนเธกเนเน€เธซเนเธเธเนเธญเธกเธนเธฅเธเธฒเธฃเธเธณเธฃเธฐเน€เธเธดเธ', 'View all barbersโ€ schedules without payment details.')}</small></span>
                                  </label>
                                  <label className="manager-permission-option">
                                    <input
                                      type="checkbox"
                                      checked={(selectedCustomer.managerPermissions || []).includes('schedule.manage')}
                                      onChange={event => setSelectedCustomer(prev => ({ ...prev, managerPermissions: event.target.checked ? [...new Set([...(prev.managerPermissions || []), 'schedule.manage', 'schedule.view'])] : (prev.managerPermissions || []).filter(key => key !== 'schedule.manage') }))}
                                      disabled={customerEditSaving}
                                    />
                                    <span><strong>{tr('เธเธฑเธ”เธเธฒเธฃเธ•เธฒเธฃเธฒเธเนเธฅเธฐเธงเธฑเธเธซเธขเธธเธ”เธ—เธตเธก', 'Manage team availability')}</strong><small>{tr('เธ•เธฑเนเธเธงเธฑเธเธซเธขเธธเธ”เธเธฃเธฐเธเธณ เธงเธฑเธเธฅเธฒ เนเธฅเธฐ Block เน€เธงเธฅเธฒเนเธซเนเธเนเธฒเธ', 'Manage weekly days off, leave and blocked time slots.')}</small></span>
                                  </label>
                                  <button type="button" className="refresh-button" onClick={() => handleManagerPermissionsSave(selectedCustomer)} disabled={customerEditSaving}>
                                    {customerEditSaving ? tr('เธเธณเธฅเธฑเธเธเธฑเธเธ—เธถเธ...', 'Saving...') : tr('เธเธฑเธเธ—เธถเธเธชเธดเธ—เธเธดเนเธเธนเนเธเธฑเธ”เธเธฒเธฃ', 'Save Manager Permissions')}
                                  </button>
                                </div>
                              )}
                            </div>
                            <div className="customer-profile-field"><span>{tr('เธเธทเนเธญเธฅเธนเธเธเนเธฒ', 'CUSTOMER NAME')}</span><strong>{selectedCustomer.full_name || '-'}</strong></div>
                            <div className="customer-profile-field"><span>{tr('เน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน', 'PHONE NUMBER')}</span><strong>{selectedCustomer.phone || '-'}</strong></div>
                            <div className="customer-profile-field"><span>{tr('เธญเธตเน€เธกเธฅ', 'EMAIL ADDRESS')}</span><strong>{selectedCustomer.email || '-'}</strong></div>
                            <div className="customer-profile-field"><span>{tr('เธเธฃเธดเธเธฒเธฃเธ—เธตเนเนเธเนเธเนเธญเธขเธ—เธตเนเธชเธธเธ”', 'MOST USED SERVICE')}</span><strong>{selectedCustomerServices}</strong></div>
                            <div className="customer-profile-field customer-profile-note"><span>{tr('เธเธฑเธเธ—เธถเธเน€เธเธดเนเธกเน€เธ•เธดเธก / เธเธงเธฒเธกเธ•เนเธญเธเธเธฒเธฃเธเธญเธเธฅเธนเธเธเนเธฒ', 'CUSTOMER NOTES & PREFERENCES')}</span><strong>{selectedCustomer.notes || tr('เธขเธฑเธเนเธกเนเธกเธตเธเธฑเธเธ—เธถเธ', 'No notes yet')}</strong></div>
                          </div>
                        </div>
                        <div className="customer-profile-section">
                          <div className="customer-profile-section-title"><span>{tr('เธเธฃเธฐเธงเธฑเธ•เธดเธเธฒเธฃเนเธเนเธเธฃเธดเธเธฒเธฃ', 'BOOKING HISTORY')}</span><small>{tr('เนเธชเธ”เธเธฃเธฒเธขเธเธฒเธฃเธฅเนเธฒเธชเธธเธ” 8 เธฃเธฒเธขเธเธฒเธฃ', 'Latest 8 records')}</small></div>
                          {selectedCustomerBookings.length ? (
                            <div className="customer-profile-history">
                              {selectedCustomerBookings.slice().sort((a, b) => new Date(b.starts_at) - new Date(a.starts_at)).slice(0, 8).map((booking) => (
                                <div className="customer-profile-history-row" key={booking.id}>
                                  <div><strong>{booking.service_name_snapshot || '-'}</strong><small>{formatDateTime(booking.starts_at, language)} ยท {booking.barber?.full_name || '-'}</small></div>
                                  <div className="customer-profile-history-meta"><strong>{money(booking.price_thb_snapshot)}</strong><span className={`customer-profile-status status-${String(booking.status || '').toLowerCase().replaceAll(' ', '-')}`}>{statusLabel(booking.status, language)}</span></div>
                                </div>
                              ))}
                            </div>
                          ) : <p className="customer-profile-empty">{tr('เธขเธฑเธเนเธกเนเธกเธตเธเธฃเธฐเธงเธฑเธ•เธดเธเธฒเธฃเธเธญเธ', 'No booking history yet.')}</p>}
                        </div>
                        <div className="customer-profile-actions">
                          <button type="button" className="customer-profile-edit" onClick={() => startCustomerEdit(selectedCustomer)}>{tr('เนเธเนเนเธเธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒ', 'Edit Customer Details')}</button>
                          <button type="button" className="customer-profile-cancel" onClick={() => setSelectedCustomer(null)}>{tr('เธเธดเธ”', 'Close')}</button>
                        </div>
                      </>
                    )}
                  </section>
                </div>
              )}
              </section>
            )}
            {(isOwner || canManageSchedule) && activeStaffPage === 'barbers' && (
              <section className="barber-admin-page">
                <div className="barber-admin-hero">
                  <div>
                    <span className="gold-text">FADE TEAM ยท MANAGEMENT</span>
                    <h2>{tr('เธเธฑเธ”เธเธฒเธฃเธ—เธตเธกเธเธฒเธ', 'Team Management')}</h2>
                    <p>{tr('เธเธฑเธ”เธเธฒเธฃเธ•เธฒเธฃเธฒเธเธ—เธณเธเธฒเธ เธงเธฑเธเธซเธขเธธเธ” เนเธฅเธฐเธเธงเธฒเธกเธเธฃเนเธญเธกเนเธซเนเธเธฃเธดเธเธฒเธฃเธเธญเธเธ—เธตเธก', 'Manage team schedules, leave and service availability.')}</p>
                  </div>
                  <div className="barber-admin-total">
                    <span>{tr('เธชเธกเธฒเธเธดเธเธ—เธตเธกเธ—เธตเนเนเธเนเธเธฒเธ', 'ACTIVE TEAM MEMBERS')}</span>
                    <strong>{(barbers.length + (isOwner ? ownerCustomers.filter(item => item.role === 'manager').length : 0)).toString().padStart(2, '0')}</strong>
                    <small>{tr(`${barbers.length} เธเนเธฒเธ ยท ${isOwner ? ownerCustomers.filter(item => item.role === 'manager').length : 0} เธเธนเนเธเธฑเธ”เธเธฒเธฃ`, `${barbers.length} Barbers ยท ${isOwner ? ownerCustomers.filter(item => item.role === 'manager').length : 0} Managers`)}</small>
                  </div>
                </div>

                <div className="barber-admin-section-head">
                  <div><span className="gold-text">TEAM AVAILABILITY</span><h3>{tr('เธฃเธฒเธขเธเธทเนเธญเธเนเธฒเธเนเธฅเธฐเธ•เธฒเธฃเธฒเธเธ—เธณเธเธฒเธ', 'Barber Team & Availability')}</h3></div>
                  <span className="barber-admin-caption">{tr('เธเธฑเธ”เธเธฒเธฃเธงเธฑเธเธซเธขเธธเธ”เธฃเธฒเธขเธเธธเธเธเธฅ', 'INDIVIDUAL AVAILABILITY')}</span>
                </div>

                {barbers.length ? (
                  <div className="barber-admin-grid">
                    {barbers.map((barber, index) => {
                      const days = weeklyDaysOff
                        .filter(item => String(item.barber_id) === String(barber.id))
                        .map(item => Number(item.weekday))
                        .sort((a, b) => a - b);
                      const dayNames = language === 'en'
                        ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
                        : ['เธญเธฒ.', 'เธ.', 'เธญ.', 'เธ.', 'เธเธค.', 'เธจ.', 'เธช.'];
                      const selected = String(selectedDayOffBarberId || barbers[0]?.id) === String(barber.id);
                      return (
                        <button
                          type="button"
                          className={`barber-admin-card ${selected ? 'selected' : ''}`}
                          key={barber.id}
                          onClick={() => { resetBarberLeaveForm(); setSelectedDayOffBarberId(String(barber.id)) }}
                        >
                          <span className="barber-admin-avatar">{(barber.full_name || 'M').trim().charAt(0).toUpperCase()}</span>
                          <span className="barber-admin-card-copy">
                            <strong>{barber.full_name}</strong>
                            <small>{tr('เธเนเธฒเธเธ•เธฑเธ”เธเธก', 'BARBER')} ยท {String(index + 1).padStart(2, '0')}</small>
                            <span className="barber-admin-days">
                              {days.length ? days.map(day => dayNames[day]).join(' ยท ') : tr('เนเธกเนเธกเธตเธงเธฑเธเธซเธขเธธเธ”เธเธฃเธฐเธเธณ', 'No recurring day off')}
                            </span>
                          </span>
                          <span className="barber-admin-arrow">โ—</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="barber-admin-empty"><strong>{tr('เธขเธฑเธเนเธกเนเธกเธตเธเนเธฒเธเนเธเธฃเธฐเธเธ', 'No barbers found')}</strong><span>{tr('เน€เธเธดเนเธกเธเธฑเธเธเธตเธเนเธฒเธเนเธฅเธฐเธเธณเธซเธเธ” role เน€เธเนเธ barber เธเนเธญเธ', 'Add a barber account and assign the barber role first.')}</span></div>
                )}

                <section className="barber-dayoff-panel">
                  <div className="barber-dayoff-panel-head">
                    <div><span className="gold-text">WEEKLY ROUTINE</span><h3>{tr('เธ•เธฑเนเธเธเนเธฒเธงเธฑเธเธซเธขเธธเธ”เธเธฃเธฐเธเธณเธชเธฑเธเธ”เธฒเธซเน', 'Weekly Days Off')}</h3><p>{tr('เน€เธฅเธทเธญเธเธเนเธฒเธเธเธฒเธเธเธฒเธฃเนเธ”เธ”เนเธฒเธเธเธ เนเธฅเนเธงเน€เธเธดเธ”เธซเธฃเธทเธญเธเธดเธ”เธงเธฑเธเธซเธขเธธเธ”เนเธ”เนเธ—เธฑเธเธ—เธต', 'Select a barber above, then toggle their recurring days off.')}</p></div>
                    <div className="barber-selected-name">{barbers.find(item => String(item.id) === String(selectedDayOffBarberId || barbers[0]?.id))?.full_name || 'โ€”'}</div>
                  </div>
                  <div className="barber-weekday-grid">
                    {[
                      tr('เธญเธฒเธ—เธดเธ•เธขเน', 'Sunday'), tr('เธเธฑเธเธ—เธฃเน', 'Monday'), tr('เธญเธฑเธเธเธฒเธฃ', 'Tuesday'),
                      tr('เธเธธเธ', 'Wednesday'), tr('เธเธคเธซเธฑเธชเธเธ”เธต', 'Thursday'), tr('เธจเธธเธเธฃเน', 'Friday'), tr('เน€เธชเธฒเธฃเน', 'Saturday'),
                    ].map((label, weekday) => {
                      const barberId = selectedDayOffBarberId || barbers[0]?.id || '';
                      const checked = weeklyDaysOff.some(item => String(item.barber_id) === String(barberId) && Number(item.weekday) === weekday);
                      return (
                        <label className={`barber-weekday-option ${checked ? 'is-off' : ''}`} key={weekday}>
                          <input type="checkbox" checked={checked} onChange={event => handleWeeklyDayOffChange(barberId, weekday, event.target.checked)} disabled={loading || !barbers.length} />
                          <span className="barber-weekday-check">{checked ? 'โ“' : '+'}</span>
                          <strong>{label}</strong>
                          <small>{checked ? tr('เธงเธฑเธเธซเธขเธธเธ”', 'DAY OFF') : tr('เธงเธฑเธเธ—เธณเธเธฒเธ', 'WORKING')}</small>
                        </label>
                      );
                    })}
                  </div>
                  <div className="barber-dayoff-footnote"><span>โฆ</span>{tr('เธงเธฑเธเธซเธขเธธเธ”เธเธฃเธฐเธเธณเธเธฐเนเธชเธ”เธเน€เธเนเธ CLOSED เนเธเธ•เธฒเธฃเธฒเธเธเธญเธเธเธญเธเธฅเธนเธเธเนเธฒเนเธ”เธขเธญเธฑเธ•เนเธเธกเธฑเธ•เธด', 'Recurring days off automatically appear as CLOSED in the customer booking schedule.')}</div>
                </section>

                <section className="barber-dayoff-panel barber-leave-panel">
                  <div className="barber-dayoff-panel-head">
                    <div>
                      <span className="gold-text">BARBER LEAVE</span>
                      <h3>{tr('เธเธณเธซเธเธ”เธงเธฑเธเธฅเธฒเธเธญเธเธเนเธฒเธ', 'Barber Leave')}</h3>
                      <p>{tr('เธเธณเธซเธเธ”เธงเธฑเธเธฅเธฒเน€เธเนเธเธฃเธฒเธขเธงเธฑเธเธซเธฃเธทเธญเธซเธฅเธฒเธขเธงเธฑเธเธ•เนเธญเน€เธเธทเนเธญเธ เธงเธฑเธเธ—เธตเนเธฅเธฒเธเธฐเธเธดเธ”เธฃเธฑเธเธเธญเธเธเธญเธเธเนเธฒเธเธเธเธเธตเนเธ•เธฅเธญเธ”เธ—เธฑเนเธเธงเธฑเธ', 'Set a single day or a date range. The selected barber will be unavailable for the entire leave period.')}</p>
                    </div>
                    <div className="barber-selected-name">{barbers.find(item => String(item.id) === String(selectedDayOffBarberId || barbers[0]?.id))?.full_name || 'โ€”'}</div>
                  </div>

                  <form className="barber-leave-form" onSubmit={handleSaveBarberLeave}>
                    <label>
                      <span>{tr('เธงเธฑเธเธ—เธตเนเน€เธฃเธดเนเธกเธฅเธฒ', 'START DATE')}</span>
                      <input type="date" value={leaveStartDate} onChange={event => setLeaveStartDate(event.target.value)} required disabled={loading || !barbers.length} />
                    </label>
                    <label>
                      <span>{tr('เธงเธฑเธเธ—เธตเนเธชเธดเนเธเธชเธธเธ”', 'END DATE')}</span>
                      <input type="date" min={leaveStartDate} value={leaveEndDate} onChange={event => setLeaveEndDate(event.target.value)} required disabled={loading || !barbers.length} />
                    </label>
                    <label className="barber-leave-note">
                      <span>{tr('เธซเธกเธฒเธขเน€เธซเธ•เธธ (เนเธกเนเธเธฑเธเธเธฑเธ)', 'NOTE (OPTIONAL)')}</span>
                      <input type="text" maxLength={160} value={leaveNote} onChange={event => setLeaveNote(event.target.value)} placeholder={tr('เน€เธเนเธ เธเธฑเธเธเนเธญเธ, เธเธธเธฃเธฐเธชเนเธงเธเธ•เธฑเธง', 'e.g. Vacation, personal matter')} disabled={loading || !barbers.length} />
                    </label>
                    <div className="barber-leave-form-actions">
                      <button type="submit" disabled={loading || !barbers.length}>{editingLeaveId ? tr('เธเธฑเธเธ—เธถเธเธเธฒเธฃเนเธเนเนเธ', 'SAVE CHANGES') : tr('+ เน€เธเธดเนเธกเธงเธฑเธเธฅเธฒ', '+ ADD LEAVE')}</button>
                      {editingLeaveId && <button type="button" className="secondary" onClick={resetBarberLeaveForm} disabled={loading}>{tr('เธขเธเน€เธฅเธดเธ', 'CANCEL')}</button>}
                    </div>
                  </form>

                  <div className="barber-leave-list">
                    <div className="barber-leave-list-heading">
                      <strong>{tr('เธฃเธฒเธขเธเธฒเธฃเธงเธฑเธเธฅเธฒ', 'LEAVE RECORDS')}</strong>
                      <span>{barberLeaves.filter(item => String(item.barber_id) === String(selectedDayOffBarberId || barbers[0]?.id)).length.toString().padStart(2, '0')}</span>
                    </div>
                    {barberLeaves.filter(item => String(item.barber_id) === String(selectedDayOffBarberId || barbers[0]?.id)).length ? (
                      barberLeaves
                        .filter(item => String(item.barber_id) === String(selectedDayOffBarberId || barbers[0]?.id))
                        .sort((a, b) => a.start_date.localeCompare(b.start_date))
                        .map(leave => {
                          const dateFormat = new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Bangkok' })
                          const startLabel = dateFormat.format(new Date(`${leave.start_date}T12:00:00+07:00`))
                          const endLabel = dateFormat.format(new Date(`${leave.end_date}T12:00:00+07:00`))
                          return (
                            <div className="barber-leave-row" key={leave.id}>
                              <div className="barber-leave-date">
                                <strong>{startLabel}{leave.end_date !== leave.start_date ? ` โ€” ${endLabel}` : ''}</strong>
                                <small>{leave.note || tr('เนเธกเนเธกเธตเธซเธกเธฒเธขเน€เธซเธ•เธธ', 'No note')}</small>
                              </div>
                              <div className="barber-leave-actions">
                                <button type="button" onClick={() => startBarberLeaveEdit(leave)} disabled={loading}>{tr('เนเธเนเนเธ', 'EDIT')}</button>
                                <button type="button" className="delete" onClick={() => handleDeleteBarberLeave(leave)} disabled={loading}>{tr('เธฅเธ', 'DELETE')}</button>
                              </div>
                            </div>
                          )
                        })
                    ) : (
                      <p className="barber-leave-empty">{tr('เธขเธฑเธเนเธกเนเธกเธตเธเธฒเธฃเธเธณเธซเธเธ”เธงเธฑเธเธฅเธฒ', 'No leave dates have been added.')}</p>
                    )}
                  </div>
                  <div className="barber-dayoff-footnote"><span>!</span>{tr('เธงเธฑเธเธฅเธฒเธเธฐเธเธดเธ”เธฃเธฑเธเธเธญเธเนเธซเธกเนเธเธญเธเธเนเธฒเธเธเธเธเธตเนเน€เธ—เนเธฒเธเธฑเนเธ เธซเธฒเธเธกเธตเธเธดเธงเน€เธ”เธดเธก เธฃเธฐเธเธเธเธฐเนเธเนเธเน€เธ•เธทเธญเธเนเธฅเธฐเธเธฐเนเธกเนเธขเธเน€เธฅเธดเธเธเธดเธงเนเธซเนเธญเธฑเธ•เนเธเธกเธฑเธ•เธด', 'Leave blocks new bookings for this barber only. Existing bookings trigger a warning and are never cancelled automatically.')}</div>
                </section>
              </section>
            )}
            {isOwner && activeStaffPage === 'settings' && (
              <section className="auth-card">
                <span className="gold-text">SHOP SETTINGS</span>
                <h2>{tr('เธ•เธฑเนเธเธเนเธฒเธฃเนเธฒเธ', 'Shop Settings')}</h2>
                <p>{tr('เน€เธฅเธทเธญเธเธงเธฑเธเธ—เธตเนเธ•เนเธญเธเธเธฒเธฃเธเธดเธ”เธฃเนเธฒเธเนเธ”เนเธซเธฅเธฒเธขเธงเธฑเธ เธงเธฑเธเธ—เธตเนเน€เธฅเธทเธญเธเธเธฐเธเธดเธ”เธฃเธฑเธเธเธญเธเธเธดเธงเธเธญเธเธฅเธนเธเธเนเธฒเธ—เธธเธเธเนเธฒเธ เธชเนเธงเธเธงเธฑเธเธ—เธตเนเนเธกเนเนเธ”เนเน€เธฅเธทเธญเธเธเธฐเน€เธเธดเธ”เนเธซเนเธเธญเธเธ•เธฒเธกเธเธเธ•เธด', 'Select one or multiple specific dates to close the shop. Closed dates are unavailable for every barber; all other dates remain open.')}</p>
                <button type="button" className="shop-settings-service-card" onClick={() => setActiveStaffPage('services') }>
                  <span className="service-card-icon" aria-hidden="true">โ</span>
                  <span><strong>{tr('เธเธฑเธ”เธเธฒเธฃเธเธฃเธดเธเธฒเธฃ', 'Service Management')}</strong><small>{tr('เนเธเนเนเธเธเธทเนเธญ เธฃเธฒเธเธฒ เธฃเธฐเธขเธฐเน€เธงเธฅเธฒ เธฃเธฒเธขเธฅเธฐเน€เธญเธตเธขเธ” เนเธฅเธฐเธเธฃเธดเธเธฒเธฃเน€เธชเธฃเธดเธกเธชเนเธงเธเธเธฅเธฒเธ', 'Edit names, prices, duration, service details and global add-ons.')}</small></span>
                  <span className="service-card-arrow" aria-hidden="true">โ’</span>
                </button>
                <div className="shop-closed-date-controls">
                  <CalendarDatePicker value={closedDateDraft} onChange={setClosedDateDraft} language={language} min={bangkokDate()} label={tr('เน€เธฅเธทเธญเธเธงเธฑเธเธ—เธตเนเธเธดเธ”เธฃเนเธฒเธ', 'Choose a shop closure date')} />
                  <button type="button" className="primary-button" disabled={loading || !closedDateDraft || shopClosedDates.includes(closedDateDraft)} onClick={() => handleShopClosedDateChange(closedDateDraft, true)}>{tr('เน€เธเธดเนเธกเธงเธฑเธเธเธดเธ”เธฃเนเธฒเธ', 'Add closed date')}</button>
                </div>
                <div className="shop-closed-date-list">
                  <div className="shop-closed-date-list-head"><strong>{tr('เธงเธฑเธเธ—เธตเนเธเธดเธ”เธฃเนเธฒเธ', 'CLOSED DATES')}</strong><span>{shopClosedDates.length.toString().padStart(2, '0')}</span></div>
                  {shopClosedDates.length ? shopClosedDates.slice().sort().map(closedDate => (
                    <div className="shop-closed-date-item" key={closedDate}>
                      <span>{new Intl.DateTimeFormat(language === 'th' ? 'th-TH' : 'en-GB', { dateStyle: 'long', timeZone: 'Asia/Bangkok' }).format(new Date(closedDate + 'T12:00:00+07:00'))}</span>
                      <button type="button" className="secondary-button" disabled={loading} onClick={() => handleShopClosedDateChange(closedDate, false)}>{tr('เธขเธเน€เธฅเธดเธเธงเธฑเธเธเธดเธ”', 'Remove')}</button>
                    </div>
                  )) : <p className="shop-closed-date-empty">{tr('เธขเธฑเธเนเธกเนเธกเธตเธงเธฑเธเธ—เธตเนเธเธดเธ”เธฃเนเธฒเธ เธฃเนเธฒเธเน€เธเธดเธ”เธฃเธฑเธเธเธญเธเธ•เธฒเธกเธเธเธ•เธด', 'No closure dates set. The shop is open for bookings.')}</p>}
                </div>
                <div className="barber-dayoff-footnote"><span>!</span>{tr('เธงเธฑเธเธ—เธตเนเธเธณเธซเธเธ”เน€เธเนเธเธงเธฑเธเธเธดเธ”เธเธฐเนเธชเธ”เธเธชเธ–เธฒเธเธฐเธฃเนเธฒเธเธเธดเธ”เนเธเธซเธเนเธฒเธเธญเธเธเธดเธง เนเธฅเธฐเธฃเธฐเธเธเธเธฐเธเนเธญเธเธเธฑเธเธเธฒเธฃเธเธญเธเธ—เธฑเนเธเธเธฒเธเธฅเธนเธเธเนเธฒเนเธฅเธฐเธเธเธฑเธเธเธฒเธ', 'Closed dates appear as CLOSED in booking schedules. The system blocks both customer and staff bookings on those dates.')}</div>
              </section>
            )}
            {isOwner && activeStaffPage === 'services' && (<Suspense fallback={<StaffPageSkeleton />}><ServiceManagementPage tr={tr} onBack={() => setActiveStaffPage('settings')} /></Suspense>)}
            </>
          )}

        {user && isBarber && route === '/barber' && (
          <>
            {activeStaffPage === 'overview' && (
              <section className="hero">
              <span className="gold-text">MICKEY BARBERSHOP ยท BARBER</span>
              <h2>{tr('เธ•เธฒเธฃเธฒเธเธเธฒเธเธเนเธฒเธ', 'Barber Dashboard')}</h2>
              <p>{staffProfile?.full_name || user.email}</p>

              </section>
            )}

           {activeStaffPage === 'schedule' && (
  <section id="staff-schedule" className="auth-card staff-schedule-section">
    <span className="gold-text">SHOP & BARBER DAILY SCHEDULE</span>

    <div className="staff-schedule-heading">
      <div>
        <h2>{tr('เธ•เธฒเธฃเธฒเธเธเธดเธงเธเนเธฒเธเนเธฅเธฐเธเธดเธงเธฃเนเธฒเธ', 'Shop & Barber Schedule')}</h2>
        <p>{isBarber ? tr('แสดงคิวของทีม คุณสามารถรับช่วงคิวที่ยังไม่มีผู้รับผิดชอบได้', 'Showing team bookings. You can take an unclaimed booking when you can help.') : tr('เธกเธญเธเน€เธซเนเธเธเนเธฒเธเธ—เธธเธเธเธเนเธเธซเธเนเธฒเน€เธ”เธตเธขเธง: เนเธ–เธงเน€เธงเธฅเธฒเนเธฅเธฐเธเธญเธฅเธฑเธกเธเนเธเนเธฒเธ', 'All barbers in one view: time rows and barber columns.')}</p>
      </div>

      <label className="staff-date-picker-field">
        {tr('เธงเธฑเธเธ—เธตเน', 'Date')}
        <CalendarDatePicker value={scheduleDate} onChange={setScheduleDate} language={language} label={tr('เน€เธฅเธทเธญเธเธงเธฑเธเธ—เธตเนเธ•เธฒเธฃเธฒเธเธเธดเธง', 'Choose schedule date')} />
      </label>
    </div>

    <div className="customer-schedule-scroll">
      <table className="staff-schedule-table schedule-time-grid">
                  <thead>
                    <tr>
                      <th>{tr('เน€เธงเธฅเธฒ', 'Time')}</th>
                      {barbers.map((barber) => <th key={barber.id}><div className="customer-barber-heading">{barber.avatar_url ? <img src={barber.avatar_url} alt="" loading="lazy" /> : <span className="customer-barber-avatar-fallback">{(barber.full_name || 'B').trim().charAt(0).toUpperCase()}</span>}<span>{barber.full_name}</span></div></th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {scheduleHours.map((hour) => (
                      <tr key={hour}>
                        <th>{String(hour).padStart(2, '0')}:00</th>
                        {barbers.map((barber) => (
                          <td key={barber.id}>{renderStaffScheduleCell(barber, hour)}</td>
                        ))}
                      </tr>
                    ))}
                    {!barbers.length && <tr><td colSpan={1}>{tr('เนเธกเนเธเธเธฃเธฒเธขเธเธทเนเธญเธเนเธฒเธ', 'No barbers found.')}</td></tr>}
                  </tbody>
                </table>
    </div>
    <div className="schedule-refresh-footer">
      <button type="button" className="schedule-refresh-button" onClick={() => { loadOwnerBookings(); loadStaffAvailability() }} disabled={loading}>
        {loading ? tr('เธเธณเธฅเธฑเธเนเธซเธฅเธ”...', 'Loading...') : tr('เธฃเธตเน€เธเธฃเธเธ•เธฒเธฃเธฒเธ', 'Refresh Schedule')}
      </button>
    </div>
  </section>
)}

            {activeStaffPage === 'stock' && (
              <Suspense fallback={<div className="auth-card" role="status" aria-live="polite">{tr('เธเธณเธฅเธฑเธเนเธซเธฅเธ”เธเธฅเธฑเธเธชเธดเธเธเนเธฒ...', 'Loading inventory...')}</div>}>
                <StockPage tr={tr} />
              </Suspense>
            )}
            {activeStaffPage === 'account' && (
              <section id="barber-account" className="auth-card staff-account-section">
                <span className="gold-text">FADE BARBER STUDIO ยท ACCOUNT</span>
                <h2>{tr('เนเธเนเนเธเธเธฑเธเธเธตเธเธญเธเธเธฑเธ', 'Edit My Account')}</h2>
                <p className="staff-account-description">{tr('เธเธฑเธ”เธเธฒเธฃเธเนเธญเธกเธนเธฅเธชเนเธงเธเธ•เธฑเธงเธเธญเธเธเธฑเธเธเธตเธเนเธฒเธ', 'Manage your personal barber account details.')}</p>
                <form className="staff-account-card" onSubmit={saveBarberAccountDetails}>
                  <div className="staff-avatar-editor">
  <div className="staff-account-avatar">{staffProfile?.avatar_url ? <img src={staffProfile.avatar_url} alt={tr('เธฃเธนเธเนเธเธฃเนเธเธฅเนเธเนเธฒเธ', 'Barber profile avatar')} /> : <span>{(staffProfile?.full_name || 'B').trim().charAt(0).toUpperCase()}</span>}</div>
  <div className="staff-avatar-controls">
    <label className="staff-avatar-upload-button" htmlFor={'barber-avatar-' + avatarFileInputKey}>{avatarUploading ? tr('เธเธณเธฅเธฑเธเธญเธฑเธเนเธซเธฅเธ”...', 'Uploading...') : tr('เน€เธเธฅเธตเนเธขเธเธฃเธนเธเนเธเธฃเนเธเธฅเน', 'Change Profile Photo')}</label>
    <input key={avatarFileInputKey} id={'barber-avatar-' + avatarFileInputKey} className="staff-avatar-file-input" type="file" accept="image/jpeg,image/png,image/webp" onChange={handleBarberAvatarUpload} disabled={avatarUploading} />
    <small>{tr('JPG, PNG \u0e2b\u0e23\u0e37\u0e2d WebP - \u0e44\u0e21\u0e48\u0e40\u0e01\u0e34\u0e19 5 MB - \u0e1b\u0e23\u0e31\u0e1a\u0e02\u0e19\u0e32\u0e14\u0e2d\u0e31\u0e15\u0e42\u0e19\u0e21\u0e31\u0e15\u0e34', 'JPG, PNG or WebP - Up to 5 MB - Automatically optimized')}</small>
    {staffProfile?.avatar_url && <button type="button" className="staff-avatar-remove-button" onClick={removeBarberAvatar} disabled={avatarUploading}>{tr('\u0e19\u0e33\u0e23\u0e39\u0e1b\u0e2d\u0e2d\u0e01', 'Remove photo')}</button>}
  </div>
</div>
                  <label>{tr('เธเธทเนเธญ-เธเธฒเธกเธชเธเธธเธฅ', 'Full Name')}
                    <input value={barberAccountName} onChange={(event) => setBarberAccountName(event.target.value)} disabled={barberAccountSaving} required maxLength={120} />
                  </label>
                  <label>{tr('เน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน', 'Phone Number')}
                    <input type="tel" value={barberAccountPhone} onChange={(event) => setBarberAccountPhone(event.target.value)} disabled={barberAccountSaving} required minLength={9} maxLength={20} />
                  </label>
                  <label>{tr('เธญเธตเน€เธกเธฅ', 'Email Address')}
                    <input type="email" value={user.email || ''} disabled readOnly />
                  </label>
                  <div className="staff-modal-actions">
                    <button type="submit" disabled={barberAccountSaving}>{barberAccountSaving ? tr('เธเธณเธฅเธฑเธเธเธฑเธเธ—เธถเธ...', 'Saving...') : tr('เธเธฑเธเธ—เธถเธเธเธฒเธฃเน€เธเธฅเธตเนเธขเธเนเธเธฅเธ', 'Save Changes')}</button>
                    <button type="button" className="secondary" disabled={barberAccountSaving} onClick={startBarberAccountEdit}>{tr('เธเธทเธเธเนเธฒเธเนเธญเธกเธนเธฅ', 'Reset')}</button>
                  </div>
                </form>
              </section>
            )}
          </>
        )}

        {user && !isOwner && route === '/booking' && !customer && (
          <section className="auth-card">
            <span className="gold-text">POOM MEMBER</span>
            <h2>Complete Your Membership Profile</h2>
            <p className="auth-description">
              Please provide your name and phone number to continue.
            </p>

            <form onSubmit={handleCompleteProfile}>
              <label>{tr('เธเธทเนเธญ-เธเธฒเธกเธชเธเธธเธฅ', 'Full Name')}</label>
              <input
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                required
              />
              <label>Phone Number</label>
              <input
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                required
              />
              <label>Email Address</label>
              <input value={user.email || ''} disabled />
              <button type="submit" disabled={loading}>
                {loading ? 'Saving...' : 'Save Profile'}
              </button>
            </form>

            <button className="text-button" onClick={handleLogout}>
              Sign Out
            </button>
          </section>
        )}

        {user && !isOwner && route === '/booking' && customer && (
          <>
            <CustomerNavigation tr={tr} route={route} navigate={navigate} onLogout={() => setShowLogoutConfirm(true)} mobileOpen={mobileCustomerNavOpen} setMobileOpen={setMobileCustomerNavOpen} /><section className="auth-card customer-schedule-card unified-booking-card">
              <span className="gold-text">POOM BARBER STUDIO ยท BOOKING</span>
              <h2>{tr('เน€เธฅเธทเธญเธเธเธฃเธดเธเธฒเธฃเนเธฅเธฐเธเธญเธเธเธดเธง', 'Choose Service & Book')}</h2>
              <p className="auth-description">
                {tr(
                  'เน€เธฅเธทเธญเธเธงเธฑเธเธ—เธตเนเธเนเธญเธ เนเธฅเนเธงเธ”เธนเธ•เธฒเธฃเธฒเธเน€เธงเธฅเธฒเธเธญเธเธเนเธฒเธเธ—เธธเธเธเธเนเธฅเธฐเธเธ” OPEN เน€เธเธทเนเธญเน€เธฃเธดเนเธกเธเธญเธ',
                  'Choose a date, view every barberโ€s schedule, and tap OPEN to start booking.'
                )}
              </p>

              <div className="customer-date-first">
                <label>
                  {tr('เน€เธฅเธทเธญเธเธงเธฑเธเธ—เธตเนเธ•เนเธญเธเธเธฒเธฃเธเธญเธ', 'Choose Booking Date')}
                  <CalendarDatePicker
                    value={selectedDate}
                    min={today}
                    max={maxBookingDate}
                    language={language}
                    label={tr('เน€เธฅเธทเธญเธเธงเธฑเธเธ—เธตเนเธ•เนเธญเธเธเธฒเธฃเธเธญเธ', 'Choose booking date')}
                    onChange={(date) => {
                      setAvailabilityLoading(true)
                      setPublicAvailability([])
                      setSelectedDate(date)
                      setSelectedTime('')
                      setDismissedBookingDurationNotice(false)
                      setShowBookingModal(false)
                    }}
                  />
                </label>
                <div className="unified-schedule-heading">
                  <div>
                    <h3>{tr('เธ•เธฒเธฃเธฒเธเน€เธงเธฅเธฒเธเธญเธเธเนเธฒเธเธ—เธธเธเธเธ', 'All Barbers Schedule')}</h3>
                    <p>{tr('เน€เธฅเธทเธญเธเธงเธฑเธเธ—เธตเน เนเธฅเนเธงเธเธ” OPEN เนเธเธเธญเธฅเธฑเธกเธเนเธเนเธฒเธเนเธฅเธฐเน€เธงเธฅเธฒเธ—เธตเนเธ•เนเธญเธเธเธฒเธฃ เธเธฒเธเธเธฑเนเธเน€เธฅเธทเธญเธเธเธฃเธดเธเธฒเธฃ', 'Choose a date, then tap OPEN in the selected barberโ€s column and time to choose a service.')}</p>
                  </div>
                </div>
                <div className="schedule-legend">
                  <span><i className="legend-open" />OPEN</span>
                  <span><i className="legend-busy" />{tr('เนเธกเนเธงเนเธฒเธ', 'Unavailable')}</span>
                  <span><i className="legend-closed" />{tr('เธเธดเธ”', 'Closed')}</span>
                </div>
                {isSelectedDateShopClosed && <p className="schedule-error">{tr('เธฃเนเธฒเธเธเธดเธ”เนเธซเนเธเธฃเธดเธเธฒเธฃเนเธเธงเธฑเธเธเธตเน เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เธเธญเธเธเธดเธงเนเธ”เน', 'The shop is closed on this day. Bookings are unavailable.')}</p>}
                {availabilityError && <p className="schedule-error">{availabilityError}</p>}
                <div className="customer-schedule-scroll">
                  <table className="staff-schedule-table schedule-time-grid customer-booking-grid">
                    <thead>
                      <tr>
                        <th>{tr('เน€เธงเธฅเธฒ', 'Time')}</th>
                        {barbers.map((barber) => (
                          <th key={barber.id}>
                            <div className="customer-barber-heading">
                              {barber.avatar_url ? <img src={barber.avatar_url} alt="" loading="lazy" /> : <span className="customer-barber-avatar-fallback">{(barber.full_name || 'B').trim().charAt(0).toUpperCase()}</span>}
                              <span>{barber.full_name}</span>
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {scheduleHours.map((hour) => (
                        <tr key={hour}>
                          <th>{String(hour).padStart(2, '0')}:00</th>
                          {barbers.map((barber) => {
                            const time = String(hour).padStart(2, '0') + ':00'
                            const open = isCustomerSlotAvailable(barber.id, hour)
                            const slotStart = new Date(selectedDate + 'T' + time + ':00+07:00')
                            const slotEnd = new Date(slotStart.getTime() + 60 * 60 * 1000)
                            const isPast = slotStart <= new Date()
                            const hasBooking = publicAvailability.some((item) => item.barber_id === barber.id && slotStart < new Date(item.ends_at) && slotEnd > new Date(item.starts_at))
                            const slotLabel = isSelectedDateShopClosed || (isPast && !hasBooking) ? 'CLOSED' : open && !isPast ? 'OPEN' : 'UNAVAILABLE'
                            return (
                              <td key={barber.id} data-hour={time}>
                                <button
                                  type="button"
                                  className={"schedule-slot staff-open-slot " + (hasBooking ? "is-booked" : open ? "is-open" : "is-busy")}
                                  disabled={!open || availabilityLoading || isPast}
                                  onClick={() => {
                                    setSelectedTime(time)
                                    setSelectedService('')
                                    setSelectedBarber(barber.id)
                                    setDismissedBookingDurationNotice(false)
                                    setCancellationPolicyAccepted(false)
                                    setMessage('')
                                    setShowBookingModal(true)
                                  }}
                                  aria-label={barber.full_name + ' ' + time + ' ' + slotLabel}
                                >
                                  {slotLabel}
                                </button>
                              </td>
                            )
                          })}
                          {!barbers.length && <td colSpan={1}>{tr('เนเธกเนเธเธเธฃเธฒเธขเธเธทเนเธญเธเนเธฒเธเธ—เธตเนเน€เธเธดเธ”เนเธเนเธเธฒเธ', 'No active barbers found.')}</td>}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <div className="schedule-refresh-footer">
                  <button type="button" className="schedule-refresh-button" onClick={loadPublicAvailability} disabled={availabilityLoading}>
                    {availabilityLoading ? tr('เธเธณเธฅเธฑเธเนเธซเธฅเธ”...', 'Loading...') : tr('เธฃเธตเน€เธเธฃเธ', 'Refresh')}
                  </button>
                </div>
              </div>

              {showBookingModal && (
                <div className="booking-modal-backdrop" role="presentation" onMouseDown={(event) => {
                  if (event.target === event.currentTarget) setShowBookingModal(false)
                }}>
                  <section className="booking-modal" role="dialog" aria-modal="true" aria-labelledby="booking-modal-title">
                    <button type="button" className="booking-modal-close" onClick={() => setShowBookingModal(false)} aria-label={tr('เธเธดเธ”', 'Close')}>ร—</button>
                    <span className="gold-text">BOOK YOUR APPOINTMENT</span>
                    <h3 id="booking-modal-title">{tr('เธฃเธฒเธขเธฅเธฐเน€เธญเธตเธขเธ”เธเธฒเธฃเธเธญเธ', 'Booking Details')}</h3>
                    <div className="booking-modal-datetime">
                      <div className="booking-modal-date"><span>{tr('เธงเธฑเธเธ—เธตเน', 'Date')}</span><strong>{selectedDate}</strong></div>
                      <div className="booking-modal-time"><span>{tr('เน€เธงเธฅเธฒ', 'Time')}</span><strong>{selectedTime}</strong></div>
                    </div>
                    <form onSubmit={handleBooking}>
                      <label>
                        {tr('เน€เธฅเธทเธญเธเธเธฃเธดเธเธฒเธฃ', 'Choose Service')}
                        <select value={selectedService} onChange={(event) => { setSelectedService(event.target.value); setDismissedBookingDurationNotice(false) }} required>
                          <option value="">{tr('-- เน€เธฅเธทเธญเธเธเธฃเธดเธเธฒเธฃ --', '-- Select Service --')}</option>
                          {services.map((service) => (
                            <option key={service.id} value={service.id}>
                              {service.name} โ€” {money(service.price_thb)} ({service.duration_minutes} {tr('เธเธฒเธ—เธต', 'min')})
                            </option>
                          ))}
                        </select>
                      </label>
                      <div className="booking-selected-barber" aria-live="polite">
                        <span>{tr('เธเนเธฒเธเธ—เธตเนเน€เธฅเธทเธญเธเธเธฒเธเธ•เธฒเธฃเธฒเธเธเธดเธง', 'BARBER SELECTED FROM SCHEDULE')}</span>
                        <strong>{chosenBarber?.full_name || tr('เนเธกเนเธเธเธเนเธญเธกเธนเธฅเธเนเธฒเธ', 'Barber information unavailable')}</strong>
                      </div>
                      {chosenService && (
                        <div className="unified-service-summary">
                          <span>{chosenService.name}</span>
                          <span>{money(chosenService.price_thb)}</span>
                          <span>{chosenService.duration_minutes} {tr('เธเธฒเธ—เธต', 'min')}</span>
                        </div>
                      )}
                      {isSelectedDurationWindowUnavailable && !availabilityLoading && !availabilityError && !dismissedBookingDurationNotice && (
                        <div className="booking-duration-notice" role="alert">
                          <strong>{tr('เธเนเธงเธเน€เธงเธฅเธฒเธเธตเนเนเธกเนเน€เธเธตเธขเธเธเธญเธชเธณเธซเธฃเธฑเธเธเธฃเธดเธเธฒเธฃ Full Service', 'Not enough time for Full Service')}</strong>
                          <p>{tr('เธเธฃเธดเธเธฒเธฃเธเธตเนเธ•เนเธญเธเนเธเนเน€เธงเธฅเธฒ 2 เธเธฑเนเธงเนเธกเธเธ•เนเธญเน€เธเธทเนเธญเธ เนเธ•เนเธเนเธงเธเน€เธงเธฅเธฒเธ—เธตเนเน€เธฅเธทเธญเธเนเธกเนเธกเธตเน€เธงเธฅเธฒเธงเนเธฒเธเธ•เนเธญเน€เธเธทเนเธญเธเธเธฃเธ 2 เธเธฑเนเธงเนเธกเธเธเนเธญเธเธเธดเธงเธ–เธฑเธ”เนเธเธซเธฃเธทเธญเน€เธงเธฅเธฒเธเธดเธ”เธฃเนเธฒเธ 20:00 เธ. เธเธฃเธธเธ“เธฒเน€เธฅเธทเธญเธเน€เธงเธฅเธฒเน€เธฃเธดเนเธกเธ•เนเธเธ—เธตเนเน€เธฃเนเธงเธเธงเนเธฒเธเธตเน', 'This service requires two consecutive hours, but there is not a continuous two-hour opening before the next booking or the 20:00 shop closing time. Please choose an earlier time.')}</p>
                          <div className="booking-duration-notice-actions">
                            <button type="button" className="booking-duration-dismiss" onClick={() => setDismissedBookingDurationNotice(true)}>{tr('เธเธดเธ”เธเนเธญเธเธงเธฒเธก', 'Close message')}</button>
                            <button type="button" className="booking-duration-rebook" onClick={() => { setSelectedTime(''); setSelectedService(''); setDismissedBookingDurationNotice(false); setShowBookingModal(false); setMessage('') }}>{tr('เธเธญเธเนเธซเธกเนเธญเธตเธเธเธฃเธฑเนเธ', 'Book another time')}</button>
                          </div>
                        </div>
                      )}
                      {selectedService && selectedBarber && !isSelectedDurationWindowUnavailable && !isCustomerSlotAvailable(selectedBarber, Number(selectedTime.slice(0, 2))) && (
                        <p className="schedule-error">{tr('เธเนเธฒเธเธเธเธเธตเนเนเธกเนเธงเนเธฒเธเนเธเธเนเธงเธเน€เธงเธฅเธฒเธเธตเน เธเธฃเธธเธ“เธฒเน€เธฅเธทเธญเธเธเนเธฒเธเธเธเธญเธทเนเธเธซเธฃเธทเธญ Any Barber', 'This barber is unavailable for this time. Choose another barber or Any Barber.')}</p>
                      )}
                      <section className="booking-cancellation-policy" aria-labelledby="booking-cancellation-policy-title">
                        <div className="booking-cancellation-policy-heading">
                          <span className="gold-text">CANCELLATION POLICY</span>
                          <h4 id="booking-cancellation-policy-title">{tr('เธเธเธฃเธฐเน€เธเธตเธขเธเธเธฒเธฃเธขเธเน€เธฅเธดเธเธเธดเธง', 'Cancellation Policy')}</h4>
                        </div>
                        <ol>
                          <li>{tr('เธเธฃเธธเธ“เธฒเธขเธเน€เธฅเธดเธเธเธดเธงเธฅเนเธงเธเธซเธเนเธฒเธญเธขเนเธฒเธเธเนเธญเธข 2 เธเธฑเนเธงเนเธกเธเธเนเธญเธเน€เธงเธฅเธฒเธเธฑเธ”', 'Please cancel at least 2 hours before your appointment.')}</li>
                          <li>{tr('เธซเธฒเธเธเธธเธ“เธเธญเธเธเธดเธงเธเนเธญเธเธ–เธถเธเน€เธงเธฅเธฒเธเธฑเธ”เนเธกเนเธ–เธถเธ 2 เธเธฑเนเธงเนเธกเธ เธเธธเธ“เธชเธฒเธกเธฒเธฃเธ–เธขเธเน€เธฅเธดเธเธเธดเธงเนเธ”เนเน€เธญเธเธ เธฒเธขเนเธ 10 เธเธฒเธ—เธตเธซเธฅเธฑเธเธเธฒเธเธเธญเธเน€เธ—เนเธฒเธเธฑเนเธ เธซเธฒเธเน€เธเธดเธ 10 เธเธฒเธ—เธตเนเธฅเนเธง เธเธฃเธธเธ“เธฒเธ•เธดเธ”เธ•เนเธญเธฃเนเธฒเธเนเธ”เธขเธ•เธฃเธ เธ•เธฑเธงเธญเธขเนเธฒเธ: เธเธญเธเน€เธงเธฅเธฒ 14:00 เธ. เน€เธเธทเนเธญเธเธฑเธ” 15:00 เธ. เธเธฐเธขเธเน€เธฅเธดเธเน€เธญเธเนเธ”เนเธ–เธถเธ 14:10 เธ.', 'If you book less than 2 hours before your appointment, you can cancel it yourself only within 10 minutes of booking. After that, please contact the shop directly. Example: If you book at 2:00 PM for a 3:00 PM appointment, you can cancel it yourself until 2:10 PM.')}</li>
                          <li>{tr('เธเธฃเธ“เธตเธเธธเธเน€เธเธดเธ เธเธฃเธธเธ“เธฒเธ•เธดเธ”เธ•เนเธญเธฃเนเธฒเธเนเธ”เธขเธ•เธฃเธ เธเธฒเธฃเธเธดเธเธฒเธฃเธ“เธฒเธเธถเนเธเธญเธขเธนเนเธเธฑเธเธ”เธธเธฅเธขเธเธดเธเธดเธเธเธญเธเธ—เธฒเธเธฃเนเธฒเธ', 'For emergencies, contact the shop directly. Exceptions are at the shopโ€s discretion.')}</li>
                          <li>{tr('เธเธฒเธฃเนเธกเนเธกเธฒเธ•เธฒเธกเธเธฑเธ”เนเธ”เธขเนเธกเนเนเธเนเธเธขเธเน€เธฅเธดเธ เธญเธฒเธเธ–เธนเธเธเธฑเธเธ—เธถเธเน€เธเนเธเธเธฃเธฐเธงเธฑเธ•เธด No-show', 'Missing an appointment without cancelling may be recorded as a No-show.')}</li>
                          <li>{tr('เธซเธฒเธเธฃเนเธฒเธเธซเธฃเธทเธญเธเนเธฒเธเธเธณเน€เธเนเธเธ•เนเธญเธเธขเธเน€เธฅเธดเธ เธฃเนเธฒเธเธเธฐเนเธเนเธเนเธซเนเธ—เธฃเธฒเธเนเธ”เธขเน€เธฃเนเธง เนเธฅเธฐเธฅเธนเธเธเนเธฒเธชเธฒเธกเธฒเธฃเธ–เน€เธฅเธทเธญเธเธงเธฑเธเน€เธงเธฅเธฒเนเธซเธกเนเนเธ”เน', 'If the shop or barber must cancel, we will notify you promptly so you can choose a new date and time.')}</li>
                        </ol>
                        <label className="booking-policy-acceptance">
                          <input type="checkbox" checked={cancellationPolicyAccepted} onChange={(event) => setCancellationPolicyAccepted(event.target.checked)} />
                          <span>{tr('เธเธฑเธเนเธ”เนเธญเนเธฒเธเนเธฅเธฐเธขเธญเธกเธฃเธฑเธเธเธเธฃเธฐเน€เธเธตเธขเธเธเธฒเธฃเธขเธเน€เธฅเธดเธเธเธดเธงเนเธฅเนเธง', 'I have read and agree to the cancellation policy.')}</span>
                        </label>
                      </section>
                      <div className="booking-modal-actions">
                        <button type="button" className="text-button" onClick={() => setShowBookingModal(false)}>{tr('เธเธฅเธฑเธเนเธเธ”เธนเธ•เธฒเธฃเธฒเธ', 'Back to Schedule')}</button>
                        <button type="submit" disabled={loading || !cancellationPolicyAccepted || !selectedService || !selectedTime || !availableTimes.includes(selectedTime) || (selectedBarber && !isCustomerSlotAvailable(selectedBarber, Number(selectedTime.slice(0, 2))))}>
                          {loading ? tr('เธเธณเธฅเธฑเธเธเธญเธ...', 'Booking...') : tr('เธขเธทเธเธขเธฑเธเธเธฒเธฃเธเธญเธ', 'Confirm Booking')}
                        </button>
                      </div>
                    </form>
                  </section>
                </div>
              )}

              {bookingResult && (
                <div className="booking-success">
                  <h3>{tr('เธเธญเธเธเธดเธงเธชเธณเน€เธฃเนเธ!', 'Booking Successful!')}</h3>
                  {bookingResult.booking_code && <div className="booking-reference-card">
                    <span>{tr('เธฃเธซเธฑเธชเธเธฒเธฃเธเธญเธ', 'BOOKING REFERENCE')}</span>
                    <strong>{bookingResult.booking_code}</strong>
                    <button type="button" onClick={() => copyBookingCode(bookingResult.booking_code)}>{tr('เธเธฑเธ”เธฅเธญเธเธฃเธซเธฑเธช', 'Copy code')}</button>
                  </div>}
                  <p>{tr('เน€เธงเธฅเธฒ:', 'Time:')} {formatDateTime(bookingResult.starts_at, language)}</p>
                  <p>{tr('เธฃเธฐเธเธเธเธฑเธ”เธเธฒเธฃเธเธณเธเธญเธเธญเธเน€เธฃเธตเธขเธเธฃเนเธญเธขเนเธฅเนเธง', 'Your booking has been processed successfully.')}</p>
                </div>
              )}
              {bookingResult?.booking_id && <PromptPayPayment bookingId={bookingResult.booking_id} tr={tr} onSubmitted={loadBookings} />}
            </section>

          </>
        )}

        {user && !isOwner && route === '/booking-history' && customer && (
          <>
            <CustomerNavigation tr={tr} route={route} navigate={navigate} onLogout={() => setShowLogoutConfirm(true)} mobileOpen={mobileCustomerNavOpen} setMobileOpen={setMobileCustomerNavOpen} />
            <section className="auth-card booking-history customer-booking-history">
              <span className="gold-text">MY BOOKINGS</span>
              <h2>{tr('เธเธฃเธฐเธงเธฑเธ•เธดเธเธฒเธฃเธเธญเธ', 'Booking History')}</h2>
              <button
                type="button"
                className="refresh-button"
                onClick={loadBookings}
                disabled={loading}
              >
                {tr('เธฃเธตเน€เธเธฃเธเธฃเธฒเธขเธเธฒเธฃ', 'Refresh Bookings')}
              </button>

              {bookings.length === 0 && (
               <p className="booking-note">
  {tr('เธขเธฑเธเนเธกเนเธกเธตเธเธฃเธฐเธงเธฑเธ•เธดเธเธฒเธฃเธเธญเธ', 'No booking history yet.')}
</p>
              )}

             {bookings.length > 0 && (
  <div className="customer-history-wrap">
    <table className="customer-history-table">
    <thead>
      <tr>
       <th>{tr('เธฃเธซเธฑเธชเธเธฒเธฃเธเธญเธ', 'Reference')}</th>
       <th>{tr('เธงเธฑเธเธ—เธตเน', 'Date')}</th>
<th>{tr('เน€เธงเธฅเธฒ', 'Time')}</th>
<th>{tr('เธเธฃเธดเธเธฒเธฃ', 'Service')}</th>
<th>{tr('เธเนเธฒเธ', 'Barber')}</th>
<th>{tr('เธฃเธฒเธเธฒ', 'Price')}</th>
<th>{tr('เธชเธ–เธฒเธเธฐ', 'Status')}</th>
      </tr>
    </thead>

    <tbody>
      {bookings.map((booking) => (
        <tr key={booking.id}>
          <td><div className="booking-reference-inline"><strong>{booking.booking_code || '-'}</strong>{booking.booking_code && <button type="button" onClick={() => copyBookingCode(booking.booking_code)} aria-label={tr('เธเธฑเธ”เธฅเธญเธเธฃเธซเธฑเธชเธเธฒเธฃเธเธญเธ', 'Copy booking reference')} title={tr('เธเธฑเธ”เธฅเธญเธเธฃเธซเธฑเธช', 'Copy code')}>โง</button>}</div></td>
          <td>
            {new Date(booking.starts_at).toLocaleDateString(language === 'th' ? 'th-TH' : 'en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              timeZone: 'Asia/Bangkok'
            })}
          </td>

          <td>
            {new Date(booking.starts_at).toLocaleTimeString(language === 'th' ? 'th-TH' : 'en-GB', {
              hour: '2-digit',
              minute: '2-digit',
              timeZone: 'Asia/Bangkok'
            })}
          </td>

          <td>{booking.service_name_snapshot || tr('เธเธฃเธดเธเธฒเธฃ', 'Service')}</td>
          <td>{booking.barber?.full_name || '-'}</td>
          <td>{money(booking.price_thb_snapshot)}</td>

          <td>
            <span className="customer-status">
              {statusLabel(booking.status, language)}
            </span>
            {['Pending', 'Confirmed'].includes(booking.status) &&
              new Date(booking.starts_at).getTime() > Date.now() &&
              (
                new Date(booking.starts_at).getTime() >= Date.now() + 2 * 60 * 60 * 1000 ||
                (booking.created_at && new Date(booking.created_at).getTime() >= Date.now() - 10 * 60 * 1000)
              ) && (
                <button
                  type="button"
                  className="cancel-button"
                  onClick={() => handleCancelBooking(booking.id)}
                  disabled={loading}
                >
                  {loading ? tr('เธเธณเธฅเธฑเธเธ”เธณเน€เธเธดเธเธเธฒเธฃ...', 'Processing...') : tr('เธขเธเน€เธฅเธดเธเธเธดเธง', 'Cancel Booking')}
                </button>
              )}
          </td>
        </tr>
      ))}
    </tbody>
  </table>
</div>
)}

          </section>
          </>
        )}

        {user && !isOwner && route === '/account' && customer && (
          <>
            <CustomerNavigation tr={tr} route={route} navigate={navigate} onLogout={() => setShowLogoutConfirm(true)} mobileOpen={mobileCustomerNavOpen} setMobileOpen={setMobileCustomerNavOpen} />
            <section className="hero customer-account-dashboard">
              <div className="member-profile-heading">
                <div className="member-profile-intro">
                  <span className="gold-text">MEMBER PROFILE</span>
                  <h2>{customer.full_name || tr("เธชเธกเธฒเธเธดเธ", 'Member')}</h2>
                  <p>{tr("เธเธฑเธ”เธเธฒเธฃเธเนเธญเธกเธนเธฅเธชเนเธงเธเธ•เธฑเธงเธเธญเธเธเธธเธ“", 'Manage your personal information')}</p>
                </div>
                <span className="member-profile-status"><i /> {tr("เธเธฑเธเธเธตเธชเธกเธฒเธเธดเธ", 'MEMBER')}</span>
              </div>
              <div className="member-profile-section-heading">
                <div className="member-profile-section-title"><span>PROFILE</span><h3>{tr("เธเนเธญเธกเธนเธฅเธชเนเธงเธเธ•เธฑเธง", 'Personal Information')}</h3></div>
                {!accountEditing && (
                  <button
                    type="button"
                    className="member-profile-edit-button"
                    onClick={startAccountEdit}
                    aria-label={tr("เนเธเนเนเธเธเนเธญเธกเธนเธฅ", "Edit Profile")}
                    title={tr("เนเธเนเนเธเธเนเธญเธกเธนเธฅ", "Edit Profile")}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      <path d="M12 20h9" />
                      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
                    </svg>
                  </button>
                )}
              </div>
              {!accountEditing ? (
                <div className="customer-account-details member-profile-fields">
                  <div className="member-profile-field"><span>{tr("เธเธทเนเธญ-เธเธฒเธกเธชเธเธธเธฅ", 'FULL NAME')}</span><strong>{customer.full_name || '-'}</strong></div>
                  <div className="member-profile-field"><span>{tr("เน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน", 'PHONE NUMBER')}</span><strong>{customer.phone || '-'}</strong></div>
                  <div className="member-profile-field"><span>{tr("เธญเธตเน€เธกเธฅ", 'EMAIL ADDRESS')}</span><strong>{customer.email || user.email}</strong></div>
                </div>
              ) : (
                <form className="customer-account-details member-profile-fields member-profile-form" onSubmit={saveAccountDetails}>
                  <label className="member-profile-field"><span>{tr("เธเธทเนเธญ-เธเธฒเธกเธชเธเธธเธฅ", 'FULL NAME')}</span>
                    <input value={accountEditName} onChange={(event) => setAccountEditName(event.target.value)} disabled={accountSaving} required />
                  </label>
                  <label className="member-profile-field"><span>{tr("เน€เธเธญเธฃเนเนเธ—เธฃเธจเธฑเธเธ—เน", 'PHONE NUMBER')}</span>
                    <input type="tel" value={accountEditPhone} onChange={(event) => setAccountEditPhone(event.target.value)} disabled={accountSaving} required />
                  </label>
                  <div className="member-profile-field"><span>{tr("เธญเธตเน€เธกเธฅ", 'EMAIL ADDRESS')}</span><strong>{customer.email || user.email}</strong><small>{tr("เนเธกเนเธชเธฒเธกเธฒเธฃเธ–เนเธเนเนเธเธญเธตเน€เธกเธฅเนเธ”เน", 'Email address cannot be changed here')}</small></div>
                  <div className="staff-modal-actions member-profile-actions">
                    <button type="submit" disabled={accountSaving}>{accountSaving ? tr("เธเธณเธฅเธฑเธเธเธฑเธเธ—เธถเธ...", 'Saving...') : tr("เธเธฑเธเธ—เธถเธเธเธฒเธฃเน€เธเธฅเธตเนเธขเธเนเธเธฅเธ", 'Save Changes')}</button>
                    <button type="button" className="secondary" onClick={() => setAccountEditing(false)} disabled={accountSaving}>{tr("เธขเธเน€เธฅเธดเธ", 'Cancel')}</button>
                  </div>
                </form>
              )}
              <div className="member-profile-footer"><span className="member-profile-footer-dot" />{tr("เธเธฑเธเธเธตเธเธญเธเธเธธเธ“เธเธฅเธญเธ”เธ เธฑเธขเนเธฅเธฐเธเธฃเนเธญเธกเนเธเนเธเธฒเธ", 'Your account is active and secure')}</div>
            </section>
          </>
        )}

        {isStaffDashboard && selectedScheduleAction && (
          <div className="staff-booking-overlay schedule-action-overlay" onClick={(event) => { if (event.target === event.currentTarget) setSelectedScheduleAction(null) }}>
            <section className="staff-booking-modal schedule-action-modal" role="dialog" aria-modal="true" aria-label="Manage time slot">
              <button className="staff-modal-close schedule-action-close" type="button" aria-label="Close" onClick={() => setSelectedScheduleAction(null)}>{'\u00D7'}</button>
              <span className="gold-text">SCHEDULE ACTIONS</span>
              <h2>{selectedScheduleAction.barber.full_name}</h2>
              <div className="schedule-action-time">
                <div className="schedule-action-time-group">
                  <span className="schedule-action-time-label">DATE</span>
                  <span className="schedule-action-time-value">{scheduleDate}</span>
                </div>
                <div className="schedule-action-time-group">
                  <span className="schedule-action-time-label">TIME</span>
                  <span className="schedule-action-time-value">{String(selectedScheduleAction.hour).padStart(2, '0')}:00</span>
                </div>
              </div>
              <div className={`schedule-action-status ${selectedScheduleAction.blocked ? 'is-blocked' : 'is-open'}`}>
                <span className="schedule-action-status-dot" />
                {selectedScheduleAction.blocked ? tr('BLOCKED ยท เนเธกเนเน€เธเธดเธ”เนเธซเนเธเธญเธ', 'BLOCKED ยท Unavailable') : tr('AVAILABLE ยท เธเธฃเนเธญเธกเนเธซเนเธเธฃเธดเธเธฒเธฃ', 'AVAILABLE ยท Open for booking')}
              </div>
              <div className="schedule-action-buttons">
                <button type="button" className="schedule-action-add" disabled={loading || selectedScheduleAction.blocked || scheduleDate !== bangkokDate()} onClick={() => { setOwnerWalkInBarber(selectedScheduleAction.barber.id); setOwnerWalkInTime(String(selectedScheduleAction.hour).padStart(2, '0') + ':00'); setShowOwnerAddBooking(true); setSelectedScheduleAction(null); setMessage('') }}>Add Walk-in Booking</button>
                <button type="button" className="schedule-action-block" disabled={loading} onClick={async () => { await handleToggleScheduleBlock(selectedScheduleAction.barber.id, selectedScheduleAction.hour); setSelectedScheduleAction(null) }}>{selectedScheduleAction.blocked ? 'Unblock this time' : 'Block this time'}</button>
              </div>
            </section>
          </div>
        )}

        {isStaffDashboard && showOwnerAddBooking && (
          <div className="staff-booking-overlay" onClick={(event) => { if (event.target === event.currentTarget && !ownerWalkInSaving) { setShowOwnerAddBooking(false); setShowWalkInServiceOptions(false) } }}>
            <section className="staff-booking-modal owner-walkin-modal" role="dialog" aria-modal="true" aria-label={tr('Add Walk-in Booking', 'Add Walk-in Booking')}>
              <button className="staff-modal-close" type="button" onClick={() => { setShowOwnerAddBooking(false); setShowWalkInServiceOptions(false) }} disabled={ownerWalkInSaving} aria-label={tr('Close', 'Close')}>{'\u00D7'}</button>
              <span className="gold-text">{isOwner ? 'OWNER' : 'BARBER'} {'\u00B7'} WALK-IN BOOKING</span>
              <h2>{tr('Add Walk-in Booking', 'Add Walk-in Booking')}</h2>
              <form id="owner-add-booking-form" className="customer-edit-form owner-add-booking-form" onSubmit={handleOwnerAddWalkInBooking}>
                <label>{tr('Customer name', 'Customer name')}<input value={ownerWalkInName} onChange={event => setOwnerWalkInName(event.target.value)} placeholder={tr('Enter customer name', 'Enter customer name')} required maxLength={120} disabled={ownerWalkInSaving} /></label>
                <label>{tr('Phone number', 'Phone number')}<input type="tel" value={ownerWalkInPhone} onChange={event => setOwnerWalkInPhone(event.target.value)} placeholder="08XXXXXXXX" required minLength={9} maxLength={20} disabled={ownerWalkInSaving} /></label>
                <label>{tr('Email (optional)', 'Email (optional)')}<input type="email" value={ownerWalkInEmail} onChange={event => setOwnerWalkInEmail(event.target.value)} placeholder="customer@email.com" disabled={ownerWalkInSaving} /></label>
                <label className="walkin-service-field">{tr('Service', 'Service')}
                  <div className="walkin-service-picker">
                    <button type="button" className="walkin-service-trigger" aria-haspopup="listbox" aria-expanded={showWalkInServiceOptions} disabled={ownerWalkInSaving || !services.length} onClick={() => setShowWalkInServiceOptions(value => !value)}>
                      <span className="walkin-service-trigger-copy">
                        <strong>{services.find(service => String(service.id) === String(ownerWalkInService))?.name || tr('Choose service', 'Choose service')}</strong>
                        <small>{services.find(service => String(service.id) === String(ownerWalkInService)) ? money(services.find(service => String(service.id) === String(ownerWalkInService)).price_thb) + ' - ' + services.find(service => String(service.id) === String(ownerWalkInService)).duration_minutes + ' min' : tr('Select a service to continue', 'Select a service to continue')}</small>
                      </span>
                      <span className={'walkin-service-chevron' + (showWalkInServiceOptions ? ' is-open' : '')} aria-hidden="true"></span>
                    </button>
                    {showWalkInServiceOptions && <div className="walkin-service-options" role="listbox" aria-label={tr('Available services', 'Available services')}>
                      {services.map(service => <button type="button" role="option" aria-selected={String(service.id) === String(ownerWalkInService)} className={'walkin-service-option' + (String(service.id) === String(ownerWalkInService) ? ' is-selected' : '')} key={service.id} onClick={() => { setOwnerWalkInService(service.id); setOwnerWalkInTime(''); setShowWalkInServiceOptions(false) }}>
                        <span><strong>{service.name}</strong><small>{service.duration_minutes} min</small></span>
                        <b>{money(service.price_thb)}</b>
                      </button>)}
                    </div>}
                  </div>
                </label>
                <label>{tr('Barber', 'Barber')}<select value={ownerWalkInBarber} onChange={event => setOwnerWalkInBarber(event.target.value)} required disabled={ownerWalkInSaving}><option value="">{tr('Select barber', 'Select barber')}</option>{barbers.map(barber => <option key={barber.id} value={barber.id}>{barber.full_name}</option>)}</select></label>
                <label>{tr("Today's start time", "Today's start time")}<select value={ownerWalkInTime} onChange={event => setOwnerWalkInTime(event.target.value)} required disabled={ownerWalkInSaving || !ownerWalkInService}><option value="">{tr('Select time', 'Select time')}</option>{Array.from({ length: 20 }, (_, index) => { const minutes=10*60+index*30; const hour=Math.floor(minutes/60); const minute=minutes%60; const time=('0'+hour).slice(-2)+':'+('0'+minute).slice(-2); const service=services.find(item=>String(item.id)===String(ownerWalkInService)); const finish=minutes+Number(service?.duration_minutes||60); const startDate=new Date(bangkokDate()+'T'+time+':00+07:00'); const allowed=finish<=20*60&&startDate.getTime()>=Date.now()-30*60*1000; return allowed?<option key={time} value={time}>{time}</option>:null; })}</select></label>
                <div className="staff-modal-actions"><button type="submit" disabled={ownerWalkInSaving || !services.length || !ownerWalkInBarber}>{ownerWalkInSaving?tr('Adding booking...', 'Adding booking...'):tr('Add Booking', 'Add Booking')}</button><button type="button" className="secondary" onClick={()=>{setShowOwnerAddBooking(false);setShowWalkInServiceOptions(false)}} disabled={ownerWalkInSaving}>{tr('Cancel', 'Cancel')}</button></div>
                {!services.length && <p className="booking-note">{tr('No active services are available.', 'No active services are available.')}</p>}
                {!barbers.length && <p className="booking-note">{tr('No active barbers are available.', 'No active barbers are available.')}</p>}
                <p className="booking-note">{tr('The system checks shop hours, days off and schedule conflicts before saving. Today only.', 'The system checks shop hours, days off and schedule conflicts before saving. Today only.')}</p>
              </form>
            </section>
          </div>
        )}

        {selectedStaffBooking && (
          <div className="staff-booking-overlay" onClick={(event) => { if (event.target === event.currentTarget) setSelectedStaffBooking(null) }}>
            <section className={`staff-booking-modal${selectedStaffBooking?.customer?.id && String(editingCustomerId) === String(selectedStaffBooking.customer.id) ? ' is-customer-editing' : ''}`} role="dialog" aria-modal="true" aria-label={tr('เธเธฑเธ”เธเธฒเธฃเธเธดเธง', 'Manage booking')}>
              {selectedStaffBooking?.customer?.id && (!isBarber || String(selectedStaffBooking.barber_id) === String(user.id)) && String(editingCustomerId) !== String(selectedStaffBooking.customer.id) && (
                <div className="customer-edit-entry">
                  <button
                    type="button"
                    className="customer-edit-pencil"
                    aria-label={tr('เนเธเนเนเธเธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒ', 'Edit customer details')}
                    title={tr('เนเธเนเนเธเธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒ', 'Edit customer details')}
                    onClick={() => startCustomerEdit(selectedStaffBooking.customer)}
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" /></svg>
                  </button>
                </div>
              )}
              {selectedStaffBooking?.customer?.id && (!isBarber || String(selectedStaffBooking.barber_id) === String(user.id)) && String(editingCustomerId) === String(selectedStaffBooking.customer.id) && (
                <div className="customer-edit-screen">
                  <span className="gold-text">CUSTOMER PROFILE / EDIT</span>
                  <h2>{tr('เนเธเนเนเธเธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒ', 'Edit Customer Details')}</h2>
                  <p className="customer-edit-description">{tr('เนเธเนเนเธเธเนเธญเธกเธนเธฅเธฅเธนเธเธเนเธฒเนเธเธชเนเธงเธเธเธตเน เนเธฅเนเธงเธเธ”เธเธฑเธเธ—เธถเธเน€เธเธทเนเธญเธญเธฑเธเน€เธ”เธ•เธเนเธญเธกเธนเธฅ', 'Update the customer information below and save your changes.')}</p>
                  {renderCustomerEditForm(selectedStaffBooking.customer.id)}
                </div>
              )}

              <button className="staff-modal-close" type="button" onClick={() => { setEditingCustomerId(''); setSelectedStaffBooking(null) }}>ร—</button>
              <span className="gold-text">BOOKING DETAILS</span>
              <h2>{selectedStaffBooking.customer?.full_name || tr('เธฅเธนเธเธเนเธฒ', 'Customer')}</h2>
              <div className="staff-booking-details">
                {selectedStaffBooking.booking_code && <div className="booking-reference-card staff-booking-reference">
                  <span>{tr('เธฃเธซเธฑเธชเธเธฒเธฃเธเธญเธ', 'BOOKING REFERENCE')}</span>
                  <strong>{selectedStaffBooking.booking_code}</strong>
                  <button type="button" onClick={() => copyBookingCode(selectedStaffBooking.booking_code)}>{tr('เธเธฑเธ”เธฅเธญเธเธฃเธซเธฑเธช', 'Copy code')}</button>
                </div>}
                <p><b>{tr('เธเธฃเธดเธเธฒเธฃ', 'Service')}:</b> {selectedStaffBooking.service_name_snapshot || '-'}</p>
                <p><b>{tr('เธฃเธฒเธเธฒ', 'Price')}:</b> {money(selectedStaffBooking.price_thb_snapshot || 0)}</p>
                <p><b>{tr('เธเนเธฒเธเน€เธเนเธฒเธเธญเธเธเธดเธง', 'Assigned barber')}:</b> {selectedStaffBooking.barber?.full_name || '-'}</p>
                <p><b>{tr('เธเธนเนเธฃเธฑเธเธเนเธงเธเธเธฒเธ', 'Handling staff')}:</b> {selectedStaffBooking.handled_by_profile?.full_name || selectedStaffBooking.handled_by_name || (selectedStaffBooking.handled_by ? selectedStaffBooking.handled_by.slice(0, 8) : '-')}</p>
                <p><b>{tr('เธเธนเนเธฃเธฑเธเน€เธเธดเธ', 'Payment received by')}:</b> {selectedStaffBooking.payment_received_by_profile?.full_name || selectedStaffBooking.payment_received_by_name || (selectedStaffBooking.payment_received_by ? selectedStaffBooking.payment_received_by.slice(0, 8) : '-')}</p>
                <p><b>{tr('เธเธนเนเธเธดเธ”เธเนเธญเธ', 'Closed by')}:</b> {selectedStaffBooking.closed_by_profile?.full_name || selectedStaffBooking.closed_by_name || (selectedStaffBooking.closed_by ? selectedStaffBooking.closed_by.slice(0, 8) : '-')}</p>
                <p><b>{tr('เธชเธฃเนเธฒเธเธฃเธฒเธขเธเธฒเธฃเนเธ”เธข', 'Created by')}:</b> {selectedStaffBooking.created_by ? selectedStaffBooking.created_by.slice(0, 8) : '-'}</p>
                <p><b>{tr('เนเธเนเนเธเธฅเนเธฒเธชเธธเธ”เนเธ”เธข', 'Last updated by')}:</b> {selectedStaffBooking.updated_by ? selectedStaffBooking.updated_by.slice(0, 8) : '-'}</p>
                <p><b>{tr('เน€เธงเธฅเธฒ', 'Time')}:</b> {formatDateTime(selectedStaffBooking.starts_at, language)}</p>
                <p><b>{tr('เธชเธ–เธฒเธเธฐ', 'Status')}:</b> {statusLabel(selectedStaffBooking.status, language)}</p>
                {selectedStaffBooking.customer?.phone && <p><b>{tr('เนเธ—เธฃเธจเธฑเธเธ—เน', 'Phone')}:</b> {selectedStaffBooking.customer.phone}</p>}
              </div>
              {!['Cancelled', 'Completed', 'No Show'].includes(selectedStaffBooking.status) && (
                <button
                  type="button"
                  className="customer-profile-cancel"
                  onClick={() => handleStaffCancelBooking(selectedStaffBooking)}
                  disabled={bookingActionLoading}
                >
                  {tr('\u0e22\u0e01\u0e40\u0e25\u0e34\u0e01\u0e04\u0e34\u0e27\u0e19\u0e35\u0e49', 'Cancel this booking')}
                </button>
              )}
              {!isOwner && !selectedStaffBooking.handled_by && selectedStaffBooking.barber_id !== user.id && !['Cancelled', 'Completed', 'No Show', 'Expired'].includes(selectedStaffBooking.status) && (
                <button type="button" className="secondary" disabled={bookingActionLoading} onClick={async () => {
                  const saved = await handleStaffBookingUpdate(selectedStaffBooking.id, { action: 'claim' })
                  if (saved) setSelectedStaffBooking(previous => previous ? { ...previous, handled_by: user.id } : previous)
                }}>{tr('เธฃเธฑเธเธเนเธงเธเธเธดเธงเธเธตเน', 'Take this booking')}</button>
              )}
              <label>{tr('เน€เธเธฅเธตเนเธขเธเธชเธ–เธฒเธเธฐ', 'Change status')}
                <select value={selectedStaffBooking.status || 'Pending'} disabled={bookingActionLoading || ['Cancelled', 'Completed', 'No Show', 'Expired'].includes(selectedStaffBooking.status) || (isBarber && selectedStaffBooking.handled_by && selectedStaffBooking.handled_by !== user.id)} onChange={async (event) => {
                  const nextStatus = event.target.value
                  if (nextStatus === selectedStaffBooking.status) return
                  if (nextStatus === 'Cancelled') {
                    await handleStaffCancelBooking(selectedStaffBooking)
                    return
                  }
                  const saved = await handleStaffBookingUpdate(selectedStaffBooking.id, { status: nextStatus })
                  if (saved) setSelectedStaffBooking(previous => previous ? { ...previous, status: nextStatus, ...(nextStatus === 'Checked In' && !previous.handled_by ? { handled_by: user.id } : {}), ...(nextStatus === 'In Progress' && !previous.handled_by ? { handled_by: user.id } : {}), ...(nextStatus === 'Completed' ? { closed_by: user.id, closed_at: new Date().toISOString() } : {}) } : previous)
                }}>
                  {[selectedStaffBooking.status, ...(selectedStaffBooking.status === 'Pending' ? ['Confirmed', 'Checked In', 'No Show'] : selectedStaffBooking.status === 'Confirmed' ? ['Checked In', 'No Show'] : selectedStaffBooking.status === 'Checked In' ? ['In Progress', 'No Show'] : selectedStaffBooking.status === 'In Progress' ? ['Completed'] : [])].filter((status, index, all) => all.indexOf(status) === index).map(status => <option key={status} value={status} disabled={status === 'Completed' && selectedStaffBooking.payment_status !== 'Paid'}>{statusLabel(status, language)}</option>)}
                </select>
              </label>
              {isOwner ? <label>{tr('เธเธฒเธฃเธเธณเธฃเธฐเน€เธเธดเธ', 'Payment status')}
                <select value={selectedStaffBooking.payment_status || 'Unpaid'} disabled={bookingActionLoading || ['Cancelled', 'No Show'].includes(selectedStaffBooking.status)} onChange={async (event) => {
                  const nextPaymentStatus = event.target.value
                  const saved = await handleStaffBookingUpdate(selectedStaffBooking.id, { payment_status: nextPaymentStatus })
                  if (saved) setSelectedStaffBooking(previous => previous ? { ...previous, payment_status: nextPaymentStatus, ...(nextPaymentStatus === 'Paid' ? { payment_received_by: user.id, payment_received_at: new Date().toISOString() } : {}) } : previous)
                }}>
                  {['Unpaid', 'Paid', 'Refunded'].map(status => <option key={status} value={status}>{status}</option>)}
                </select>
              </label> : <div className="staff-booking-payment-action">
                <p><b>{tr('เธเธฒเธฃเธเธณเธฃเธฐเน€เธเธดเธ', 'Payment status')}:</b> {selectedStaffBooking.payment_status || 'Unpaid'}</p>
                {selectedStaffBooking.payment_status === 'Unpaid' && !['Cancelled', 'No Show', 'Expired'].includes(selectedStaffBooking.status) && <button type="button" disabled={bookingActionLoading} onClick={async () => {
                  const saved = await handleStaffBookingUpdate(selectedStaffBooking.id, { payment_status: 'Paid' })
                  if (saved) setSelectedStaffBooking(previous => previous ? { ...previous, payment_status: 'Paid', payment_received_by: user.id, payment_received_at: new Date().toISOString() } : previous)
                }}>{tr('เธฃเธฑเธเน€เธเธดเธเนเธฅเธฐเธเธฑเธเธ—เธถเธเธเธณเธฃเธฐเนเธฅเนเธง', 'Receive payment')}</button>}
                {selectedStaffBooking.payment_status === 'Submitted' && <small>{tr('เธฃเธญเธเธนเนเธเธฑเธ”เธเธฒเธฃเธซเธฃเธทเธญเน€เธเนเธฒเธเธญเธเธ•เธฃเธงเธเธชเธญเธเธซเธฅเธฑเธเธเธฒเธเธเธฒเธฃเนเธญเธ', 'Online payment is awaiting owner review.')}</small>}
              </div>}
              <div className="staff-modal-actions">
                {isOwner && <button type="button" className="customer-profile-cancel" disabled={bookingActionLoading} onClick={() => handleDeleteStaffBooking(selectedStaffBooking)}>{tr('เธฅเธเธเธดเธงเธเธตเน', 'Delete booking')}</button>}
                <button type="button" className="secondary" onClick={() => setSelectedStaffBooking(null)}>{tr('เธเธดเธ”', 'Close')}</button>
              </div>
            </section>
          </div>
        )}
        {showLogoutConfirm && user && (
          <div className="staff-logout-overlay" role="presentation" onMouseDown={(event) => {
            if (event.target === event.currentTarget) setShowLogoutConfirm(false)
          }}>
            <section className="staff-logout-dialog" role="alertdialog" aria-modal="true" aria-labelledby="staff-logout-title">
              <h2 id="staff-logout-title">{tr('เธขเธทเธเธขเธฑเธเธญเธญเธเธเธฒเธเธฃเธฐเธเธ', 'Confirm Sign Out')}</h2>
              <p>{tr('เธเธธเธ“เธ•เนเธญเธเธเธฒเธฃเธญเธญเธเธเธฒเธเธฃเธฐเธเธเนเธเนเธซเธฃเธทเธญเนเธกเน?', 'Are you sure you want to sign out?')}</p>
              <div className="staff-logout-actions">
                <button type="button" className="secondary" onClick={() => setShowLogoutConfirm(false)} disabled={loading}>{tr('เธขเธเน€เธฅเธดเธ', 'Cancel')}</button>
                <button type="button" onClick={handleLogout} disabled={loading}>{loading ? tr('เธเธณเธฅเธฑเธเธ”เธณเน€เธเธดเธเธเธฒเธฃ...', 'Please wait...') : tr('เธขเธทเธเธขเธฑเธเธญเธญเธเธเธฒเธเธฃเธฐเธเธ', 'Sign Out')}</button>
              </div>
            </section>
          </div>
        )}
        {message && <div className="auth-message" role="status">{message}</div>}
      </main>

      {showBrandSplash && <div className="mickey-splash" aria-hidden="true"><strong>FADE</strong></div>}
      <footer>FADE BARBER STUDIO ยฉ 2026</footer>
    </div>
  )
}

export default App

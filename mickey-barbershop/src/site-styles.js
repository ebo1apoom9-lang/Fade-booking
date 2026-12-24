/*
 * FADE — centralized stylesheet entry point.
 * Order: legacy foundations -> shared motion -> master system -> page refinements -> compatibility -> responsive unification.
 */

// Existing foundation and role-specific styles; retained to protect existing workflows.
import './styles.css'
import './staff-redesign.css'
import './frontend-refresh.css'
import './customer-premium.css'

// Shared interaction and master design system.
import './motion.css'
import './obsidian-lime-master.css'

// Targeted page refinements.
import './login-design.css'
import './owner-design.css'

// Last-resort compatibility overrides for legacy selectors only.
import './legacy-compat.css'
import './calendar-date-picker.css'
import './precision-glass-dashboard.css'
import './payment.css'
import './login-glass-refraction.css'
import './service-management.css'

// Final responsive layer: Desktop is the master; tablet/mobile only reflow it.
import './responsive-unification.css'

import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronDown,
  Info,
  LogOut,
  Menu,
  Moon,
  RotateCcw,
  Search,
  Sun,
  User,
  X,
} from 'lucide-react';
import PAN from '../components/ui/PAN';
import { hasPermission, ROLES } from '../constants/permissions';
import { ROUTES } from '../constants/routes';
import { useApp } from '../contexts/AppContext';
import { useAuth } from '../contexts/AuthContext';
import * as adminTemplateService from '../services/admin/adminTemplateService';
import { getPlatformSettings } from '../services/admin/platformSettingsService';
import { hasAdminPermission } from '../services/admin/staffRoleService';
import * as billingService from '../services/billingService';
import { searchClients } from '../services/clientService';
import * as leadService from '../services/crm/leadService';
import * as db from '../services/db';
import { getEriConfig, setEriConfig } from '../services/eri/eriClient';
import * as notificationService from '../services/notificationService';
import { resetDemoData } from '../services/seed';
import * as authService from '../services/authService';
import * as ticketService from '../services/support/ticketService';
import * as clock from '../utils/clock';

/**
 * Shared Ledger-themed portal shell for Filer and Super Admin portals.
 */
export default function PortalShell({
  portalName,
  homeRoute,
  navGroups = [],
  switchPortal = { label: 'Switch Portal', to: '/' },
}) {
  const navigate = useNavigate();
  const { assessmentYear, setAssessmentYear, assessmentYears, theme, toggleTheme } = useApp();
  const { session, tenant, logout, logoutAllDevices, resetDemo, refreshSession } = useAuth();
  const isAdminPortal = session?.portal === 'admin' || portalName?.toLowerCase().includes('admin');
  const subState = !isAdminPortal && tenant ? billingService.getSubscriptionState(tenant) : null;
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [bellOpen, setBellOpen] = useState(false);
  const [bellTick, setBellTick] = useState(0);
  const [eriCfg, setEriCfgState] = useState(() => getEriConfig());

  const unreadCount = session?.portal === 'filer' ? notificationService.getUnreadCount() : 0;
  const recentNotifications =
    session?.portal === 'filer' && bellOpen ? notificationService.list().slice(0, 10) : [];
  void bellTick;
  const canUseDemoControls =
    session?.role === ROLES.OWNER || session?.role === ROLES.SUPER_ADMIN;

  const updateEriCfg = (patch) => {
    setEriCfgState(setEriConfig(patch));
  };

  const [searchQuery, setSearchQuery] = useState('');
  const [searchResults, setSearchResults] = useState([]);
  const [searchOpen, setSearchOpen] = useState(false);
  const searchInputRef = useRef(null);

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key !== '/') return;
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select') return;
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const handleSearchChange = (e) => {
    const val = e.target.value;
    setSearchQuery(val);
    if (session?.portal === 'filer' && val.trim()) {
      setSearchResults(searchClients(val));
      setSearchOpen(true);
    } else {
      setSearchResults([]);
      setSearchOpen(false);
    }
  };

  const handleSelectClient = (clientId) => {
    setSearchQuery('');
    setSearchResults([]);
    setSearchOpen(false);
    navigate(`/filer/clients/${clientId}`);
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && searchResults.length > 0) {
      e.preventDefault();
      handleSelectClient(searchResults[0].id);
    } else if (e.key === 'Escape') {
      setSearchOpen(false);
    }
  };

  const visibleGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => {
        if (item.adminModule) {
          return hasAdminPermission(session, item.adminModule, 'View');
        }
        if (item.permission) {
          return hasPermission(session, item.permission, tenant?.settings);
        }
        return true;
      }),
    }))
    .filter((group) => group.items.length > 0);

  const handleLogout = () => {
    const loginTarget = session?.portal === 'admin' ? ROUTES.ADMIN.LOGIN : ROUTES.FILER.LOGIN;
    setUserMenuOpen(false);
    logout();
    navigate(loginTarget, { replace: true });
  };

  const handleLogoutAll = () => {
    const loginTarget = session?.portal === 'admin' ? ROUTES.ADMIN.LOGIN : ROUTES.FILER.LOGIN;
    setUserMenuOpen(false);
    logoutAllDevices();
    navigate(loginTarget, { replace: true });
  };

  const handleResetDemo = () => {
    setUserMenuOpen(false);
    resetDemo();
    navigate(ROUTES.FILER.LOGIN, { replace: true });
  };

  const renderSidebarContent = () => (
    <div className="flex h-full flex-col bg-sidebar text-inverse">
      <div className="flex h-14 items-center justify-between border-b border-white/10 px-4">
        <Link to={homeRoute} className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-primary text-sm font-bold text-inverse">
            F
          </div>
          <div className="leading-tight">
            <span className="block text-sm font-semibold tracking-tight text-inverse">
              Finxora
            </span>
            <span className="block text-[11px] font-medium text-accent">{portalName}</span>
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded p-1 text-muted hover:text-inverse lg:hidden cursor-pointer"
          aria-label="Close navigation"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label={portalName}>
        {visibleGroups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-2.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
              {group.label}
            </p>
            <ul className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      onClick={() => setSidebarOpen(false)}
                      className={({ isActive }) =>
                        `flex items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors ${
                          isActive
                            ? 'bg-primary text-inverse'
                            : 'text-inverse/80 hover:bg-white/8 hover:text-inverse'
                        }`
                      }
                    >
                      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>{item.label}</span>
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/10 p-3">
        <Link
          to={switchPortal.to}
          className="flex items-center justify-between rounded-md px-3 py-2 text-xs font-medium text-muted transition-colors hover:bg-white/8 hover:text-inverse"
        >
          <span>{switchPortal.label}</span>
          <span>→</span>
        </Link>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-bg text-text">
      <aside className="hidden w-60 shrink-0 border-r border-border lg:block">
        <div className="sticky top-0 h-screen">{renderSidebarContent()}</div>
      </aside>

      {sidebarOpen && (
        <div className="fixed inset-0 z-40 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-50 w-64 max-w-[80vw]">{renderSidebarContent()}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between gap-3 border-b border-border bg-surface px-4 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
              className="rounded-md p-1.5 text-muted hover:bg-primary-soft hover:text-text lg:hidden cursor-pointer"
            >
              <Menu className="h-5 w-5" />
            </button>

            {/* Global Client Search */}
            <div className="relative hidden w-full max-w-xs sm:block md:max-w-sm">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
                aria-hidden="true"
              />
              <input
                ref={searchInputRef}
                type="search"
                value={searchQuery}
                onChange={handleSearchChange}
                onKeyDown={handleSearchKeyDown}
                onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
                placeholder="Search clients or PAN... (Press /)"
                aria-label="Global search"
                className="h-8.5 w-full rounded-md border border-border bg-bg pl-9 pr-3 text-xs text-text placeholder:text-muted focus:border-primary focus:outline-none"
              />
              {searchOpen && (
                <div className="absolute left-0 right-0 mt-1 rounded-md border border-border bg-surface py-1 shadow-[var(--shadow-md)] z-30">
                  {searchResults.length === 0 ? (
                    <p className="px-3 py-2 text-xs text-muted">No matching clients found.</p>
                  ) : (
                    searchResults.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onMouseDown={() => handleSelectClient(c.id)}
                        className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-primary-soft cursor-pointer"
                      >
                        <div>
                          <p className="font-medium text-text">{c.name}</p>
                          <p className="text-[11px] text-muted">{c.status}</p>
                        </div>
                        <PAN value={c.pan} />
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <select
              aria-label="Assessment Year"
              value={assessmentYear}
              onChange={(e) => setAssessmentYear(e.target.value)}
              className="h-8.5 rounded-md border border-border bg-bg px-2.5 font-mono text-xs font-medium text-text focus:border-primary focus:outline-none cursor-pointer"
            >
              {assessmentYears.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>

            {/* Notification Bell */}
            {session?.portal === 'filer' && (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    setBellOpen((p) => !p);
                    setBellTick((t) => t + 1);
                  }}
                  aria-label="Notifications"
                  className="relative flex h-8.5 w-8.5 items-center justify-center rounded-md border border-border bg-bg text-muted transition-colors hover:bg-primary-soft hover:text-text cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 font-mono text-[10px] font-bold text-[#FFFDF8]">
                      {unreadCount > 9 ? '9+' : unreadCount}
                    </span>
                  )}
                </button>

                {bellOpen && (
                  <div className="absolute right-0 mt-1.5 w-80 rounded-md border border-border bg-surface shadow-[var(--shadow-md)] z-30">
                    <div className="flex items-center justify-between border-b border-border px-3 py-2 text-xs">
                      <span className="font-semibold text-text">Notifications</span>
                      <button
                        type="button"
                        onClick={() => {
                          notificationService.markAllRead();
                          setBellTick((t) => t + 1);
                        }}
                        className="text-primary hover:underline cursor-pointer"
                      >
                        Mark all read
                      </button>
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-border">
                      {recentNotifications.length === 0 ? (
                        <p className="p-4 text-center text-xs text-muted">No notifications</p>
                      ) : (
                        recentNotifications.map((n) => {
                          const TypeIcon =
                            n.type === 'success'
                              ? CheckCircle2
                              : n.type === 'warning' || n.type === 'danger'
                                ? AlertTriangle
                                : Info;
                          return (
                            <Link
                              key={n.id}
                              to={n.link || ROUTES.FILER.NOTIFICATIONS}
                              onClick={() => {
                                notificationService.markRead(n.id);
                                setBellOpen(false);
                              }}
                              className={`flex items-start gap-2.5 px-3 py-2.5 text-xs hover:bg-primary-soft/50 ${
                                n.read ? '' : 'bg-primary-soft/20'
                              }`}
                            >
                              <TypeIcon className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
                              <div className="min-w-0 flex-1">
                                <p className="font-medium text-text truncate">{n.title}</p>
                                <p className="text-[11px] text-muted truncate">{n.message}</p>
                              </div>
                            </Link>
                          );
                        })
                      )}
                    </div>
                    <Link
                      to={ROUTES.FILER.NOTIFICATIONS}
                      onClick={() => setBellOpen(false)}
                      className="block border-t border-border px-3 py-2 text-center text-xs font-medium text-primary hover:bg-primary-soft/40"
                    >
                      View all notifications
                    </Link>
                  </div>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="flex h-8.5 w-8.5 items-center justify-center rounded-md border border-border bg-bg text-muted transition-colors hover:bg-primary-soft hover:text-text cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="relative">
              <button
                type="button"
                onClick={() => setUserMenuOpen((prev) => !prev)}
                className="flex items-center gap-2 rounded-md border border-border bg-bg px-2.5 py-1.5 text-xs font-medium text-text hover:bg-primary-soft/60 cursor-pointer"
              >
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-inverse">
                  <User className="h-3 w-3" />
                </span>
                <span className="hidden sm:inline">{session?.name || 'Guest'}</span>
                <ChevronDown className="h-3.5 w-3.5 text-muted" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-1.5 w-56 rounded-md border border-border bg-surface py-1 shadow-[var(--shadow-md)] z-30">
                  <div className="border-b border-border px-3 py-2">
                    <p className="text-xs font-semibold text-text">{session?.name}</p>
                    <p className="text-[11px] text-muted">
                      {session?.role} • {session?.firmName}
                    </p>
                  </div>
                  <Link
                    to="/design-system"
                    onClick={() => setUserMenuOpen(false)}
                    className="block px-3 py-1.5 text-xs text-text hover:bg-primary-soft"
                  >
                    Design System Preview
                  </Link>
                  {canUseDemoControls && (
                    <div className="border-y border-border px-3 py-2 space-y-2 bg-bg/50">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                        ERI Demo Controls
                      </p>
                      <div className="flex items-center justify-between gap-2 text-[11px]">
                        <span>Failure Rate</span>
                        <select
                          value={String(eriCfg.failureRate)}
                          onChange={(e) => updateEriCfg({ failureRate: Number(e.target.value) })}
                          className="rounded border border-border bg-surface px-1.5 py-0.5 text-[11px]"
                        >
                          <option value="0">0%</option>
                          <option value="0.1">10%</option>
                          <option value="0.5">50%</option>
                        </select>
                      </div>
                      <label className="flex items-center justify-between text-[11px] cursor-pointer">
                        <span>Portal Down</span>
                        <input
                          type="checkbox"
                          checked={Boolean(eriCfg.portalDown)}
                          onChange={(e) => updateEriCfg({ portalDown: e.target.checked })}
                          className="accent-primary"
                        />
                      </label>
                      <label className="flex items-center justify-between text-[11px] cursor-pointer">
                        <span>Fast-Forward CPC</span>
                        <input
                          type="checkbox"
                          checked={Boolean(eriCfg.fastForward)}
                          onChange={(e) => updateEriCfg({ fastForward: e.target.checked })}
                          className="accent-primary"
                        />
                      </label>
                      {session?.portal === 'filer' && (
                        <>
                          <div className="flex items-center justify-between gap-2 text-[11px] pt-1 border-t border-border">
                            <span>Sub Expiry (days)</span>
                            <select
                              value=""
                              onChange={(e) => {
                                if (!e.target.value) return;
                                billingService.setTenantExpiryDaysFromNow(Number(e.target.value));
                                billingService.runSubscriptionReminders();
                                refreshSession();
                              }}
                              className="rounded border border-border bg-surface px-1 py-0.5 text-[11px]"
                            >
                              <option value="">Set...</option>
                              {[30, 7, 1, 0, -3, -10].map((d) => (
                                <option key={d} value={d}>
                                  {d}d
                                </option>
                              ))}
                            </select>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              billingService.triggerAutoRenew(false);
                              refreshSession();
                              setUserMenuOpen(false);
                            }}
                            className="w-full rounded border border-border bg-surface px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary-soft cursor-pointer"
                          >
                            Trigger auto-renew now
                          </button>
                        </>
                      )}
                      <div className="space-y-1.5 border-t border-border pt-1.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-muted">
                          Demo Clock
                        </p>
                        <div className="grid grid-cols-4 gap-1 text-[10px]">
                          {[
                            { label: '+1h', fn: () => clock.advanceClockHours(1) },
                            { label: '+4h', fn: () => clock.advanceClockHours(4) },
                            { label: '+1d', fn: () => clock.advanceClockDays(1) },
                            { label: 'Reset', fn: () => clock.resetClock() },
                          ].map((btn) => (
                            <button
                              key={btn.label}
                              type="button"
                              onClick={() => {
                                btn.fn();
                                ticketService.evaluateTicketSlasAndAutoClose();
                                refreshSession();
                              }}
                              className="rounded border border-border bg-surface py-0.5 font-mono hover:bg-primary-soft cursor-pointer"
                            >
                              {btn.label}
                            </button>
                          ))}
                        </div>
                        {session?.portal === 'admin' && (
                          <div className="grid grid-cols-2 gap-1 pt-1 text-[10px]">
                            <button
                              type="button"
                              onClick={async () => {
                                await ticketService.simulateInboundTicket('Email');
                                refreshSession();
                              }}
                              className="rounded border border-border bg-surface py-0.5 hover:bg-primary-soft cursor-pointer"
                            >
                              Sim Email Tkt
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await ticketService.simulateInboundTicket('WhatsApp');
                                refreshSession();
                              }}
                              className="rounded border border-border bg-surface py-0.5 hover:bg-primary-soft cursor-pointer"
                            >
                              Sim WA Tkt
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                leadService.simulateInboundLead('WhatsApp');
                                refreshSession();
                              }}
                              className="rounded border border-border bg-surface py-0.5 hover:bg-primary-soft cursor-pointer"
                            >
                              Sim WA Lead
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                leadService.simulateInboundLead('Email');
                                refreshSession();
                              }}
                              className="rounded border border-border bg-surface py-0.5 hover:bg-primary-soft cursor-pointer"
                            >
                              Sim Email Lead
                            </button>
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const currentUserId = session?.userId;
                          await resetDemoData();
                          clock.resetClock();
                          setEriConfig({ failureRate: 0, portalDown: false, fastForward: false });
                          db.set('announcement_dismissals', {});
                          setEriCfg(getEriConfig());
                          if (currentUserId) {
                            authService.quickDemoLogin(currentUserId);
                          }
                          refreshSession();
                          setUserMenuOpen(false);
                        }}
                        className="w-full rounded bg-primary px-2 py-1 text-[11px] font-semibold text-inverse hover:bg-primary-hover cursor-pointer"
                      >
                        Prepare for demo
                      </button>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-text hover:bg-primary-soft cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5 text-muted" />
                    <span>Reset demo data</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogoutAll}
                    className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-warning hover:bg-primary-soft cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Log out of all devices</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex w-full items-center gap-2 border-t border-border px-3 py-1.5 text-left text-xs text-danger hover:bg-primary-soft cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Platform Maintenance & Targeted Announcements (Filer Portal) */}
        {!isAdminPortal && getPlatformSettings().maintenanceEnabled && (
          <div className="flex items-center justify-between border-b border-warning/40 bg-warning/15 px-4 py-1.5 text-xs text-warning sm:px-6">
            <span>
              <strong>Maintenance:</strong> {getPlatformSettings().maintenanceText}
            </span>
          </div>
        )}
        {!isAdminPortal &&
          adminTemplateService
            .getActiveAnnouncementsForFiler(tenant, session?.userId)
            .map((ann) => (
              <div
                key={ann.id}
                className={`flex items-center justify-between border-b px-4 py-1.5 text-xs sm:px-6 ${
                  ann.severity === 'danger'
                    ? 'border-danger/30 bg-danger/10 text-danger'
                    : ann.severity === 'warning'
                      ? 'border-warning/30 bg-warning/10 text-warning'
                      : 'border-info/30 bg-info/10 text-info'
                }`}
              >
                <span>
                  <strong>{ann.title}:</strong> {ann.message}
                </span>
                {ann.dismissible && (
                  <button
                    type="button"
                    onClick={() => {
                      adminTemplateService.dismissAnnouncement(ann.id, session?.userId);
                      refreshSession();
                    }}
                    className="ml-3 rounded p-0.5 hover:bg-black/10 cursor-pointer"
                    aria-label="Dismiss announcement"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            ))}

        {/* Subscription / Trial / Grace / Read-Only / Closed Banners */}
        {subState?.mode === 'ClosedReadOnly' && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-danger bg-danger px-4 py-1.5 text-xs text-inverse sm:px-6">
            <span>
              <strong>Account Closed (Read-Only):</strong> {subState.daysLeft} day
              {subState.daysLeft === 1 ? '' : 's'} left to export your firm data before login is blocked.
            </span>
            <button
              type="button"
              onClick={async () => {
                const res = await billingService.exportAllTenantDataZip();
                const url = URL.createObjectURL(res.blob);
                const a = document.createElement('a');
                a.href = url;
                a.download = res.filename;
                a.click();
                URL.revokeObjectURL(url);
              }}
              className="rounded bg-inverse px-2.5 py-0.5 font-semibold text-danger hover:opacity-90 cursor-pointer"
            >
              Export All Data (ZIP)
            </button>
          </div>
        )}
        {subState?.mode === 'Trial' && (
          <div className="flex items-center justify-between border-b border-primary/25 bg-primary-soft px-4 py-1.5 text-xs text-primary sm:px-6">
            <span>
              <strong>Trial</strong> – {subState.daysLeft} day{subState.daysLeft === 1 ? '' : 's'} left
            </span>
            <Link to={ROUTES.FILER.BILLING} className="font-semibold underline">
              Upgrade
            </Link>
          </div>
        )}
        {subState?.mode === 'Grace' && (
          <div className="flex items-center justify-between border-b border-danger/30 bg-danger/12 px-4 py-1.5 text-xs text-danger sm:px-6">
            <span>
              <strong>Subscription Expired (Grace Period):</strong> {subState.graceDaysLeft} days left before read-only mode.
            </span>
            <Link to={ROUTES.FILER.BILLING} className="font-semibold underline">
              Renew now
            </Link>
          </div>
        )}
        {subState?.mode === 'ReadOnly' && (
          <div className="flex items-center justify-between border-b border-danger bg-danger px-4 py-1.5 text-xs text-inverse sm:px-6">
            <span>
              <strong>Read-Only Mode:</strong> Subscription expired. Editing, filing, and uploads are disabled.
            </span>
            <Link to={ROUTES.FILER.BILLING} className="font-semibold underline">
              Renew to continue
            </Link>
          </div>
        )}

        <main className="flex-1 p-4 sm:p-6">
          <div className="mx-auto max-w-7xl">
            <Outlet />
          </div>
        </main>

        <footer className="border-t border-border bg-surface px-4 py-2.5 text-center text-[11px] text-muted sm:px-6">
          Finxora demo – sample data, not connected to the Income Tax Department
        </footer>
      </div>
    </div>
  );
}

import { lazy, Suspense } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import ModulePlaceholder from '../components/common/ModulePlaceholder';
import NotFoundPage from '../components/common/NotFoundPage';
import RouteGuard from '../components/common/RouteGuard';
import { RouteLoader, withSuspense } from '../components/common/RouteLoader';
import { ROUTES } from '../constants/routes';
import AdminLayout from '../layouts/admin/AdminLayout';
import FilerLayout from '../layouts/filer/FilerLayout';

const DesignSystemPreview = lazy(() => import('../components/common/DesignSystemPreview'));
const AdminApprovalsPage = lazy(() => import('../features/admin/approvals/AdminApprovalsPage'));
const AdminAuditLogPage = lazy(() => import('../features/admin/audit/AdminAuditLogPage'));
const AdminLoginPage = lazy(() => import('../features/admin/auth/AdminLoginPage'));
const AdminSubscriptionsPaymentsPage = lazy(() => import('../features/admin/billing/AdminSubscriptionsPaymentsPage'));
const AdminDashboardPage = lazy(() => import('../features/admin/dashboard/AdminDashboardPage'));
const EriMonitorPage = lazy(() => import('../features/admin/eri/EriMonitorPage'));
const AdminFilerDetailPage = lazy(() => import('../features/admin/filers/AdminFilerDetailPage'));
const AdminFilersPage = lazy(() => import('../features/admin/filers/AdminFilersPage'));
const AdminLeadDetailPage = lazy(() => import('../features/admin/leads/AdminLeadDetailPage'));
const AdminLeadReportsPage = lazy(() => import('../features/admin/leads/AdminLeadReportsPage'));
const AdminLeadSettingsPage = lazy(() => import('../features/admin/leads/AdminLeadSettingsPage'));
const AdminLeadTargetsPage = lazy(() => import('../features/admin/leads/AdminLeadTargetsPage'));
const AdminLeadsPage = lazy(() => import('../features/admin/leads/AdminLeadsPage'));
const AdminPlansPage = lazy(() => import('../features/admin/plans/AdminPlansPage'));
const AdminRolesPage = lazy(() => import('../features/admin/roles/AdminRolesPage'));
const AdminSettingsPage = lazy(() => import('../features/admin/settings/AdminSettingsPage'));
const AdminStaffPage = lazy(() => import('../features/admin/staff/AdminStaffPage'));
const AdminTaxConfigPage = lazy(() => import('../features/admin/tax/AdminTaxConfigPage'));
const AdminTicketDetailPage = lazy(() => import('../features/admin/tickets/AdminTicketDetailPage'));
const AdminTicketReportsPage = lazy(() => import('../features/admin/tickets/AdminTicketReportsPage'));
const AdminTicketSettingsPage = lazy(() => import('../features/admin/tickets/AdminTicketSettingsPage'));
const AdminTicketsPage = lazy(() => import('../features/admin/tickets/AdminTicketsPage'));
const AdminAnnouncementsPage = lazy(() => import('../features/admin/templates/AdminAnnouncementsPage'));
const AdminTemplatesPage = lazy(() => import('../features/admin/templates/AdminTemplatesPage'));
const FilerLoginPage = lazy(() => import('../features/filer/auth/FilerLoginPage'));
const FilerSignupPage = lazy(() => import('../features/filer/auth/FilerSignupPage'));
const ForgotPasswordPage = lazy(() => import('../features/filer/auth/ForgotPasswordPage'));
const ClientProfilePage = lazy(() => import('../features/filer/clients/ClientProfilePage'));
const ClientsPage = lazy(() => import('../features/filer/clients/ClientsPage'));
const BillingPage = lazy(() => import('../features/filer/billing/BillingPage'));
const FilerDashboardPage = lazy(() => import('../features/filer/dashboard/FilerDashboardPage'));
const DocumentsPage = lazy(() => import('../features/filer/documents/DocumentsPage'));
const NoticeDetailPage = lazy(() => import('../features/filer/notices/NoticeDetailPage'));
const NoticesPage = lazy(() => import('../features/filer/notices/NoticesPage'));
const NotificationPreferencesPage = lazy(() => import('../features/filer/notifications/NotificationPreferencesPage'));
const NotificationsPage = lazy(() => import('../features/filer/notifications/NotificationsPage'));
const ReportsPage = lazy(() => import('../features/filer/reports/ReportsPage'));
const FilingQueuePage = lazy(() => import('../features/filer/returns/FilingQueuePage'));
const ReturnsPage = lazy(() => import('../features/filer/returns/ReturnsPage'));
const ReturnWizardPage = lazy(() => import('../features/filer/returns/ReturnWizardPage'));
const ActivityLogPage = lazy(() => import('../features/filer/settings/ActivityLogPage'));
const MessagingLogPage = lazy(() => import('../features/filer/settings/MessagingLogPage'));
const FilerHelpPage = lazy(() => import('../features/filer/support/FilerHelpPage'));
const FilerSupportPage = lazy(() => import('../features/filer/support/FilerSupportPage'));
const FilerTicketDetailPage = lazy(() => import('../features/filer/support/FilerTicketDetailPage'));
const TasksPage = lazy(() => import('../features/filer/tasks/TasksPage'));
const PublicLeadCapturePage = lazy(() => import('../features/public/PublicLeadCapturePage'));
const TaxCalculatorPage = lazy(() => import('../features/filer/tax/TaxCalculatorPage'));
const TeamPage = lazy(() => import('../features/filer/team/TeamPage'));

const filerPlaceholderRoutes = [
  { path: 'income', title: 'Income' },
  { path: 'itr-preparation', title: 'ITR Preparation' },
  { path: 'settings', title: 'Filer Settings' },
];

const adminPlaceholderRoutes = [
  { path: 'revenue', title: 'Revenue', adminModule: 'Reports' },
  { path: 'api-monitoring', title: 'API Monitoring', adminModule: 'ERI Monitor' },
];

export const routesConfig = [
  {
    path: ROUTES.ROOT,
    element: <Navigate to={ROUTES.FILER.LOGIN} replace />,
  },
  // Public Auth & Lead Capture Routes
  { path: ROUTES.FILER.LOGIN, element: withSuspense(<FilerLoginPage />) },
  { path: ROUTES.FILER.REGISTER, element: withSuspense(<FilerSignupPage />) },
  { path: ROUTES.FILER.FORGOT_PASSWORD, element: withSuspense(<ForgotPasswordPage />) },
  { path: ROUTES.ADMIN.LOGIN, element: withSuspense(<AdminLoginPage />) },
  { path: ROUTES.REQUEST_DEMO, element: withSuspense(<PublicLeadCapturePage mode="demo" />) },
  { path: ROUTES.CONTACT, element: withSuspense(<PublicLeadCapturePage mode="contact" />) },

  // Protected Filer Portal
  {
    path: ROUTES.FILER.BASE,
    element: (
      <RouteGuard portal="filer">
        <Suspense fallback={<RouteLoader />}>
          <FilerLayout />
        </Suspense>
      </RouteGuard>
    ),
    children: [
      {
        index: true,
        element: <Navigate to={ROUTES.FILER.DASHBOARD} replace />,
      },
      {
        path: 'dashboard',
        element: <FilerDashboardPage />,
      },
      {
        path: 'reports',
        element: <ReportsPage />,
      },
      {
        path: 'notifications',
        element: <NotificationsPage />,
      },
      {
        path: 'settings/notifications',
        element: <NotificationPreferencesPage />,
      },
      {
        path: 'settings/messages',
        element: <MessagingLogPage />,
      },
      {
        path: 'clients',
        element: <ClientsPage />,
      },
      {
        path: 'clients/:id',
        element: <ClientProfilePage />,
      },
      {
        path: 'returns',
        element: <ReturnsPage />,
      },
      {
        path: 'returns/:id',
        element: <ReturnWizardPage />,
      },
      {
        path: 'filing-queue',
        element: <FilingQueuePage />,
      },
      {
        path: 'notices',
        element: <NoticesPage />,
      },
      {
        path: 'notices/:id',
        element: <NoticeDetailPage />,
      },
      {
        path: 'documents',
        element: <DocumentsPage />,
      },
      {
        path: 'tasks',
        element: <TasksPage />,
      },
      {
        path: 'billing',
        element: (
          <RouteGuard portal="filer" permission="billing.manage">
            <BillingPage />
          </RouteGuard>
        ),
      },
      {
        path: 'subscription',
        element: (
          <RouteGuard portal="filer" permission="billing.manage">
            <BillingPage />
          </RouteGuard>
        ),
      },
      {
        path: 'tax-computation',
        element: <TaxCalculatorPage />,
      },
      {
        path: 'help',
        element: <FilerHelpPage />,
      },
      {
        path: 'support',
        element: <FilerSupportPage />,
      },
      {
        path: 'support/:id',
        element: <FilerTicketDetailPage />,
      },
      {
        path: 'settings/team',
        element: (
          <RouteGuard portal="filer" permission="team.manage">
            <TeamPage />
          </RouteGuard>
        ),
      },
      {
        path: 'settings/activity-log',
        element: (
          <RouteGuard portal="filer" permission="audit.view">
            <ActivityLogPage />
          </RouteGuard>
        ),
      },
      ...filerPlaceholderRoutes.map(({ path, title, permission }) => ({
        path,
        element: permission ? (
          <RouteGuard portal="filer" permission={permission}>
            <ModulePlaceholder title={title} portal="Filer Portal" />
          </RouteGuard>
        ) : (
          <ModulePlaceholder title={title} portal="Filer Portal" />
        ),
      })),
      {
        path: '*',
        element: <NotFoundPage portal="Filer Portal" />,
      },
    ],
  },

  // Protected Admin Portal
  {
    path: ROUTES.ADMIN.BASE,
    element: (
      <RouteGuard portal="admin">
        <Suspense fallback={<RouteLoader />}>
          <AdminLayout />
        </Suspense>
      </RouteGuard>
    ),
    children: [
      {
        index: true,
        element: <Navigate to={ROUTES.ADMIN.DASHBOARD} replace />,
      },
      {
        path: 'dashboard',
        element: (
          <RouteGuard portal="admin" adminModule="Dashboard">
            <AdminDashboardPage />
          </RouteGuard>
        ),
      },
      {
        path: 'filers',
        element: (
          <RouteGuard portal="admin" adminModule="Filer Accounts">
            <AdminFilersPage />
          </RouteGuard>
        ),
      },
      {
        path: 'filers/:id',
        element: (
          <RouteGuard portal="admin" adminModule="Filer Accounts">
            <AdminFilerDetailPage />
          </RouteGuard>
        ),
      },
      {
        path: 'plans',
        element: (
          <RouteGuard portal="admin" adminModule="Plans & Pricing">
            <AdminPlansPage />
          </RouteGuard>
        ),
      },
      {
        path: 'subscriptions',
        element: (
          <RouteGuard portal="admin" adminModule="Subscriptions & Payments">
            <AdminSubscriptionsPaymentsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'payments',
        element: (
          <RouteGuard portal="admin" adminModule="Subscriptions & Payments">
            <AdminSubscriptionsPaymentsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'staff',
        element: (
          <RouteGuard portal="admin" adminModule="Staff Users">
            <AdminStaffPage />
          </RouteGuard>
        ),
      },
      {
        path: 'roles-permissions',
        element: (
          <RouteGuard portal="admin" adminModule="Roles">
            <AdminRolesPage />
          </RouteGuard>
        ),
      },
      {
        path: 'approvals',
        element: (
          <RouteGuard portal="admin" adminModule="Dashboard">
            <AdminApprovalsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'eri-monitor',
        element: (
          <RouteGuard portal="admin" adminModule="ERI Monitor">
            <EriMonitorPage />
          </RouteGuard>
        ),
      },
      {
        path: 'tickets',
        element: (
          <RouteGuard portal="admin" adminModule="Tickets">
            <AdminTicketsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'tickets/settings',
        element: (
          <RouteGuard portal="admin" adminModule="Tickets">
            <AdminTicketSettingsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'tickets/reports',
        element: (
          <RouteGuard portal="admin" adminModule="Tickets">
            <AdminTicketReportsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'tickets/:id',
        element: (
          <RouteGuard portal="admin" adminModule="Tickets">
            <AdminTicketDetailPage />
          </RouteGuard>
        ),
      },
      {
        path: 'support',
        element: (
          <RouteGuard portal="admin" adminModule="Tickets">
            <AdminTicketsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'leads',
        element: (
          <RouteGuard portal="admin" adminModule="Leads">
            <AdminLeadsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'leads/settings',
        element: (
          <RouteGuard portal="admin" adminModule="Leads">
            <AdminLeadSettingsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'leads/targets',
        element: (
          <RouteGuard portal="admin" adminModule="Leads">
            <AdminLeadTargetsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'leads/reports',
        element: (
          <RouteGuard portal="admin" adminModule="Leads">
            <AdminLeadReportsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'leads/:id',
        element: (
          <RouteGuard portal="admin" adminModule="Leads">
            <AdminLeadDetailPage />
          </RouteGuard>
        ),
      },
      {
        path: 'crm',
        element: (
          <RouteGuard portal="admin" adminModule="Leads">
            <AdminLeadsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'templates',
        element: (
          <RouteGuard portal="admin" adminModule="Templates & Announcements">
            <AdminTemplatesPage />
          </RouteGuard>
        ),
      },
      {
        path: 'announcements',
        element: (
          <RouteGuard portal="admin" adminModule="Templates & Announcements">
            <AdminAnnouncementsPage />
          </RouteGuard>
        ),
      },
      {
        path: 'tax-configuration',
        element: (
          <RouteGuard portal="admin" adminModule="Tax Configuration">
            <AdminTaxConfigPage />
          </RouteGuard>
        ),
      },
      {
        path: 'tax-config',
        element: (
          <RouteGuard portal="admin" adminModule="Tax Configuration">
            <AdminTaxConfigPage />
          </RouteGuard>
        ),
      },
      {
        path: 'audit-logs',
        element: (
          <RouteGuard portal="admin" adminModule="Audit Log">
            <AdminAuditLogPage />
          </RouteGuard>
        ),
      },
      {
        path: 'audit-log',
        element: (
          <RouteGuard portal="admin" adminModule="Audit Log">
            <AdminAuditLogPage />
          </RouteGuard>
        ),
      },
      {
        path: 'settings',
        element: (
          <RouteGuard portal="admin" adminModule="Settings">
            <AdminSettingsPage />
          </RouteGuard>
        ),
      },
      ...adminPlaceholderRoutes.map(({ path, title, adminModule }) => ({
        path,
        element: (
          <RouteGuard portal="admin" adminModule={adminModule}>
            <ModulePlaceholder title={title} portal="Admin Portal" />
          </RouteGuard>
        ),
      })),
      {
        path: '*',
        element: <NotFoundPage portal="Admin Portal" />,
      },
    ],
  },

  {
    path: '/design-system',
    element: withSuspense(<DesignSystemPreview />),
  },
  {
    path: '*',
    element: <NotFoundPage portal="Finxora" />,
  },
];

export const router = createBrowserRouter(routesConfig);

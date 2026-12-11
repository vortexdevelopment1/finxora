import {
  Building2,
  Calculator,
  CheckSquare,
  CreditCard,
  FileText,
  History,
  Layers,
  LayoutDashboard,
  LifeBuoy,
  Megaphone,
  Settings,
  ShieldCheck,
  UserCog,
  UserPlus,
} from 'lucide-react';
import PortalShell from '../PortalShell';
import { ROUTES } from '../../constants/routes';

const ADMIN_NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { label: 'Dashboard', to: ROUTES.ADMIN.DASHBOARD, icon: LayoutDashboard, adminModule: 'Dashboard' },
      { label: 'Approvals', to: ROUTES.ADMIN.APPROVALS, icon: CheckSquare, adminModule: 'Dashboard' },
    ],
  },
  {
    label: 'Tenants & Plans',
    items: [
      { label: 'Filer Accounts', to: ROUTES.ADMIN.FILERS, icon: Building2, adminModule: 'Filer Accounts' },
      { label: 'Plans & Coupons', to: ROUTES.ADMIN.PLANS, icon: Layers, adminModule: 'Plans & Pricing' },
      { label: 'Subscriptions', to: ROUTES.ADMIN.SUBSCRIPTIONS, icon: CreditCard, adminModule: 'Subscriptions & Payments' },
    ],
  },
  {
    label: 'Operations',
    items: [
      { label: 'Staff Users', to: ROUTES.ADMIN.STAFF, icon: UserCog, adminModule: 'Staff Users' },
      { label: 'Roles', to: ROUTES.ADMIN.ROLES_PERMISSIONS, icon: ShieldCheck, adminModule: 'Roles' },
      { label: 'Tickets', to: ROUTES.ADMIN.TICKETS, icon: LifeBuoy, adminModule: 'Tickets' },
      { label: 'Leads', to: ROUTES.ADMIN.LEADS, icon: UserPlus, adminModule: 'Leads' },
    ],
  },
  {
    label: 'Platform',
    items: [
      { label: 'Tax Config', to: ROUTES.ADMIN.TAX_CONFIGURATION, icon: Calculator, adminModule: 'Tax Configuration' },
      { label: 'ERI Monitor', to: ROUTES.ADMIN.ERI_MONITOR, icon: ShieldCheck, adminModule: 'ERI Monitor' },
      { label: 'Templates', to: ROUTES.ADMIN.TEMPLATES, icon: FileText, adminModule: 'Templates & Announcements' },
      { label: 'Announcements', to: ROUTES.ADMIN.ANNOUNCEMENTS, icon: Megaphone, adminModule: 'Templates & Announcements' },
      { label: 'Audit Log', to: ROUTES.ADMIN.AUDIT_LOGS, icon: History, adminModule: 'Audit Log' },
      { label: 'Settings', to: ROUTES.ADMIN.SETTINGS, icon: Settings, adminModule: 'Settings' },
    ],
  },
];

export default function AdminLayout() {
  return (
    <PortalShell
      portalName="Super Admin"
      homeRoute={ROUTES.ADMIN.DASHBOARD}
      navGroups={ADMIN_NAV_GROUPS}
      switchPortal={{ label: 'Filer Portal', to: ROUTES.FILER.LOGIN }}
    />
  );
}

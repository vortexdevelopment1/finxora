import {
  Activity,
  BarChart3,
  Bell,
  BellRing,
  Calculator,
  CheckSquare,
  CreditCard,
  FileSpreadsheet,
  FolderOpen,
  HelpCircle,
  LayoutDashboard,
  LifeBuoy,
  Mail,
  Settings,
  Users,
  UsersRound,
} from 'lucide-react';
import PortalShell from '../PortalShell';
import { ROUTES } from '../../constants/routes';

const FILER_NAV_GROUPS = [
  {
    label: 'Workspace',
    items: [
      { label: 'Dashboard', to: ROUTES.FILER.DASHBOARD, icon: LayoutDashboard },
      { label: 'Clients', to: ROUTES.FILER.CLIENTS, icon: Users },
      { label: 'Returns', to: ROUTES.FILER.RETURNS, icon: FileSpreadsheet },
      { label: 'Tax Calculator', to: ROUTES.FILER.TAX_COMPUTATION, icon: Calculator },
    ],
  },
  {
    label: 'Compliance & Work',
    items: [
      { label: 'Notices', to: ROUTES.FILER.NOTICES, icon: BellRing },
      { label: 'Documents', to: ROUTES.FILER.DOCUMENTS, icon: FolderOpen },
      { label: 'Tasks', to: ROUTES.FILER.TASKS, icon: CheckSquare },
      { label: 'Reports', to: ROUTES.FILER.REPORTS, icon: BarChart3 },
      { label: 'Notifications', to: ROUTES.FILER.NOTIFICATIONS, icon: Bell },
    ],
  },
  {
    label: 'Firm & Account',
    items: [
      { label: 'Team', to: ROUTES.FILER.TEAM, icon: UsersRound, permission: 'team.manage' },
      { label: 'Messages Log', to: ROUTES.FILER.MESSAGES_LOG, icon: Mail },
      { label: 'Alert Settings', to: ROUTES.FILER.NOTIFICATION_PREFS, icon: BellRing },
      { label: 'Activity Log', to: ROUTES.FILER.ACTIVITY_LOG, icon: Activity, permission: 'audit.view' },
      { label: 'Billing', to: ROUTES.FILER.BILLING, icon: CreditCard, permission: 'billing.manage' },
      { label: 'Help Centre', to: ROUTES.FILER.HELP, icon: HelpCircle },
      { label: 'My Support', to: ROUTES.FILER.SUPPORT, icon: LifeBuoy },
      { label: 'Settings', to: ROUTES.FILER.SETTINGS, icon: Settings },
    ],
  },
];

export default function FilerLayout() {
  return (
    <PortalShell
      portalName="Filer Portal"
      homeRoute={ROUTES.FILER.DASHBOARD}
      navGroups={FILER_NAV_GROUPS}
      switchPortal={{ label: 'Admin Portal', to: ROUTES.ADMIN.LOGIN }}
    />
  );
}

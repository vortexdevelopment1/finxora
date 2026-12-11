import { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileSearch, Mail, Moon, Plus, Search, ShieldCheck, Sun } from 'lucide-react';
import { useApp } from '../../contexts/AppContext';
import { useToast } from '../../contexts/ToastContext';
import { ROUTES } from '../../constants/routes';
import Amount from '../ui/Amount';
import Button from '../ui/Button';
import Card from '../ui/Card';
import EmptyState from '../ui/EmptyState';
import Input from '../ui/Input';
import Modal from '../ui/Modal';
import PageHeader from '../ui/PageHeader';
import PAN from '../ui/PAN';
import Select from '../ui/Select';
import StatusBadge from '../ui/StatusBadge';
import Table from '../ui/Table';
import Tabs from '../ui/Tabs';

const SAMPLE_FILINGS = [
  { id: 1, client: 'Aarav Sharma', pan: 'ABCPS1234K', form: 'ITR-2', income: 1845000, status: 'Verified' },
  { id: 2, client: 'Kiran Enterprises', pan: 'AABCK9012M', form: 'ITR-3', income: 4290000, status: 'In Review' },
  { id: 3, client: 'Neha Verma', pan: 'AFZPV4418R', form: 'ITR-1', income: 920000, status: 'Processed' },
  { id: 4, client: 'Rohan Malhotra', pan: 'BGHPM7731Q', form: 'ITR-4', income: 1460000, status: 'Defective' },
];

const TABLE_COLUMNS = [
  { key: 'client', label: 'Client', sortable: true },
  {
    key: 'pan',
    label: 'PAN',
    sortable: true,
    render: (row) => <PAN value={row.pan} />,
  },
  { key: 'form', label: 'Form', sortable: true },
  {
    key: 'income',
    label: 'Gross Income',
    align: 'right',
    sortable: true,
    render: (row) => <Amount value={row.income} />,
  },
  {
    key: 'status',
    label: 'Status',
    sortable: true,
    render: (row) => <StatusBadge status={row.status} />,
  },
];

const ALL_STATUSES = [
  'Draft',
  'In Review',
  'Approved',
  'Filed',
  'Verified',
  'Processed',
  'Defective',
];

function ShowcasePanel({ modeLabel, dataTheme }) {
  const { addToast } = useToast();
  const [activeTab, setActiveTab] = useState('all');
  const [regime, setRegime] = useState('new');
  const [panInput, setPanInput] = useState('ABCPS1234K');
  const [modalOpen, setModalOpen] = useState(false);

  return (
    <div
      data-theme={dataTheme}
      className="rounded-xl border border-border bg-bg p-5 text-text shadow-[var(--shadow-sm)] space-y-5"
    >
      <div className="flex items-center justify-between border-b border-border pb-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-accent">
          {modeLabel}
        </span>
        <span className="font-mono text-xs text-muted">data-theme=&quot;{dataTheme}&quot;</span>
      </div>

      <PageHeader
        title="Client Returns"
        subtitle="Ledger theme showcase across all M1 components"
        actions={
          <>
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                addToast({
                  type: 'success',
                  title: `${modeLabel} Toast`,
                  message: 'Return saved for AY 2025-26.',
                })
              }
            >
              Show Toast
            </Button>
            <Button size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Open Modal
            </Button>
          </>
        }
      />

      {/* Buttons */}
      <Card title="Buttons & Status Badges" subtitle="All variants, sizes, and ITR workflow states">
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="primary">Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="outline">Outline</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger">Danger</Button>
            <Button loading>Loading</Button>
            <Button disabled>Disabled</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm">Small</Button>
            <Button size="md">Medium</Button>
            <Button size="lg">Large</Button>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
            {ALL_STATUSES.map((status) => (
              <StatusBadge key={status} status={status} />
            ))}
          </div>
        </div>
      </Card>

      {/* Form Controls & Mono Display */}
      <Card title="Inputs, Select & Display Tokens">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Input
            label="Client PAN"
            required
            value={panInput}
            onChange={(e) => setPanInput(e.target.value)}
            leftIcon={<ShieldCheck className="h-4 w-4" />}
            helperText="10-character alphanumeric PAN"
          />
          <Input
            label="Work Email"
            placeholder="partner@firm.in"
            leftIcon={<Mail className="h-4 w-4" />}
            error="Invalid email address"
          />
          <Select
            label="Tax Regime"
            value={regime}
            onChange={(e) => setRegime(e.target.value)}
            options={[
              { value: 'new', label: 'New Regime (u/s 115BAC)' },
              { value: 'old', label: 'Old Regime (with Chapter VI-A)' },
            ]}
          />
          <Input
            label="Disabled Reference"
            value="ENR-2025-0084"
            disabled
            rightIcon={<Search className="h-4 w-4" />}
          />
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-6 border-t border-border pt-3 text-sm">
          <div>
            <span className="text-xs text-muted block">Amount</span>
            <Amount value={2485750} />
          </div>
          <div>
            <span className="text-xs text-muted block">PAN (Full)</span>
            <PAN value="ABCPS1234K" />
          </div>
          <div>
            <span className="text-xs text-muted block">PAN (Masked)</span>
            <PAN value="ABCPS1234K" masked />
          </div>
        </div>
      </Card>

      {/* Tabs & Table */}
      <Card title="Tabs & Sortable Sticky Table" noPadding>
        <div className="px-4 pt-2">
          <Tabs
            activeTab={activeTab}
            onChange={setActiveTab}
            tabs={[
              { id: 'all', label: 'All Returns', count: 4 },
              { id: 'verified', label: 'Verified', count: 1 },
              { id: 'empty', label: 'Empty View', count: 0 },
            ]}
          />
        </div>
        <div className="p-4">
          {activeTab === 'empty' ? (
            <EmptyState
              icon={FileSearch}
              title="No pending notices"
              description="All income tax notices for this assessment year have been resolved."
              action={
                <Button size="sm" variant="outline" onClick={() => setActiveTab('all')}>
                  Back to All Returns
                </Button>
              }
            />
          ) : (
            <Table
              columns={TABLE_COLUMNS}
              data={
                activeTab === 'verified'
                  ? SAMPLE_FILINGS.filter((r) => r.status === 'Verified')
                  : SAMPLE_FILINGS
              }
              maxHeight="240px"
            />
          )}
        </div>
      </Card>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Verify Modal Dialog"
        subtitle={`Rendered inside ${modeLabel}`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setModalOpen(false);
                addToast({ type: 'info', title: 'Confirmed', message: 'Modal action executed.' });
              }}
            >
              Confirm
            </Button>
          </>
        }
      >
        <p className="text-sm text-text">
          This modal inherits the surrounding Ledger theme tokens cleanly in both light and dark
          modes.
        </p>
      </Modal>
    </div>
  );
}

/**
 * M1 Ledger Design System preview showing every component in both light and dark mode.
 */
export default function DesignSystemPreview() {
  const { theme, toggleTheme } = useApp();

  return (
    <div className="min-h-screen bg-bg px-4 py-6 text-text sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-border bg-surface px-5 py-4 shadow-[var(--shadow-xs)]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-accent">
              Finxora • Module 1 Ledger Theme
            </p>
            <h1 className="heading-page">Design System & Component Kit</h1>
          </div>
          <div className="flex items-center gap-2">
            <Link to={ROUTES.FILER.BASE}>
              <Button variant="outline" size="sm">
                Filer Portal
              </Button>
            </Link>
            <Link to={ROUTES.ADMIN.BASE}>
              <Button variant="outline" size="sm">
                Admin Portal
              </Button>
            </Link>
            <Button variant="secondary" size="sm" onClick={toggleTheme}>
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              <span>Global: {theme === 'dark' ? 'Dark' : 'Light'}</span>
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
          <ShowcasePanel modeLabel="Light Mode" dataTheme="light" />
          <ShowcasePanel modeLabel="Dark Mode" dataTheme="dark" />
        </div>
      </div>
    </div>
  );
}

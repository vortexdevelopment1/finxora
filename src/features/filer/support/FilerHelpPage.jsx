import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, LifeBuoy, Mail, MessageCircle, PlayCircle, Search } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import Input from '../../../components/ui/Input';
import PageHeader from '../../../components/ui/PageHeader';
import { ROUTES } from '../../../constants/routes';

const FAQS = [
  { topic: 'Filing & ITR Forms', q: 'Which ITR form should I choose for capital gains?', a: 'Individuals/HUFs with capital gains and no business income should use ITR-2. Use the Start Return questionnaire to auto-suggest.' },
  { topic: 'Filing & ITR Forms', q: 'How do I file a Revised or Belated return?', a: 'Click Start Return, select the client and AY, and choose Revised or Belated under Return Type.' },
  { topic: 'Filing & ITR Forms', q: 'Why is an Assessment Year missing from Start Return?', a: 'Platform Admin may temporarily disable an AY for new filings. Existing returns for that year remain viewable.' },
  { topic: 'Filing & ITR Forms', q: 'Can Staff file returns directly?', a: 'By default only Owner and Reviewer can file. Owner can enable "Staff can file returns" in Team settings.' },
  { topic: 'E-Verification', q: 'What is the time limit for e-verifying a filed return?', a: 'Returns must be e-verified within 30 days of filing via Aadhaar OTP, EVC, Net Banking, or DSC.' },
  { topic: 'E-Verification', q: 'Aadhaar OTP is not arriving on client mobile.', a: 'Verify that PAN and Aadhaar are linked and the registered mobile number in UIDAI is active, or use Bank EVC.' },
  { topic: 'E-Verification', q: 'Can I send signed ITR-V by post?', a: 'Yes, choose "Send ITR-V by post" in the E-Verify modal to download the ITR-V and track physical verification.' },
  { topic: 'Refunds & Status', q: 'How do I check CPC 143(1) processing status?', a: 'Open the return and click Refresh Status (or Refresh All) to fetch the latest CPC outcome and 143(1) intimation.' },
  { topic: 'Refunds & Status', q: 'What if a refund fails due to bank account error?', a: 'Ensure at least one bank account is validated, marked as the refund account, and has a valid 11-character IFSC.' },
  { topic: 'Refunds & Status', q: 'What happens when a return is marked Defective u/s 139(9)?', a: 'Finxora automatically creates a 139(9) notice in the Notices register with due-date tracking.' },
  { topic: 'Billing & Plans', q: 'How is upgrade pricing calculated mid-year?', a: 'Upgrades are pro-rated: (New Price - Old Price) x Remaining Days / 365, plus 18% GST (CGST+SGST or IGST).' },
  { topic: 'Billing & Plans', q: 'Where can I download my GST tax invoice?', a: 'Go to Billing > Billing History and click Download next to any paid order.' },
  { topic: 'Billing & Plans', q: 'What happens after my subscription expires?', a: 'You get a 7-day grace period, after which the workspace becomes read-only (view & export allowed) until renewed.' },
  { topic: 'Team & Security', q: 'How do I invite a Reviewer or Staff member?', a: 'Owners can invite members from Settings > Team up to the active plan member limit.' },
  { topic: 'Team & Security', q: 'Who can view client portal passwords?', a: 'Only the Owner by default. Owner can optionally allow Reviewers to reveal masked passwords (auto-hides in 20s).' },
  { topic: 'Team & Security', q: 'How long does an inactive session stay logged in?', a: 'By default 30 minutes (configurable by Platform Admin), with a warning modal 2 minutes before logout.' },
];

const GUIDES = [
  { topic: 'Getting Started', items: ['Adding clients & bulk CSV/XLSX import', 'Setting up team roles & permissions', 'Requesting ERI taxpayer consent'] },
  { topic: 'Return Preparation', items: ['Importing Form 16, AIS, and 26AS', 'Reconciling AIS mismatches before filing', 'Old vs New regime comparison PDF'] },
  { topic: 'E-Filing & Compliance', items: ['Using the Bulk Filing Queue', 'Handling 139(9) & 143(1) notices', 'Managing client documents & tasks'] },
];

const VIDEOS = [
  { title: 'Complete ITR-1 & ITR-2 Workflow in 5 Minutes', duration: '05:12' },
  { title: 'AIS / 26AS Reconciliation & Validation Walkthrough', duration: '07:45' },
  { title: 'Bulk Filing Queue & Aadhaar OTP E-Verification', duration: '04:30' },
  { title: 'Managing Notices, Tasks & Firm Reports', duration: '06:18' },
];

export default function FilerHelpPage() {
  const [search, setSearch] = useState('');
  const q = search.trim().toLowerCase();

  const filteredFaqs = useMemo(
    () =>
      q
        ? FAQS.filter(
            (f) =>
              f.q.toLowerCase().includes(q) ||
              f.a.toLowerCase().includes(q) ||
              f.topic.toLowerCase().includes(q)
          )
        : FAQS,
    [q]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title="Help Centre & Knowledge Base"
        subtitle="FAQs, step-by-step guides, and direct Enreta support"
        actions={
          <Link to={ROUTES.FILER.SUPPORT}>
            <Button size="sm">
              <LifeBuoy className="h-3.5 w-3.5" />
              My Support Tickets
            </Button>
          </Link>
        }
      />

      <Card>
        <div className="max-w-xl">
          <Input
            label="Search Help Articles & FAQs"
            placeholder="Search e.g. Aadhaar OTP, 87A, Form 16, GST invoice..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            leftIcon={<Search className="h-4 w-4 text-muted" />}
          />
        </div>
      </Card>

      <div className="grid gap-5 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card title={`Frequently Asked Questions (${filteredFaqs.length})`}>
            <div className="divide-y divide-border">
              {filteredFaqs.map((f, idx) => (
                <div key={idx} className="py-3 first:pt-0 last:pb-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-primary">
                    {f.topic}
                  </div>
                  <div className="mt-0.5 text-sm font-semibold text-text">{f.q}</div>
                  <p className="mt-1 text-xs text-muted">{f.a}</p>
                </div>
              ))}
              {filteredFaqs.length === 0 && (
                <p className="py-4 text-xs text-muted">No FAQs matched "{search}".</p>
              )}
            </div>
          </Card>

          <Card title="Video Tutorials" actions={<PlayCircle className="h-4 w-4 text-primary" />}>
            <div className="divide-y divide-border">
              {VIDEOS.map((v) => (
                <div key={v.title} className="flex items-center justify-between py-2.5 text-xs">
                  <div>
                    <div className="font-medium text-text">{v.title}</div>
                    <div className="font-mono text-[11px] text-muted">Duration: {v.duration}</div>
                  </div>
                  <span className="rounded-full bg-warning/12 px-2.5 py-0.5 text-[11px] font-medium text-warning">
                    Coming soon
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Topic Guides" actions={<BookOpen className="h-4 w-4 text-primary" />}>
            <div className="space-y-3 text-xs">
              {GUIDES.map((g) => (
                <div key={g.topic}>
                  <div className="font-semibold text-text">{g.topic}</div>
                  <ul className="mt-1 list-disc space-y-1 pl-4 text-muted">
                    {g.items.map((it) => (
                      <li key={it}>{it}</li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </Card>

          <Card title="Contact Enreta Support">
            <div className="space-y-3 text-xs">
              <div className="flex items-center gap-2 text-text">
                <Mail className="h-4 w-4 text-primary" />
                <span>support@finxora.in (Placeholder)</span>
              </div>
              <div className="flex items-center gap-2 text-text">
                <MessageCircle className="h-4 w-4 text-success" />
                <span>WhatsApp: +91 98200 00000 (Placeholder)</span>
              </div>
              <Link to={ROUTES.FILER.SUPPORT} className="block pt-1">
                <Button size="sm" fullWidth>
                  Raise a Support Ticket
                </Button>
              </Link>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}

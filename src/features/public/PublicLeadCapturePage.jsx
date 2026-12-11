import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import Input from '../../components/ui/Input';
import Select from '../../components/ui/Select';
import { ROUTES } from '../../constants/routes';
import * as leadService from '../../services/crm/leadService';

export default function PublicLeadCapturePage({ mode = 'demo' }) {
  const [searchParams] = useSearchParams();
  const isDemo = mode === 'demo';

  const [form, setForm] = useState({
    name: '',
    firmName: '',
    mobile: '',
    email: '',
    city: '',
    state: 'Maharashtra',
    approxClients: '150',
    planOfInterest: 'Professional',
    notes: '',
  });
  const [submitted, setSubmitted] = useState(null);
  const [error, setError] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    setError('');
    try {
      const utm = {
        utm_source: searchParams.get('utm_source') || '',
        utm_campaign: searchParams.get('utm_campaign') || '',
        utm_medium: searchParams.get('utm_medium') || '',
      };
      const res = leadService.createLead(
        {
          ...form,
          source: isDemo ? 'Demo request' : 'Website contact',
          campaign: utm.utm_campaign,
          utm,
        },
        { duplicateAction: 'merge', isPublic: true }
      );
      setSubmitted(res.lead);
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <div className="min-h-screen bg-bg px-4 py-10 text-text">
      <div className="mx-auto max-w-xl space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-primary">Finxora</h1>
            <p className="text-xs text-muted">Enreta Services Private Limited • ITR Filing SaaS for CA Firms</p>
          </div>
          <Link to={ROUTES.FILER.LOGIN} className="text-xs font-medium text-primary hover:underline">
            Filer Sign In →
          </Link>
        </div>

        <Card
          title={isDemo ? 'Request a Personalized Finxora Demo' : 'Contact Enreta Sales'}
          subtitle={
            isDemo
              ? 'See ITR-1 to 7 preparation, AIS reconciliation, and bulk e-filing live.'
              : 'Questions about pricing, migration, or enterprise plans? Write to us.'
          }
        >
          {submitted ? (
            <div className="space-y-3 py-4 text-center text-xs">
              <CheckCircle2 className="mx-auto h-10 w-10 text-success" />
              <div className="text-base font-semibold text-text">Thank you, {submitted.name}!</div>
              <p className="text-muted">
                Reference <span className="font-mono font-semibold">{submitted.id}</span> has been received by our sales team.
              </p>
              <Button size="sm" variant="outline" onClick={() => setSubmitted(null)}>
                Submit Another Inquiry
              </Button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3 text-xs">
              {error && (
                <div className="rounded border border-danger/30 bg-danger/10 px-3 py-2 text-danger">{error}</div>
              )}
              <div className="grid gap-3 sm:grid-cols-2">
                <Input
                  label="Your Name"
                  required
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder="CA Rajesh Sharma"
                />
                <Input
                  label="CA Firm Name"
                  required
                  value={form.firmName}
                  onChange={(e) => setForm((p) => ({ ...p, firmName: e.target.value }))}
                  placeholder="Sharma & Associates"
                />
                <Input
                  label="Mobile"
                  required
                  value={form.mobile}
                  onChange={(e) => setForm((p) => ({ ...p, mobile: e.target.value }))}
                  placeholder="9876543210"
                />
                <Input
                  label="Email"
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="rajesh@firm.in"
                />
                <Input
                  label="City"
                  value={form.city}
                  onChange={(e) => setForm((p) => ({ ...p, city: e.target.value }))}
                  placeholder="Mumbai"
                />
                <Input
                  label="State"
                  value={form.state}
                  onChange={(e) => setForm((p) => ({ ...p, state: e.target.value }))}
                  placeholder="Maharashtra"
                />
                <Input
                  label="Approx. Clients"
                  type="number"
                  value={form.approxClients}
                  onChange={(e) => setForm((p) => ({ ...p, approxClients: e.target.value }))}
                />
                <Select
                  label="Plan of Interest"
                  value={form.planOfInterest}
                  onChange={(e) => setForm((p) => ({ ...p, planOfInterest: e.target.value }))}
                  options={['Solo', 'Professional', 'Enterprise']}
                />
              </div>
              <Input
                label="Message / Requirements (Optional)"
                value={form.notes}
                onChange={(e) => setForm((p) => ({ ...p, notes: e.target.value }))}
                placeholder="Tell us about your team size or current software..."
              />
              <Button type="submit" fullWidth>
                {isDemo ? 'Book Demo' : 'Send Message'}
              </Button>
            </form>
          )}
        </Card>
      </div>
    </div>
  );
}

import { useState } from 'react';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import { useToast } from '../../../contexts/ToastContext';
import * as notificationService from '../../../services/notificationService';

export default function NotificationPreferencesPage() {
  const { addToast } = useToast();
  const [prefs, setPrefs] = useState(() => notificationService.getPreferences());

  const handleToggle = (eventKey, channel) => (e) => {
    const next = {
      ...prefs,
      [eventKey]: {
        ...prefs[eventKey],
        [channel]: e.target.checked,
      },
    };
    setPrefs(next);
    notificationService.savePreferences(next);
    addToast({ type: 'success', title: 'Preferences saved' });
  };

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notification Preferences"
        subtitle="Choose which alerts trigger In-app, Email, and WhatsApp notifications"
      />

      <Card noPadding>
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-bg text-muted">
            <tr>
              <th className="px-4 py-3">Event</th>
              <th className="px-4 py-3 text-center">In-App</th>
              <th className="px-4 py-3 text-center">Email</th>
              <th className="px-4 py-3 text-center">WhatsApp</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {notificationService.NOTIFICATION_EVENTS.map((ev) => {
              const row = prefs[ev.key] || { inApp: true, email: true, whatsapp: false };
              return (
                <tr key={ev.key}>
                  <td className="px-4 py-3 font-medium text-text">{ev.label}</td>
                  {['inApp', 'email', 'whatsapp'].map((ch) => (
                    <td key={ch} className="px-4 py-3 text-center">
                      <input
                        type="checkbox"
                        aria-label={`${ev.label} ${ch}`}
                        checked={Boolean(row[ch])}
                        onChange={handleToggle(ev.key, ch)}
                        className="h-4 w-4 accent-primary cursor-pointer"
                      />
                    </td>
                  ))}
                </tr>
              );
            })}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

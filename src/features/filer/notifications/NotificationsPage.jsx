import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import PageHeader from '../../../components/ui/PageHeader';
import * as notificationService from '../../../services/notificationService';

export default function NotificationsPage() {
  const [typeFilter, setTypeFilter] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [tick, setTick] = useState(0);

  const items = useMemo(
    () => notificationService.list({ type: typeFilter, unreadOnly }),
    [typeFilter, unreadOnly, tick]
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Notification Centre"
        subtitle="Filing updates, e-verification reminders, and statutory due-date alerts"
        actions={
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              notificationService.markAllRead();
              setTick((t) => t + 1);
            }}
          >
            <CheckCheck className="h-3.5 w-3.5" />
            Mark All Read
          </Button>
        }
      />

      <Card>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <select
            aria-label="Filter by type"
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="h-9 rounded-md border border-border bg-bg px-2.5 text-xs text-text focus:border-primary focus:outline-none"
          >
            <option value="">All Types</option>
            <option value="info">Info</option>
            <option value="success">Success</option>
            <option value="warning">Warning</option>
            <option value="danger">Danger</option>
          </select>

          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="accent-primary"
            />
            <span>Unread only</span>
          </label>
        </div>
      </Card>

      <Card noPadding>
        {items.length === 0 ? (
          <p className="p-6 text-center text-sm text-muted">No notifications match the filter.</p>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((n) => (
              <li
                key={n.id}
                className={`flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-xs ${
                  n.read ? 'bg-surface' : 'bg-primary-soft/25'
                }`}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    {!n.read && <span className="h-2 w-2 rounded-full bg-primary" />}
                    <span className="font-semibold text-text">{n.title}</span>
                    <span className="font-mono text-[10px] text-muted">
                      {new Date(n.createdAt).toLocaleString('en-IN')}
                    </span>
                  </div>
                  <p className="text-muted">{n.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  {n.link && (
                    <Link to={n.link}>
                      <Button size="sm" variant="outline">
                        Open
                      </Button>
                    </Link>
                  )}
                  {!n.read && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        notificationService.markRead(n.id);
                        setTick((t) => t + 1);
                      }}
                    >
                      Mark read
                    </Button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

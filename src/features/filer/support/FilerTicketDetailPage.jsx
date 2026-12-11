import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Download, RotateCcw, Send, Star } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import EmptyState from '../../../components/ui/EmptyState';
import PageHeader from '../../../components/ui/PageHeader';
import { ROUTES } from '../../../constants/routes';
import { useToast } from '../../../contexts/ToastContext';
import * as blobStore from '../../../services/blobStore';
import * as ticketService from '../../../services/support/ticketService';
import * as clock from '../../../utils/clock';

export default function FilerTicketDetailPage() {
  const { id } = useParams();
  const { addToast } = useToast();
  const [tick, setTick] = useState(0);
  const [reply, setReply] = useState('');
  const [files, setFiles] = useState([]);
  const [csatRating, setCsatRating] = useState(5);
  const [csatComment, setCsatComment] = useState('');

  const ticket = useMemo(() => ticketService.getFilerTicketById(id), [id, tick]);

  if (!ticket) {
    return (
      <EmptyState
        title="Ticket not found"
        action={
          <Link to={ROUTES.FILER.SUPPORT}>
            <Button size="sm" variant="outline">
              Back to Support
            </Button>
          </Link>
        }
      />
    );
  }

  const canReopen =
    ticket.status === 'Resolved' &&
    clock.nowMs() - new Date(ticket.resolvedAt || ticket.updatedAt).getTime() <=
      7 * 24 * 60 * 60 * 1000;

  const handleReply = async (e) => {
    e.preventDefault();
    try {
      await ticketService.addFilerReply(ticket.id, { body: reply, files });
      setReply('');
      setFiles([]);
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Reply sent' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleReopen = () => {
    try {
      ticketService.reopenFilerTicket(ticket.id, 'Issue persists');
      setTick((t) => t + 1);
      addToast({ type: 'info', title: 'Ticket reopened' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Cannot reopen', message: err.message });
    }
  };

  const handleCsat = (e) => {
    e.preventDefault();
    try {
      ticketService.submitCsat(ticket.id, { rating: csatRating, comment: csatComment });
      setTick((t) => t + 1);
      addToast({ type: 'success', title: 'Thank you for your feedback!' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleDownloadAttachment = async (att) => {
    const blob = await blobStore.getBlob(att.blobKey);
    if (!blob) {
      addToast({ type: 'warning', title: 'Attachment blob not found' });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = att.name;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      <Link to={ROUTES.FILER.SUPPORT} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to My Tickets
      </Link>

      <PageHeader
        title={`${ticket.id} – ${ticket.subject}`}
        subtitle={`${ticket.category} • Priority: ${ticket.priority} • Status: ${ticket.status}`}
        actions={
          canReopen && (
            <Button size="sm" variant="outline" onClick={handleReopen}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reopen Ticket
            </Button>
          )
        }
      />

      {ticket.mergedIntoId && (
        <div className="rounded-md border border-info/30 bg-info/10 px-4 py-2 text-xs text-info">
          This ticket was merged into{' '}
          <Link to={`/filer/support/${ticket.mergedIntoId}`} className="font-mono font-semibold underline">
            {ticket.mergedIntoId}
          </Link>
          .
        </div>
      )}

      <Card title="Conversation">
        <div className="space-y-3">
          {ticket.messages.map((m) => (
            <div
              key={m.id}
              className={`rounded-md border p-3 text-xs ${
                m.authorType === 'agent'
                  ? 'border-primary/30 bg-primary-soft/30'
                  : m.authorType === 'system'
                    ? 'border-border bg-bg text-muted'
                    : 'border-border bg-surface'
              }`}
            >
              <div className="flex items-center justify-between text-[11px] text-muted">
                <span className="font-semibold text-text">{m.authorName}</span>
                <span className="font-mono">{m.createdAt.slice(0, 16).replace('T', ' ')}</span>
              </div>
              <p className="mt-1.5 whitespace-pre-wrap text-text">{m.body}</p>
              {m.attachments?.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {m.attachments.map((att) => (
                    <button
                      key={att.id}
                      type="button"
                      onClick={() => handleDownloadAttachment(att)}
                      className="inline-flex items-center gap-1 rounded border border-border bg-bg px-2 py-1 text-[11px] text-primary hover:bg-primary-soft"
                    >
                      <Download className="h-3 w-3" />
                      {att.name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {ticket.status !== 'Closed' && (
          <form onSubmit={handleReply} className="mt-4 space-y-2 border-t border-border pt-4 text-xs">
            <textarea
              rows={3}
              value={reply}
              onChange={(e) => setReply(e.target.value)}
              placeholder="Write a reply to Enreta Support..."
              className="w-full rounded border border-border bg-surface p-2.5 text-xs text-text focus:border-primary focus:outline-none"
            />
            <div className="flex flex-wrap items-center justify-between gap-2">
              <input
                type="file"
                multiple
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
                className="text-xs text-muted"
              />
              <Button type="submit" size="sm">
                <Send className="h-3.5 w-3.5" />
                Send Reply
              </Button>
            </div>
          </form>
        )}
      </Card>

      {['Resolved', 'Closed'].includes(ticket.status) && (
        <Card title="Support Experience (CSAT)">
          {ticket.csat ? (
            <div className="text-xs">
              <div className="flex items-center gap-1 text-warning">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={`h-4 w-4 ${n <= ticket.csat.rating ? 'fill-current' : 'opacity-30'}`} />
                ))}
                <span className="ml-2 font-semibold text-text">{ticket.csat.rating}/5</span>
              </div>
              {ticket.csat.comment && <p className="mt-1 text-muted">{ticket.csat.comment}</p>}
            </div>
          ) : (
            <form onSubmit={handleCsat} className="space-y-3 text-xs">
              <div className="flex items-center gap-2">
                <span className="font-medium text-text">Rate resolution:</span>
                {[1, 2, 3, 4, 5].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setCsatRating(n)}
                    className={`cursor-pointer ${n <= csatRating ? 'text-warning' : 'text-muted'}`}
                  >
                    <Star className={`h-5 w-5 ${n <= csatRating ? 'fill-current' : ''}`} />
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={csatComment}
                onChange={(e) => setCsatComment(e.target.value)}
                placeholder="Optional feedback..."
                className="w-full rounded border border-border bg-surface px-3 py-2 text-xs text-text"
              />
              <Button type="submit" size="sm">
                Submit Rating
              </Button>
            </form>
          )}
        </Card>
      )}
    </div>
  );
}

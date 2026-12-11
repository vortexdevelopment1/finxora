import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, CheckSquare, FilePlus2, Send, ShieldCheck } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Card from '../../../components/ui/Card';
import EmptyState from '../../../components/ui/EmptyState';
import Input from '../../../components/ui/Input';
import Modal from '../../../components/ui/Modal';
import PageHeader from '../../../components/ui/PageHeader';
import PAN from '../../../components/ui/PAN';
import Select from '../../../components/ui/Select';
import { ROUTES } from '../../../constants/routes';
import { useToast } from '../../../contexts/ToastContext';
import * as clientService from '../../../services/clientService';
import * as noticeService from '../../../services/noticeService';
import * as teamService from '../../../services/teamService';
import TaskModal from '../tasks/TaskModal';

export default function NoticeDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToast } = useToast();

  const [notice, setNotice] = useState(() => noticeService.getNoticeById(id));
  const [responseText, setResponseText] = useState('');
  const [filing, setFiling] = useState(false);
  const [closeOpen, setCloseOpen] = useState(false);
  const [outcomeText, setOutcomeText] = useState('');
  const [taskOpen, setTaskOpen] = useState(false);

  const client = useMemo(
    () => (notice ? clientService.getClientById(notice.clientId) : null),
    [notice]
  );
  const members = useMemo(() => teamService.getTeamMembers(), []);

  if (!notice) {
    return (
      <EmptyState
        title="Notice not found"
        description="This notice does not exist or is not assigned to you."
        action={
          <Link to={ROUTES.FILER.NOTICES}>
            <Button size="sm" variant="outline">
              Back to Notices
            </Button>
          </Link>
        }
      />
    );
  }

  const handleAssign = (memberId) => {
    const updated = noticeService.assignNotice(notice.id, memberId);
    setNotice(updated);
    addToast({ type: 'success', title: 'Notice Assigned' });
  };

  const handleFileResponse = async (e) => {
    e.preventDefault();
    setFiling(true);
    try {
      const updated = await noticeService.fileNoticeResponse(notice.id, { responseText });
      setNotice(updated);
      setResponseText('');
      addToast({ type: 'success', title: 'Notice Response Filed' });
    } catch (err) {
      addToast({ type: 'danger', title: 'Filing Failed', message: err.message });
    } finally {
      setFiling(false);
    }
  };

  const handleRectification = () => {
    const updated = noticeService.fileRectification154(notice.id, 'Section 154 rectification requested');
    setNotice(updated);
    addToast({ type: 'success', title: 'Rectification u/s 154 Filed' });
  };

  const handleRevisedReturn = () => {
    try {
      const ret = noticeService.createRevisedReturnFromNotice(notice.id);
      addToast({ type: 'success', title: 'Revised Return Created' });
      navigate(`/filer/returns/${ret.id}`);
    } catch (err) {
      addToast({ type: 'danger', title: 'Error', message: err.message });
    }
  };

  const handleClose = (e) => {
    e.preventDefault();
    const updated = noticeService.closeNotice(notice.id, outcomeText);
    setNotice(updated);
    setCloseOpen(false);
    addToast({ type: 'success', title: 'Notice Closed' });
  };

  return (
    <div className="space-y-5">
      <Link to={ROUTES.FILER.NOTICES} className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-text">
        <ArrowLeft className="h-3.5 w-3.5" />
        Back to Notices
      </Link>

      <PageHeader
        title={`${notice.section}`}
        subtitle={`DIN: ${notice.din} • ${notice.ay} • Status: ${notice.status}`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setTaskOpen(true)}>
              <CheckSquare className="h-3.5 w-3.5" />
              Create Task
            </Button>
            <Button size="sm" variant="outline" onClick={handleRectification}>
              <ShieldCheck className="h-3.5 w-3.5" />
              File Rectification u/s 154
            </Button>
            <Button size="sm" variant="outline" onClick={handleRevisedReturn}>
              <FilePlus2 className="h-3.5 w-3.5" />
              File Revised Return
            </Button>
            {notice.status !== 'Closed' && (
              <Button size="sm" onClick={() => setCloseOpen(true)}>
                Close Notice
              </Button>
            )}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-5 lg:col-span-8">
          <Card title="Notice Summary">
            <div className="grid grid-cols-2 gap-4 text-xs sm:grid-cols-4">
              <div>
                <span className="text-muted block">Client</span>
                <span className="font-medium text-text">{client?.name || '—'}</span>
              </div>
              <div>
                <span className="text-muted block">PAN</span>
                <PAN value={client?.pan} />
              </div>
              <div>
                <span className="text-muted block">Issue Date</span>
                <span className="font-mono">{notice.issueDate}</span>
              </div>
              <div>
                <span className="text-muted block">Response Due</span>
                <span className="font-mono font-semibold text-danger">{notice.dueDate}</span>
              </div>
            </div>
            <p className="mt-4 border-t border-border pt-3 text-sm text-text">{notice.summary}</p>
            {notice.outcome && (
              <p className="mt-2 text-xs text-success font-medium">Outcome: {notice.outcome}</p>
            )}
          </Card>

          <Card title="Prepare & File Response">
            <form onSubmit={handleFileResponse} className="space-y-3">
              <textarea
                rows={4}
                required
                value={responseText}
                onChange={(e) => setResponseText(e.target.value)}
                placeholder="Draft submission / explanation for CPC / Assessing Officer..."
                className="w-full rounded-md border border-border bg-bg p-3 text-sm text-text focus:border-primary focus:outline-none"
              />
              <div className="flex justify-end">
                <Button type="submit" loading={filing}>
                  <Send className="h-3.5 w-3.5" />
                  File Response via ERI
                </Button>
              </div>
            </form>

            {(notice.responses || []).length > 0 && (
              <div className="mt-4 space-y-2 border-t border-border pt-3">
                <p className="text-xs font-semibold text-muted">Filed Responses</p>
                {notice.responses.map((r) => (
                  <div key={r.id} className="rounded border border-border bg-bg p-3 text-xs">
                    <div className="flex justify-between text-[11px] text-muted">
                      <span>{r.by}</span>
                      <span className="font-mono">Ref: {r.referenceNumber}</span>
                    </div>
                    <p className="mt-1 text-text">{r.text}</p>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>

        <div className="space-y-5 lg:col-span-4">
          <Card title="Assignment">
            <Select
              label="Assigned Team Member"
              value={notice.assignedTo || ''}
              onChange={(e) => handleAssign(e.target.value)}
              options={members.map((m) => ({ value: m.id, label: `${m.name} (${m.role})` }))}
            />
          </Card>

          <Card title="Notice Timeline">
            <ol className="relative ml-2 border-l border-border pl-4 space-y-3 text-xs">
              {(notice.history || []).map((h, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full bg-primary" />
                  <p className="font-semibold text-text">{h.status}</p>
                  <p className="text-muted">{h.note}</p>
                  <p className="font-mono text-[10px] text-muted">
                    {h.by} • {new Date(h.at).toLocaleString('en-IN')}
                  </p>
                </li>
              ))}
            </ol>
          </Card>
        </div>
      </div>

      <Modal isOpen={closeOpen} onClose={() => setCloseOpen(false)} title="Close Notice" size="sm">
        <form onSubmit={handleClose} className="space-y-3">
          <Input
            label="Final Outcome"
            required
            value={outcomeText}
            onChange={(e) => setOutcomeText(e.target.value)}
            placeholder="e.g. Demand dropped / Order passed"
          />
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setCloseOpen(false)}>
              Cancel
            </Button>
            <Button type="submit">Close Notice</Button>
          </div>
        </form>
      </Modal>

      <TaskModal
        isOpen={taskOpen}
        onClose={() => setTaskOpen(false)}
        defaultClientId={notice.clientId}
        defaultNoticeId={notice.id}
        defaultTitle={`Respond to ${notice.section} (${notice.din})`}
      />
    </div>
  );
}

import { useMemo, useState } from 'react';
import { Send } from 'lucide-react';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import Select from '../../../components/ui/Select';
import { useAuth } from '../../../contexts/AuthContext';
import { useToast } from '../../../contexts/ToastContext';
import * as messagingService from '../../../services/messagingService';
import { getPlanLimits } from '../../../services/plans';

export default function SendToClientModal({ isOpen, onClose, ret, client }) {
  const { session, tenant } = useAuth();
  const { addToast } = useToast();
  const whatsappEnabled = getPlanLimits(tenant?.plan, tenant).features.whatsapp;

  const templates = useMemo(() => messagingService.getTemplates(), []);
  const [templateId, setTemplateId] = useState('return_filed');
  const [sendEmail, setSendEmail] = useState(true);
  const [sendWhatsApp, setSendWhatsApp] = useState(false);
  const [attachAck, setAttachAck] = useState(true);
  const [attachComp, setAttachComp] = useState(false);

  const selectedTpl = templates.find((t) => t.id === templateId) || templates[2];
  const previewText = useMemo(
    () =>
      messagingService.renderTemplate(selectedTpl.body, {
        clientName: client?.name || 'Taxpayer',
        ackNo: ret?.ackNumber || 'Pending',
        ay: ret?.ay || '',
        amount: '₹0',
        firmName: session?.firmName || 'Finxora',
      }),
    [selectedTpl.body, client?.name, ret?.ackNumber, ret?.ay, session?.firmName]
  );

  const handleSend = () => {
    const attachments = [];
    if (attachAck) attachments.push('ITR-V_Acknowledgement.pdf');
    if (attachComp) attachments.push('Tax_Computation.pdf');

    const vars = {
      clientName: client?.name || 'Taxpayer',
      ackNo: ret?.ackNumber || 'Pending',
      ay: ret?.ay || '',
      amount: '₹0',
      firmName: session?.firmName || 'Finxora',
    };

    let sentCount = 0;
    if (sendEmail && client?.email) {
      messagingService.sendMessage({
        channel: 'Email',
        recipient: client.email,
        templateId,
        variables: vars,
        attachments,
        skipPreferenceCheck: true,
      });
      sentCount += 1;
    }
    if (sendWhatsApp && client?.mobile) {
      messagingService.sendMessage({
        channel: 'WhatsApp',
        recipient: client.mobile,
        templateId,
        variables: vars,
        attachments,
        skipPreferenceCheck: true,
      });
      sentCount += 1;
    }

    addToast({
      type: sentCount > 0 ? 'success' : 'warning',
      title: sentCount > 0 ? `Sent via ${sentCount} channel(s)` : 'Select a channel with valid contact',
    });
    if (sentCount > 0) onClose();
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Send Update to Client"
      subtitle={`${client?.name || ''} • ${ret?.itrForm || ''} (${ret?.ay || ''})`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSend}>
            <Send className="h-3.5 w-3.5" />
            Send (Mock)
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <div className="flex gap-4">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={sendEmail}
              onChange={(e) => setSendEmail(e.target.checked)}
              className="accent-primary"
            />
            <span>Email ({client?.email || 'Not set'})</span>
          </label>
          <label className={`inline-flex items-center gap-2 ${whatsappEnabled ? 'cursor-pointer' : 'opacity-55 cursor-not-allowed'}`}>
            <input
              type="checkbox"
              disabled={!whatsappEnabled}
              checked={whatsappEnabled && sendWhatsApp}
              onChange={(e) => setSendWhatsApp(e.target.checked)}
              className="accent-primary"
            />
            <span>
              WhatsApp ({client?.mobile || 'Not set'}){!whatsappEnabled ? ' – Upgrade' : ''}
            </span>
          </label>
        </div>

        <Select
          label="Message Template"
          value={templateId}
          onChange={(e) => setTemplateId(e.target.value)}
          options={templates.map((t) => ({ value: t.id, label: t.name }))}
        />

        <div className="space-y-1.5">
          <p className="font-medium text-text">Attachments</p>
          <div className="flex gap-4">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={attachAck}
                onChange={(e) => setAttachAck(e.target.checked)}
                className="accent-primary"
              />
              <span>ITR-V Acknowledgement</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={attachComp}
                onChange={(e) => setAttachComp(e.target.checked)}
                className="accent-primary"
              />
              <span>Computation PDF</span>
            </label>
          </div>
        </div>

        <div className="space-y-1">
          <p className="font-medium text-muted">Rendered Message Preview</p>
          <div className="rounded-md border border-border bg-bg p-3 text-text">{previewText}</div>
        </div>
      </div>
    </Modal>
  );
}

import { Download } from 'lucide-react';
import Amount from '../../../components/ui/Amount';
import Button from '../../../components/ui/Button';
import Modal from '../../../components/ui/Modal';
import { downloadIntimation143Pdf } from './itrVPdf';

export default function Intimation143Modal({ isOpen, onClose, ret, client, intimation }) {
  if (!intimation) return null;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Intimation u/s 143(1) – CPC Comparison"
      subtitle={`DIN: ${intimation.din} • Order Date: ${intimation.orderDate}`}
      size="lg"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Close
          </Button>
          <Button
            onClick={() => downloadIntimation143Pdf({ ret, client, intimation })}
          >
            <Download className="h-3.5 w-3.5" />
            Download 143(1) PDF
          </Button>
        </>
      }
    >
      <div className="overflow-auto rounded-md border border-border">
        <table className="w-full border-collapse text-left text-xs">
          <thead className="border-b border-border bg-bg text-muted">
            <tr>
              <th className="px-3 py-2">Particulars</th>
              <th className="px-3 py-2 text-right">As Filed</th>
              <th className="px-3 py-2 text-right">As Per CPC</th>
              <th className="px-3 py-2 text-right">Difference</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(intimation.rows || []).map((row) => {
              const diff = (row.asPerCpc || 0) - (row.asFiled || 0);
              const hasDiff = diff !== 0;
              return (
                <tr key={row.head} className={hasDiff ? 'bg-warning/10' : 'bg-surface'}>
                  <td className="px-3 py-2 font-medium text-text">{row.head}</td>
                  <td className="px-3 py-2 text-right">
                    <Amount value={row.asFiled} />
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Amount value={row.asPerCpc} />
                  </td>
                  <td className="px-3 py-2 text-right font-semibold">
                    <Amount
                      value={diff}
                      showSign
                      className={hasDiff ? 'text-warning' : 'text-muted'}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Modal>
  );
}

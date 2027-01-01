import React from 'react';
import { Copy } from 'lucide-react';
import { useToast } from '../hooks/useToast';
import AppleButton from './AppleButton';
import Toast from './Toast';

type Client = { clientName: string; clientDisplayId?: number };

export default function CopyRetreatClients({ clients, loading }: { clients: Client[]; loading: boolean }) {
  const { toast, showSuccess, showError, dismiss } = useToast();
  const [copying, setCopying] = React.useState(false);

  async function copyList() {
    const rows = new Map<number, string>();
    for (const client of clients) {
      const name = client.clientName.trim().replace(/\s+/g, ' ');
      const id = client.clientDisplayId;
      if (!name || !id) {
        showError('List not copied. A client is missing a name or customer ID. Check the client records and retry.');
        return;
      }
      rows.set(id, `${name} ${id}`);
    }
    setCopying(true);
    try {
      await navigator.clipboard.writeText([...rows.values()].join('\n'));
      showSuccess(`Copied ${rows.size} ${rows.size === 1 ? 'client' : 'clients'} with customer IDs.`);
    } catch {
      showError('List not copied. Allow clipboard access in your browser and try again.');
    } finally {
      setCopying(false);
    }
  }

  return (
    <>
      <AppleButton variant="secondary" size="sm" onClick={copyList}
        disabled={loading || copying || !clients.length}
        title="Copy first name, last name and customer ID, one active client per line">
        <Copy aria-hidden="true" size={16} />
        Copy client list
      </AppleButton>
      <Toast toast={toast} onDismiss={dismiss} />
    </>
  );
}

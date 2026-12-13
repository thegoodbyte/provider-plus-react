import React, { useEffect, useState } from 'react';
import { Alert, Button, Empty, Input, Modal, Spin, Switch, Tag } from 'antd';
import { api } from '../services/api';

const sites = {
  pl: 'ibogaspirit.pl',
  cz: 'ibogaspirit.cz',
  en: 'ibogaspirit.com',
};
type Site = keyof typeof sites;
type Node = {
  _id?: string;
  key: string;
  title: string;
  body: string;
  published: boolean;
};
const blank: Node = { key: '', title: '', body: '', published: false };

export default function WebsiteCRM() {
  const [site, setSite] = useState<Site>('pl');
  return (
    <main className="mx-auto max-w-4xl p-4 sm:p-8">
      <h1 className="text-2xl font-semibold">Website CRM</h1>
      <p className="mt-1 mb-5 text-gray-600">
        Manage text for each website. Published nodes are public through the
        API.
      </p>
      <div className="flex gap-2 mb-6">
        {(Object.keys(sites) as Site[]).map((code) => (
          <Button
            key={code}
            type={code === site ? 'primary' : 'default'}
            aria-pressed={site === code}
            onClick={() => setSite(code)}
          >
            {code.toUpperCase()}
          </Button>
        ))}
      </div>
      <SiteContent key={site} site={site} />
    </main>
  );
}

function SiteContent({ site }: { site: Site }) {
  const url = '/website-content/' + site;
  const [nodes, setNodes] = useState<Node[]>([]);
  const [draft, setDraft] = useState<Node | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    api
      .get(url)
      .then(({ data }) => {
        if (active) setNodes(data);
      })
      .catch(() => {
        if (active) setError('Could not load content.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [url, retry]);
  async function save() {
    if (!draft || saving) return;
    setSaving(true);
    setError('');
    try {
      const { key, title, body, published, _id } = draft;
      const { data } = _id
        ? await api.put(url + '/' + _id, { title, body, published })
        : await api.post(url, { key, title, body, published });
      setNodes((current) =>
        _id
          ? current.map((n) => (n._id === _id ? data : n))
          : [...current, data],
      );
      setDraft(null);
    } catch (e: any) {
      setError(
        e.response?.status === 409
          ? 'This key already exists on this site.'
          : 'Could not save your changes. Try again.',
      );
    } finally {
      setSaving(false);
    }
  }
  async function remove(node: Node) {
    if (
      !window.confirm(
        'Delete “' +
          node.title +
          '” from ' +
          sites[site] +
          '? This also removes it from the public API.',
      )
    )
      return;
    setSaving(true);
    setError('');
    try {
      await api.delete(url + '/' + node._id);
      setNodes((current) => current.filter((n) => n._id !== node._id));
    } catch {
      setError('Could not delete this node.');
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <div className="flex flex-wrap gap-3 justify-between items-center mb-4">
        <h2 className="text-lg font-semibold">{sites[site]}</h2>
        <Button
          type="primary"
          disabled={saving || loading || !!error}
          onClick={() => setDraft(blank)}
        >
          New node
        </Button>
      </div>
      {error && !draft && (
        <Alert
          type="error"
          message={error}
          action={<Button onClick={() => setRetry(retry + 1)}>Reload</Button>}
        />
      )}
      {loading ? (
        <Spin />
      ) : !nodes.length && !error ? (
        <Empty description="No content yet" />
      ) : (
        nodes.map((node) => (
          <article
            key={node._id}
            className="mb-4 rounded-xl border border-gray-200 bg-white p-5 shadow-sm"
            style={{ overflowWrap: 'anywhere' }}
          >
            <div className="flex flex-wrap items-center gap-2">
              <Tag color={node.published ? 'green' : 'default'}>
                {node.published ? 'Published' : 'Draft'}
              </Tag>
              <code>{node.key}</code>
            </div>
            <h3 className="mt-3 font-semibold text-lg">{node.title}</h3>
            <p className="whitespace-pre-line text-gray-600 my-3">
              {node.body}
            </p>
            <div className="flex gap-2">
              <Button
                disabled={saving}
                onClick={() => {
                  setError('');
                  setDraft(node);
                }}
              >
                Edit
              </Button>
              <Button
                disabled={saving}
                danger
                type="text"
                onClick={() => remove(node)}
              >
                Delete
              </Button>
            </div>
          </article>
        ))
      )}
      {draft && (
        <Modal
          open
          title={(draft._id ? 'Edit node' : 'New node') + ' · ' + sites[site]}
          okText={draft.published ? 'Save and publish' : 'Save draft'}
          onOk={save}
          confirmLoading={saving}
          okButtonProps={{
            disabled:
              !draft.title.trim() ||
              !draft.body.trim() ||
              !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(draft.key),
          }}
          onCancel={() => {
            if (!saving) {
              setDraft(null);
              setError('');
            }
          }}
        >
          <div className="flex flex-col gap-4 py-4">
            <label>
              API key
              <Input
                value={draft.key}
                disabled={!!draft._id}
                maxLength={80}
                onChange={(e) => setDraft({ ...draft, key: e.target.value })}
              />
              <small>
                Use lowercase letters, numbers and hyphens. The key stays fixed
                after creation.
              </small>
            </label>
            <label>
              Title
              <Input
                maxLength={150}
                value={draft.title}
                onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              />
            </label>
            <label>
              Message
              <Input.TextArea
                aria-label="Message"
                rows={6}
                maxLength={4000}
                value={draft.body}
                onChange={(e) => setDraft({ ...draft, body: e.target.value })}
              />
            </label>
            <div>
              <Switch
                aria-label="Publish"
                checked={draft.published}
                onChange={(published) => setDraft({ ...draft, published })}
              />{' '}
              Publish on save
            </div>
            {!draft.published &&
              nodes.some((n) => n._id === draft._id && n.published) && (
                <Alert
                  type="warning"
                  message="Saving this draft will remove the published text from the website."
                />
              )}
            {error && <Alert type="error" message={error} />}
          </div>
        </Modal>
      )}
    </>
  );
}

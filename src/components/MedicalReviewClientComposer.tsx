import React, { useEffect, useRef, useState } from 'react';
import { MedicalReviewRequest } from '../types';
import { medicalReviewRequestsApi } from '../services/api';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import AppleButton from './AppleButton';

export default function MedicalReviewClientComposer({ request, onSaved, onEmailed }: {
  request: MedicalReviewRequest; onSaved: (request: MedicalReviewRequest) => void; onEmailed: () => void;
}) {
  const [source, setSource] = useState(request.clientVisibleAdminNote || '');
  const [language, setLanguage] = useState('');
  const [preview, setPreview] = useState('');
  const [translatedSource, setTranslatedSource] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const lock = useRef(false);
  useEffect(() => {
    let active = true;
    medicalReviewRequestsApi.getContext(request._id!).then(({ data }) => {
      if (!active) return;
      const value = String(data?.client?.language || '').toLowerCase();
      const lang = /^(pl|polish|polski)/.test(value) ? 'pl' : /^(cs|cz|czech|čes|ces)/.test(value) ? 'cs' : 'en';
      setLanguage(lang);
      // Only trust a newly generated translation: historical text may belong to an older source.
    }).catch(() => { if (active) setError('Could not load client language. Reopen this review to retry.'); });
    return () => { active = false; };
  }, [request._id]);
  const run = async (action: 'save' | 'translate' | 'email') => {
    if (lock.current || (action !== 'save' && !source.trim())) return;
    lock.current = true; setBusy(action); setError(''); setNotice('');
    try {
      const { data: saved } = await medicalReviewRequestsApi.updateClientVisibleAdminNote(request._id!, source);
      // Translation returns an unpopulated record; retain the client and document relationships.
      onSaved({ ...request, ...saved });
      if (action === 'translate') {
        const { data } = await medicalReviewRequestsApi.translateClientVisibleAdminNote(request._id!, language);
        const text = data.clientVisibleAdminNoteTranslations?.[language]?.text;
        if (!text) throw new Error('Translation returned no text.');
        onSaved({ ...request, ...saved, clientVisibleAdminNoteTranslations: data.clientVisibleAdminNoteTranslations, updatedAt: data.updatedAt || saved.updatedAt });
        setPreview(text); setTranslatedSource(source);
        setNotice('Translation ready to review. No email was sent.');
      } else if (action === 'email') {
        const { data } = await medicalReviewRequestsApi.emailClientVisibleAdminNote(request._id!);
        setNotice(data.message || 'Client message emailed.'); onEmailed();
      } else setNotice(source.trim() ? 'Client message saved. No email was sent.' : 'Client message removed.');
    } catch (e) { setError(apiErrorMessage(e, e instanceof Error ? e.message : 'Could not process client message.')); }
    finally { lock.current = false; setBusy(''); }
  };
  const translationNeeded = language !== 'en' && translatedSource !== source;
  return <section aria-label="Message to client">
    <h2>Message to client</h2>
    <p>Write the explanation the client should receive. Saved messages also appear in IbogaReady. Advisor answers and private review notes are not copied here.</p>
    <label htmlFor="mrr-client-message">Client message · English source</label>
    <textarea id="mrr-client-message" rows={5} maxLength={5000} value={source} disabled={!!busy}
      onChange={event => { setSource(event.target.value); setNotice(''); setError(''); }} />
    <small>{source.length}/5000 · Client language: {language === 'pl' ? 'Polish' : language === 'cs' ? 'Czech' : language === 'en' ? 'English' : 'Loading…'}</small>
    {preview && <div><h3>Translation preview</h3><p style={{ whiteSpace: 'pre-wrap' }}>{preview}</p>{translationNeeded && <p>Source changed. Translate again before emailing.</p>}</div>}
    <div className="mr-action-row">
      <AppleButton variant="secondary" disabled={!!busy || !language || language === 'en' || !source.trim()} onClick={() => void run('translate')}>{busy === 'translate' ? 'Translating…' : 'Translate for client'}</AppleButton>
      <AppleButton variant="secondary" disabled={!!busy} onClick={() => void run('save')}>{busy === 'save' ? 'Saving…' : 'Save message'}</AppleButton>
      <AppleButton disabled={!!busy || !source.trim() || !language || translationNeeded} onClick={() => void run('email')}>{busy === 'email' ? 'Emailing…' : 'Save & email client'}</AppleButton>
    </div>
    {language && language !== 'en' && translationNeeded && <p>Translate and review the message before emailing this client.</p>}
    {notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
  </section>;
}

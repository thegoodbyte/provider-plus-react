import { useToast } from '../hooks/useToast';
import Toast from './Toast';
import { apiErrorMessage } from '../utils/apiErrorMessage';
import AnnouncementSchedules, { AnnouncementDateExample } from './AnnouncementSchedules';
import EmailSafetySettings from './EmailSafetySettings';
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import { announcementsApi, communicationsApi } from "../services/api";
import { EmailTemplate } from "../types";
import AppleButton from "./AppleButton";
import "./AnnouncementsPage.css";
import Card, { CardHeader } from "./ui/Card";

type Rule = {
  eventTypes?:string[];
  _id?: string;
  sourceRuleId?: string;
  defaultRule?: Rule | null;
  differsFromDefault?: boolean;
  scheduledFor?: string;
  schedulingError?: string;
  title: string;
  days: number;
  timing: "before_start" | "after_end";
  sendTime: string;
  emailTemplateId: any;
  useRecipientLanguage: boolean;
  active: boolean;
};
type Delivery = {
  _id: string;
  ruleId: string;
  bookingId: string;
  title: string;
  scheduledFor: string;
  status: string;
  clientId?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    language?: string;
  };
  recipient?: string;
  language?: string;
  lastError?: string;
  attemptCount?: number;
  executedAt?: string;
  sentEmailId?: string;
  subject?: string;
  attachments?: { fileName: string }[];
  history: { at: string; status: string; message?: string; actor?: string }[];
};
type Coverage = {
  mode?:Mode; inherited?:Slot[];
  _id: string;
  retreatCode?: string;
  name: string;
  startDate: string;
  enabled: boolean;
  count: number;
  next?: string;
  available: { ruleId: string; at: string }[];
};
type Data = {
  mode?:Mode; inherited?:Slot[]; automation?:{enabled:boolean;paused:boolean};
  coverage?: Coverage[];
  testRecipients?: { bookingId: string; name: string; language: string }[];
  testEmails?: { _id: string; subject: string; to: string[]; status: string; sentAt?: string; createdAt?: string; errorMessage?: string }[];
  rules: Rule[];
  deliveries: Delivery[];
  settings: { enabled: boolean };
  worker?: {
    enabled?: boolean;
    lastFinishedAt?: string;
    lastStartedAt?: string;
    lastError?: string;
  };
};
const newRule = (): Rule => ({
  title: "",
  days: 3,
  timing: "before_start",
  sendTime: "09:00",
  emailTemplateId: "",
  useRecipientLanguage: true,
  active: true,
});
const templateId = (rule: Rule) =>
  typeof rule.emailTemplateId === "string"
    ? rule.emailTemplateId
    : rule.emailTemplateId?._id || "";
const templateLanguage = (template: EmailTemplate) => {
  const language = (template.language || "en").trim().toLowerCase();
  return language === "cs" ? "cz" : language;
};
const languageLabel = (language: string) =>
  ({ en: "English", cz: "Czech", pl: "Polish" })[language] || language.toUpperCase();
export const announcementTiming = (rule: Pick<Rule, "days" | "timing">) =>
  rule.timing === "before_start"
    ? rule.days === 0
      ? "Arrival day"
      : `${rule.days} ${rule.days === 1 ? "day" : "days"} before arrival`
    : rule.days === 0
      ? "Departure day"
      : `${rule.days} ${rule.days === 1 ? "day" : "days"} after the retreat ends`;
const ruleComparison = (rule: Rule, emailName?: string) =>
  `${announcementTiming(rule)} at ${rule.sendTime}, “${rule.title}”, ${
    emailName || "email template unavailable"
  }, ${
    rule.useRecipientLanguage
      ? "recipient language"
      : "fixed template language"
  }, ${rule.active ? "active" : "paused"}`;
const dateLabel = (value?: string) =>
  value
    ? new Intl.DateTimeFormat("en-GB", {
        timeZone: "Europe/Prague",
        day: "numeric",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }).format(new Date(value))
    : "—";
const statusLabel = (status: string) =>
  ({
    scheduled: "Scheduled",
    test_sent: "Test sent — client not emailed",
    processing: "Sending",
    sent: "Sent",
    failed: "Failed",
    uncertain: "Check delivery",
    skipped: "Skipped",
    cancelled: "Cancelled",
  })[status] || status;

function RetreatEmailSetup({data, templates, reload}: {data: Data; templates: EmailTemplate[]; reload: () => Promise<void>}) {
  const [selected, setSelected] = useState('');
  const [ids, setIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [failure, setFailure] = useState('');
  const rows = data.coverage || [];
  const current = rows.find(row => row._id === selected) || rows[0];
  const worker = data.worker;
  const healthy = worker?.enabled && !worker.lastError && worker.lastFinishedAt &&
    Date.now() - Date.parse(worker.lastFinishedAt) < 20 * 60_000;
  const status = (row: Coverage) => !row.count ? 'No schedule' : !row.enabled ? 'Paused' :
    !row.next ? 'No future emails' : healthy ? 'Enabled' : 'Check worker';
  if (!current) return <p>No retreats with upcoming email dates.</p>;
  const available = current.available.filter(option => data.rules.some(rule => rule._id === option.ruleId));
  const prepare = async () => {
    if (saving || current.enabled || !ids.length) return;
    setSaving(true);
    setFailure('');
    try {
      await announcementsApi.prepare(current._id, ids);
      setIds([]);
      setMessage('Schedule saved and paused. Open the retreat to review recipients and enable automatic sending.');
      await reload();
    } catch (error) {
      setFailure(apiErrorMessage(error, 'Could not save this schedule. Refresh and retry.'));
    } finally { setSaving(false); }
  };
  return <section className="my-4 space-y-3 rounded-xl border bg-white p-4" aria-label="Retreat email setup">
    <h2 className="text-lg font-semibold">Sending by retreat</h2>
    <p>{rows.filter(row => row.enabled && row.next).length} of {rows.length} retreats have automatic sending enabled with upcoming emails.</p>
    {!healthy && <p role="alert">Automatic sender needs attention. {worker?.lastError || 'Check the last worker run before enabling delivery.'}</p>}
    <label className="block font-medium">Choose a retreat
      <select className="mt-1 block w-full rounded border p-2" value={current._id} disabled={saving}
        onChange={event => { setSelected(event.target.value); setIds([]); setMessage(''); setFailure(''); }}>
        {rows.map(row => <option key={row._id} value={row._id}>{row.retreatCode || row.name} · {row.startDate.slice(0,10)} · {status(row)}</option>)}
      </select>
    </label>
    <p><strong>{status(current)}</strong> · {current.count} saved emails{current.next && ' · Next date ' + dateLabel(current.next)}</p>
    {!current.enabled && available.length > 0 && <fieldset disabled={saving} className="space-y-2">
      <legend className="font-semibold">Select emails to add · Prague time</legend>
      <p className="text-sm">Only future dates are available. Saving keeps this retreat paused and preserves existing emails.</p>
      {available.map(({ruleId,at}) => {
        const rule = data.rules.find(item => item._id === ruleId)!;
        const template = templates.find(item => item._id === templateId(rule));
        const languages = templates.filter(item => item === template || (template?.templateKey && item.templateKey === template.templateKey))
          .filter(item => item.subject?.trim() && item.bodyText?.trim()).map(templateLanguage);
        const missing = ['cz','pl','en'].filter(language => !languages.includes(language));
        return <label key={ruleId} className="flex items-start gap-3 rounded border p-3">
          <input type="checkbox" disabled={!template} className="mt-1" checked={ids.includes(ruleId)}
            onChange={event => setIds(event.target.checked ? [...ids,ruleId] : ids.filter(id => id !== ruleId))} />
          <span><strong>{rule.title}</strong> · {announcementTiming(rule)}
            <small className="block">{dateLabel(at)} · {template?.name || 'Template unavailable'} · {rule.useRecipientLanguage ? 'Recipient language' : 'Fixed language'}</small>
            {template && rule.useRecipientLanguage && missing.length > 0 &&
              <small className="block font-medium text-amber-800">Missing translations: {missing.map(languageLabel).join(', ')}. These recipients will not receive this email.</small>}
          </span>
        </label>;
      })}
      <AppleButton disabled={saving || !ids.length} onClick={prepare}>Save paused schedule</AppleButton>
    </fieldset>}
    {failure && <p role="alert">{failure}</p>}
    {message && <p role="status">{message}</p>}
    <Link className="inline-block font-semibold text-blue-700 underline" to={`/admin/retreats/${current._id}/announcements`}>
      {current.enabled ? 'Manage schedule and delivery history' : 'Review schedule and enable sending'}
    </Link>
  </section>;
}

const types = {
  regular: "Regular",
  booster: "Booster",
  workshop: "Workshop",
  learning_weekend: "Learning weekend",
};
const modes = { inherit: "Use defaults", custom: "Customize", disabled: "Off" };
type Mode = keyof typeof modes;
type Slot = { ruleId: string; at?: string; past: boolean; title?: string };
function AutomaticSchedule({
  data,
  templates,
  retreatId,
  busy,
  mutate,
}: {
  data: Data;
  templates: EmailTemplate[];
  retreatId?: string;
  busy: boolean;
  mutate: (work: () => Promise<unknown>) => Promise<void>;
}) {
  const [selected, select] = useState("");
  const [pending, confirmAction] = useState("");
  const { enabled, paused } = data.automation!;
  const rows = data.coverage || [];
  const row = rows.find((r) => r._id === selected) || rows[0];
  const mode = retreatId ? data.mode : row?.mode;
  const slots = (retreatId ? data.inherited : row?.inherited) || [];
  const count = (m: Mode) => rows.filter((r) => r.mode === m).length;
  const actions: Record<string, string> = {
    activate: "Turn on automatic sending",
    pause: "Pause all retreat emails",
    resume: "Resume retreat emails",
    inherit: "Use defaults",
    custom: "Customize this retreat",
    disabled: "Turn off for this retreat",
  };
  const hints: Record<string, string> = {
    activate: `This allows real emails for ${count("inherit")} listed retreats and future retreats using defaults. Past dates are skipped. Check translations and email safety first.`,
    pause: "This stops automatic retreat emails, including custom schedules.",
    resume: "Enabled schedules can send again. Missed dates will be skipped.",
    inherit:
      "This replaces local changes with the latest defaults. " +
      (enabled && !paused
        ? "Future dates can send automatically."
        : "Automatic sending is currently off."),
    custom:
      "Your own schedule starts paused. Review the dates and enable sending when ready. Changes to defaults will no longer apply.",
    disabled:
      "Automatic retreat emails stop for this retreat. Delivery history stays available.",
  };
  const apply = () =>
    mutate(async () => {
      if (retreatId) await announcementsApi.changeMode(retreatId, pending);
      else await announcementsApi.automation(pending);
      confirmAction("");
    });
  const action = paused ? "resume" : enabled ? "pause" : "activate";
  return (
    <section
      aria-label="Automatic schedules"
      className="my-4 space-y-4 rounded-xl border bg-white p-4 sm:p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">
            {retreatId ? "Email schedule" : "Automatic schedules"}
          </h2>
          <p className="text-sm">
            {retreatId
              ? "Choose how this retreat handles emails."
              : `${count("inherit")} using defaults · ${count("custom")} custom · ${count("disabled")} off`}
          </p>
        </div>
        {retreatId ? (
          <div className="flex flex-wrap gap-1">
            {(Object.keys(modes) as Mode[]).map((m) => (
              <AppleButton
                key={m}
                size="sm"
                variant={mode === m ? "primary" : "secondary"}
                aria-pressed={mode === m}
                disabled={busy}
                onClick={() => confirmAction(mode === m ? "" : m)}
              >
                {modes[m]}
              </AppleButton>
            ))}
          </div>
        ) : (
          !pending && (
            <div className="flex flex-wrap gap-2">
              {[action, ...(!enabled && !paused ? ["pause"] : [])].map((a) => (
                <AppleButton
                  key={a}
                  variant="secondary"
                  disabled={busy}
                  onClick={() => confirmAction(a)}
                >
                  {actions[a]}
                </AppleButton>
              ))}
            </div>
          )
        )}
      </div>
      {pending && (
        <div role="alert" className="space-y-2 rounded-lg bg-amber-50 p-3">
          <strong>{actions[pending]}?</strong>
          <p>{hints[pending]}</p>
          <div className="flex flex-wrap gap-2">
            <AppleButton disabled={busy} onClick={apply}>
              Confirm
            </AppleButton>
            <AppleButton
              disabled={busy}
              variant="secondary"
              onClick={() => confirmAction("")}
            >
              Cancel
            </AppleButton>
          </div>
        </div>
      )}
      <div className="rounded-lg bg-slate-50 p-3">
        {paused ? (
          <strong>All automatic retreat emails are paused.</strong>
        ) : retreatId && mode === "disabled" ? (
          <strong>Emails are off for this retreat.</strong>
        ) : retreatId && mode === "custom" ? (
          <strong>Only the rules below apply to this retreat.</strong>
        ) : (
          <>
            <strong>
              {enabled
                ? "Automatic sending is on for defaults."
                : "Preview only · Defaults will not send."}
            </strong>
            <p>
              Dates follow arrival and departure automatically. Changes to
              defaults apply to all retreats using them. Custom schedules stay
              independent.
            </p>
          </>
        )}
        {!paused &&
          (!data.worker?.enabled ||
            data.worker.lastError ||
            !data.worker.lastFinishedAt ||
            Date.now() - Date.parse(data.worker.lastFinishedAt) > 1200000) && (
            <p className="text-amber-800">
              Check the automatic sender.{" "}
              {data.worker?.lastError || "No recent successful run."}
            </p>
          )}
        {retreatId && (
          <Link className="text-blue-700 underline" to="/admin/announcements">
            Manage default emails
          </Link>
        )}
      </div>
      {!retreatId &&
        (row ? (
          <label className="block font-medium">
            Preview a retreat
            <select
              className="mt-1 block w-full min-w-0 rounded-lg border p-2"
              value={row._id}
              onChange={(e) => select(e.target.value)}
            >
              {rows.map((r) => (
                <option key={r._id} value={r._id}>
                  {r.retreatCode || r.name} · {r.startDate.slice(0, 10)} ·{" "}
                  {r.mode === "inherit"
                    ? "Defaults"
                    : r.mode === "custom"
                      ? r.enabled
                        ? "Custom"
                        : "Custom (paused)"
                      : "Off"}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>No upcoming retreats or follow-ups.</p>
        ))}
      {mode === "inherit" && (
        <div>
          <h3 className="font-semibold">Email dates · Prague time</h3>
          {!slots.length && <p>No active defaults for this retreat type.</p>}
          {slots.map((slot) => {
            const rule = data.rules.find((r) => r._id === slot.ruleId);
            const template =
              rule && templates.find((t) => t._id === templateId(rule));
            const languages = templates
              .filter(
                (t) =>
                  t === template ||
                  (template?.templateKey &&
                    t.templateKey === template.templateKey),
              )
              .filter((t) => t.subject?.trim() && t.bodyText?.trim())
              .map(templateLanguage);
            const missing = ["cz", "pl", "en"].filter(
              (l) => !languages.includes(l),
            );
            return (
              <div
                key={slot.ruleId}
                className="flex flex-wrap items-center justify-between gap-2 border-b py-3"
              >
                <div>
                  <strong>{slot.title || rule?.title}</strong>
                  {rule && (
                    <p className="text-sm">{announcementTiming(rule)}</p>
                  )}
                  {rule && !template && (
                    <p role="alert">Template unavailable</p>
                  )}
                  {template &&
                    rule?.useRecipientLanguage &&
                    !!missing.length && (
                      <p className="text-sm text-amber-800">
                        Missing {missing.map(languageLabel).join(", ")}. These
                        recipients will be skipped.
                      </p>
                    )}
                </div>
                <span>
                  {slot.at ? dateLabel(slot.at) : "Check retreat dates"}
                  {slot.past ? " · Past date" : ""}
                </span>
              </div>
            );
          })}
        </div>
      )}
      {!retreatId && row && (
        <Link
          className="block text-blue-700 underline"
          to={`/admin/retreats/${row._id}/announcements`}
        >
          View or change this retreat’s schedule →
        </Link>
      )}
      {!retreatId &&
        !data.rules.some(
          (r) =>
            r.active &&
            r.timing === "after_end" &&
            !/^test$/i.test(r.title.trim()),
        ) && (
          <p>
            No follow-up emails yet. Choose “Add announcement” and “After the
            retreat ends” to create one.
          </p>
        )}
    </section>
  );
}

const AnnouncementsPage: React.FC<{ retreatId?: string }> = ({ retreatId }) => {
  const { toast, showError, dismiss } = useToast();
  const [scheduledTab, setScheduledTab] = useState(false);
  const [data, setData] = useState<Data | null>(null);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [templateSearch, setTemplateSearch] = useState("");
  const [templateLanguageFilter, setTemplateLanguageFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [testBookingId, setTestBookingId] = useState('');
  const [testMessage, setTestMessage] = useState('');
  const [editor, setEditor] = useState<Rule | null>(null);
  const [step, setStep] = useState(0);
  const [view, setView] = useState("schedule");
  const [preview, setPreview] = useState<{
    subject: string;
    bodyText: string;
    language: string;
    attachmentAssetIds: string[];
    deliveryStatus?: string;
  } | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const previewRef = useRef<HTMLDialogElement>(null);
  const requestVersion = useRef(0);
  const load = useCallback(async () => {
    const version = ++requestVersion.current;
    setLoading(true);
    setError("");
    try {
      const [schedule, emailTemplates] = await Promise.all([
        announcementsApi.get(retreatId),
        communicationsApi.getTemplates(),
      ]);
      if (version !== requestVersion.current) return;
      setData(schedule.data);
      setTemplates(
        (emailTemplates.data || []).filter(
          (item: EmailTemplate) => item.active !== false,
        ),
      );
    } catch (caught: any) {
      if (version === requestVersion.current)
        setError(
          apiErrorMessage(caught, "Could not load announcements. Please try again."),
        );
    } finally {
      if (version === requestVersion.current) setLoading(false);
    }
  }, [retreatId]);
  useEffect(() => {
    setData(null);
    setTestBookingId('');
    setTestMessage('');
    setEditor(null);
    setPreview(null);
    void load();
    return () => {
      requestVersion.current++;
    };
  }, [load]);
  useEffect(() => {
    if (editor) dialogRef.current?.showModal();
    else dialogRef.current?.close();
  }, [editor]);
  useEffect(() => {
    if (preview) previewRef.current?.showModal();
    else previewRef.current?.close();
  }, [preview]);
  const mutate = async (work: () => Promise<unknown>) => {
    setBusy(true);
    setError("");
    try {
      await work();
      await load();
    } catch (caught: any) {
      showError(
        apiErrorMessage(caught, "Could not save this announcement."),
      );
    } finally {
      setBusy(false);
    }
  };
  const selectedTemplate = templates.find(
    (item) => item._id === (editor ? templateId(editor) : ""),
  );
  const templateLanguages = Array.from(new Set(templates.map(templateLanguage))).sort();
  const filteredTemplates = templates.filter((template) =>
    (!templateLanguageFilter || templateLanguage(template) === templateLanguageFilter) &&
    [template.name, template.subject].some((value) =>
      value?.toLowerCase().includes(templateSearch.trim().toLowerCase()),
    ),
  );
  const selectedTemplateOutsideFilter = selectedTemplate &&
    !filteredTemplates.some((template) => template._id === selectedTemplate._id);
  const rules = useMemo(
    () =>
      [...(data?.rules || [])].sort((a, b) =>
        a.timing !== b.timing
          ? a.timing === "before_start"
            ? -1
            : 1
          : a.timing === "before_start"
            ? b.days - a.days
            : a.days - b.days,
      ),
    [data],
  );
  const attention = (data?.deliveries || []).filter((row) =>
    ["failed", "uncertain"].includes(row.status),
  );
  const rows = (data?.deliveries || []).filter((row) =>
    view === "upcoming"
      ? ["scheduled", "processing", "test_sent"].includes(row.status)
      : view === "attention"
        ? ["failed", "uncertain"].includes(row.status)
        : !["scheduled", "processing", "test_sent"].includes(row.status),
  );
  const edit = (rule = newRule()) => {
    setError("");
    setTemplateSearch("");
    setTemplateLanguageFilter("");
    setEditor({ ...rule, emailTemplateId: templateId(rule) });
    setStep(0);
  };
  const restoreDefaults = () => {
    if (!retreatId) return;
    const confirmed = window.confirm(
      "Restore the global defaults for this retreat? This replaces customized copies of default announcements, adds missing defaults, keeps retreat-only announcements, and does not resend past emails.",
    );
    if (confirmed)
      void mutate(() => announcementsApi.restoreDefaults(retreatId));
  };
  const save = () =>
    mutate(async () => {
      if (!editor) return;
      await announcementsApi.save(retreatId, editor._id, editor);
      setEditor(null);
    });
  const previewDelivery = async (row: Delivery) => {
    setBusy(true);
    setError("");
    try {
      const response = await announcementsApi.preview(
        row.ruleId,
        row.bookingId,
      );
      setPreview(response.data);
    } catch (caught: any) {
      setError(
        apiErrorMessage(caught, "Could not preview this email."),
      );
    } finally {
      setBusy(false);
    }
  };
  const viewEmailLog = async (row: Delivery) => {
    setBusy(true);
    setError("");
    try {
      const response = row.sentEmailId
        ? await communicationsApi.getSentEmail(row.sentEmailId)
        : await communicationsApi.getSentEmails({
            relatedEntityType: "retreat_announcement",
            relatedEntityId: row._id,
          });
      const email: any = Array.isArray(response.data)
        ? response.data[0]
        : response.data;
      if (!email) {
        setError(
          "No email log was recorded. Check the sending mailbox before resolving an interrupted delivery.",
        );
        return;
      }
      setPreview({
        subject: email.subject,
        bodyText: email.bodyText,
        language: row.language || "",
        attachmentAssetIds: email.attachments || [],
        deliveryStatus:
          email.status + (email.errorMessage ? ` · ${email.errorMessage}` : ""),
      });
    } catch (caught: any) {
      setError(
        apiErrorMessage(caught, "Could not load the email log."),
      );
    } finally {
      setBusy(false);
    }
  };
  const sendTest = (rule: Rule) => mutate(async () => {
    setTestMessage('');
    const result = await announcementsApi.sendTest(rule._id!, testBookingId);
    if (result.data.status !== 'sent') throw new Error(result.data.error || 'The test email could not be sent. Check the email log.');
    setTestMessage(`Test email sent to ${result.data.recipient.join(', ')}. No client was emailed and the live schedule is unchanged.`);
  });
  const workerRecent =
    data?.worker?.lastFinishedAt &&
    Date.now() - new Date(data.worker.lastFinishedAt).getTime() < 20 * 60_000;
  return (
    <section className="announcements">
      <Toast toast={toast} onDismiss={dismiss} />
      {retreatId ? <Card><CardHeader className="!mb-0 flex-col xl:flex-row" title="Announcements"
        subtitle="What each participant receives, before arrival and after the retreat."
        action={<div className="flex min-w-0 flex-wrap items-center gap-2">
          <nav className="flex flex-wrap gap-1" aria-label="Announcement views"><AppleButton size="sm" variant={!scheduledTab ? 'primary' : 'secondary'} aria-pressed={!scheduledTab} onClick={() => setScheduledTab(false)}>Announcement rules</AppleButton><AppleButton size="sm" variant={scheduledTab ? 'primary' : 'secondary'} aria-pressed={scheduledTab} onClick={() => setScheduledTab(true)}>Scheduled deliveries</AppleButton></nav>
          <EmailSafetySettings compact />
          {(!data?.mode || data.mode==="custom") && <AppleButton disabled={loading || busy || !data} onClick={() => edit()}>+ Add announcement</AppleButton>}
        </div>} /></Card> : <header className="announcement-header">
        <div>
          <span className="announcement-eyebrow">RETREAT COMMUNICATIONS</span>
          <h1>{retreatId ? "Announcements" : "Announcement schedule"}</h1>
          <p>
            {retreatId
              ? "What each participant receives, before arrival and after the retreat."
              : "Set the timing once for all retreats. Preview exact dates below."}
          </p>
        </div>
        <AppleButton
          disabled={loading || busy || !data}
          onClick={() => edit()}
        >
          + Add announcement
        </AppleButton>
      </header>}
      {!retreatId && <nav className="announcement-tabs" aria-label="Announcement views"><AppleButton size="sm" variant={!scheduledTab ? 'primary' : 'secondary'} aria-pressed={!scheduledTab} onClick={() => setScheduledTab(false)}>Announcement rules</AppleButton><AppleButton size="sm" variant={scheduledTab ? 'primary' : 'secondary'} aria-pressed={scheduledTab} onClick={() => setScheduledTab(true)}>Scheduled deliveries</AppleButton></nav>}
      {scheduledTab && <AnnouncementSchedules retreatId={retreatId} />}
      <div hidden={scheduledTab}>
      {!retreatId && <EmailSafetySettings compact />}
      {data?.automation && <AutomaticSchedule key={retreatId} {...{data,templates,retreatId,busy,mutate}} />}
      {!retreatId && !data?.automation && data?.coverage && <RetreatEmailSetup data={data} templates={templates} reload={load} />}
      {!retreatId && data && <h2 className="text-lg font-semibold">Reusable defaults</h2>}
      {testMessage && <p role="status" className="announcement-help">{testMessage}</p>}
      {error && (
        <div role="alert" className="announcement-error">
          {error} {!editor && <AppleButton variant="secondary" onClick={load}>Reload</AppleButton>}
        </div>
      )}
      {loading && <p role="status">Loading announcements…</p>}
      {retreatId && data && (!data.mode || data.mode==="custom") && <div className="announcement-control-bar"><div><strong>Test an announcement</strong><p>Choose whose language and booking details to preview. Every test goes only to the configured safety inbox, even with safety mode off.</p><label>Sample participant<select aria-label="Sample participant" value={testBookingId} onChange={event => setTestBookingId(event.target.value)}><option value="">Choose a participant</option>{(data.testRecipients || []).map(person => <option key={person.bookingId} value={person.bookingId}>{person.name} ({person.language})</option>)}</select></label></div></div>}
      {data && (
        <>
          {retreatId && (!data.mode || data.mode==="custom") && (
            <div className="announcement-control-bar">
              <div>
                <strong>
                  {data.settings.enabled
                    ? "Automatic sending enabled"
                    : "Automatic sending paused"}
                </strong>
                <p>
                  {data.worker?.lastError
                    ? `Worker needs attention: ${data.worker.lastError}`
                    : !data.worker?.enabled
                      ? "Cron not enabled yet"
                      : workerRecent
                        ? "Cron is running"
                        : "Cron check overdue"}{" "}
                  · Last completed check:{" "}
                  {dateLabel(data.worker?.lastFinishedAt)}
                </p>
              </div>
              <AppleButton variant="secondary"
                disabled={
                  busy ||
                  loading ||
                  (!data.settings.enabled && !rules.some((rule) => rule.active))
                }
                onClick={() =>
                  mutate(() =>
                    announcementsApi.setEnabled(
                      retreatId,
                      !data.settings.enabled,
                    ),
                  )
                }
              >
                {data.settings.enabled
                  ? "Pause sending"
                  : "Enable automatic sending"}
              </AppleButton>
            </div>
          )}
          <div className="announcement-help">
            Times are in <strong>Europe/Prague</strong>. Recipients: confirmed,
            checked-in and checked-out bookings. Cancelled and pending bookings
            are excluded. Past announcements are not sent when you first apply a
            schedule.
          </div>
          {retreatId && (
            <nav className="announcement-views" aria-label="Announcement views">
              {[
                ["schedule", "Schedule setup"],
                ["upcoming", "Upcoming"],
                ["history", "History"],
                ["attention", `Needs attention (${attention.length})`],
              ].map(([id, label]) => (
                <AppleButton
                  key={id}
                  size="sm"
                  variant={view === id ? 'primary' : 'secondary'}
                  aria-pressed={view === id}
                  onClick={() => setView(id)}
                >
                  {label}
                </AppleButton>
              ))}
            </nav>
          )}
          {(!data.mode || data.mode==="custom") && (view === "schedule" || !retreatId) && (
            <>
              {retreatId && (
                <div className="announcement-toolbar">
                  <AppleButton variant="secondary"
                    disabled={busy || loading}
                    onClick={() =>
                      mutate(() => announcementsApi.applyDefaults(retreatId))
                    }
                  >
                    Add missing defaults
                  </AppleButton>
                  <AppleButton variant="secondary"
                    disabled={busy || loading}
                    onClick={restoreDefaults}
                  >
                    Restore defaults
                  </AppleButton>
                  <AppleButton variant="secondary"
                    disabled={busy || loading}
                    onClick={() =>
                      mutate(() => announcementsApi.generate(retreatId))
                    }
                  >
                    Refresh recipient schedule
                  </AppleButton>
                  <Link to="/admin/announcements">
                    Edit default schedule ↗
                  </Link>
                  <p>
                    “Add missing defaults” leaves existing rules alone. “Restore
                    defaults” replaces copied default rules with the current
                    global values; retreat-only rules stay unchanged.
                  </p>
                </div>
              )}
              {!rules.length && (
                <div className="announcement-empty">
                  <h2>Your timeline starts here</h2>
                  <p>
                    Add arrival instructions before the retreat, then a
                    thank-you email or group-call invitation afterwards.
                  </p>
                  <AppleButton variant="secondary" disabled={busy} onClick={() => edit()}>
                    Create first announcement
                  </AppleButton>
                </div>
              )}
              <ol className="announcement-timeline">
                {rules.map((rule) => {
                  const template = templates.find(
                    (item) => item._id === templateId(rule),
                  );
                  const defaultTemplate = rule.defaultRule
                    ? templates.find(
                        (item) =>
                          item._id === templateId(rule.defaultRule!),
                      )
                    : undefined;
                  const deliveries = (data.deliveries || []).filter(
                    (row) => row.ruleId === rule._id,
                  );
                  const next = deliveries.find(
                    (row) => row.status === "scheduled",
                  );
                  return (
                    <li
                      key={rule._id}
                      className={rule.active ? "" : "announcement-paused"}
                    >
                      <div className="announcement-day">
                        <span>
                          {rule.timing === "before_start"
                            ? "BEFORE / ARRIVAL"
                            : "AFTER / DEPARTURE"}
                        </span>
                        <strong>{announcementTiming(rule)}</strong>
                        <small>{rule.sendTime} · Prague time</small>
                      </div>
                      <article>
                        <div className="announcement-card-heading">
                          <h2>{rule.title}</h2>
                          {!retreatId && <small>{/^test$/i.test(rule.title.trim())?'Excluded from automatic schedules':rule.eventTypes?.map(t=>types[t as keyof typeof types]).join(', ') || 'All retreat types'}</small>}
                          <span className="announcement-badge">
                            {rule.active ? "Active" : "Paused"}
                          </span>
                        </div>
                        {rule.schedulingError && (
                          <p className="announcement-error">
                            {rule.schedulingError}
                          </p>
                        )}
                        <p>
                          Send email:{" "}
                          <strong>
                            {template?.name ||
                              rule.emailTemplateId?.name ||
                              "Template unavailable"}
                          </strong>
                        </p>
                        <p>
                          {rule.useRecipientLanguage
                            ? "Each recipient’s preferred language"
                            : `Selected template language: ${(template?.language || "").toUpperCase()}`}{" "}
                          · {template?.attachmentAssetIds?.length || 0}{" "}
                          attachments
                        </p>
                        {retreatId && rule.defaultRule && (
                          <div className="announcement-help" role="status">
                            <strong>
                              {rule.differsFromDefault
                                ? "Customized from the global default"
                                : "Matches the global default"}
                            </strong>
                            {rule.differsFromDefault && (
                              <div>
                                <div>
                                  Retreat: {ruleComparison(rule, template?.name)}
                                </div>
                                <div>
                                  Default: {ruleComparison(
                                    rule.defaultRule,
                                    defaultTemplate?.name ||
                                      rule.defaultRule.emailTemplateId?.name,
                                  )}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                        {retreatId && !rule.defaultRule && !rule.sourceRuleId && (
                          <p className="announcement-help">
                            Retreat-only announcement · no global default
                          </p>
                        )}
                        {retreatId && (
                          <p>
                            {`Send date: ${dateLabel(rule.scheduledFor || next?.scheduledFor)}`}{" "}
                            ·{" "}
                            {next
                              ? "Recipients scheduled"
                              : "No pending recipients"}{" "}
                            ·{" "}
                            {
                              deliveries.filter((row) => row.status === "sent")
                                .length
                            }{" "}
                            sent ·{" "}
                            {
                              deliveries.filter((row) =>
                                ["failed", "uncertain"].includes(row.status),
                              ).length
                            }{" "}
                            need attention
                          </p>
                        )}
                        {retreatId && deliveries.some(row => row.status === 'skipped') && (
                          <p className="announcement-error">
                            {deliveries.filter(row => row.status === 'skipped').length} skipped recipients. Check History for the reason. To reschedule recipients who were never sent an email, edit this announcement to a future time and refresh the recipient schedule.{' '}
                            <AppleButton variant="secondary" onClick={() => setView('history')}>View skipped recipients</AppleButton>
                          </p>
                        )}
                        <div className="announcement-actions">{retreatId && <AppleButton variant="secondary" disabled={busy || !testBookingId} onClick={() => sendTest(rule)}>Send test to safety inbox</AppleButton>}
                          <AppleButton variant="secondary"
                            disabled={busy || loading}
                            onClick={() => edit(rule)}
                          >
                            Edit announcement
                          </AppleButton>
                          <AppleButton variant="secondary"
                            disabled={busy || loading}
                            onClick={() =>
                              mutate(() =>
                                announcementsApi.setRuleActive(
                                  retreatId,
                                  rule._id!,
                                  !rule.active,
                                ),
                              )
                            }
                          >
                            {rule.active
                              ? "Pause announcement"
                              : "Resume announcement"}
                          </AppleButton>
                        </div>
                      </article>
                    </li>
                  );
                })}
              </ol>
            </>
          )}
          {retreatId && view === 'history' && !!data?.testEmails?.length && <section><h2>Test email history</h2>{data.testEmails.map(email => <article className="announcement-delivery" key={email._id}><strong>{email.subject}</strong><p>Test only · {email.to.join(', ')} · {email.status} · {dateLabel(email.sentAt || email.createdAt)}</p>{email.errorMessage && <p className="announcement-error">{email.errorMessage}</p>}</article>)}</section>}
      {retreatId && view !== "schedule" && (
            <div className="announcement-deliveries">
              {!rows.length && (
                <p className="announcement-empty">
                  {view === "attention"
                    ? "No delivery issues recorded."
                    : "No announcements in this view."}
                </p>
              )}
              {rows.map((row) => {
                const rule = rules.find((item) => item._id === row.ruleId);
                return (
                  <article key={row._id} className="announcement-delivery">
                    <div className="announcement-card-heading">
                      <div>
                        <h2>{row.title}</h2>
                        <p>
                          {dateLabel(row.scheduledFor)}
                          {rule && ` · ${announcementTiming(rule)}`}
                        </p>
                      </div>
                      <span className={`announcement-badge ${row.status}`}>
                        {row.status === "scheduled" &&
                        (!data.settings.enabled || !rule?.active)
                          ? "Paused"
                          : statusLabel(row.status)}
                      </span>
                    </div>
                    <p>
                      <strong>
                        {[row.clientId?.firstName, row.clientId?.lastName]
                          .filter(Boolean)
                          .join(" ") || "Client"}
                      </strong>{" "}
                      ·{" "}
                      {row.recipient ||
                        row.clientId?.email ||
                        "No email address"}{" "}
                      ·{" "}
                      {(
                        row.language ||
                        (rule?.useRecipientLanguage
                          ? row.clientId?.language
                          : rule?.emailTemplateId?.language) ||
                        "Template language"
                      ).toUpperCase()}
                    </p>
                    {row.lastError && (
                      <p className="announcement-error">{row.lastError}</p>
                    )}
                    <div className="announcement-actions">
                      {row.status === "scheduled" && (
                        <AppleButton variant="secondary"
                          disabled={busy}
                          onClick={() => previewDelivery(row)}
                        >
                          Preview for recipient
                        </AppleButton>
                      )}
                      {row.status === "failed" && (
                        <AppleButton variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            mutate(() =>
                              announcementsApi.updateDelivery(row._id, "retry"),
                            )
                          }
                        >
                          Retry delivery
                        </AppleButton>
                      )}
                      {["scheduled", "failed", "uncertain", "test_sent"].includes(
                        row.status,
                      ) && (
                        <AppleButton variant="secondary"
                          disabled={busy}
                          onClick={() =>
                            mutate(() =>
                              announcementsApi.updateDelivery(
                                row._id,
                                "cancel",
                              ),
                            )
                          }
                        >
                          Cancel delivery
                        </AppleButton>
                      )}
                      {row.status === "uncertain" && (
                        <AppleButton variant="secondary"
                          disabled={busy}
                          onClick={() => {
                            if (
                              window.confirm(
                                "Have you checked the email log and confirmed this email was sent?",
                              )
                            )
                              void mutate(() =>
                                announcementsApi.updateDelivery(
                                  row._id,
                                  "confirm_sent",
                                ),
                              );
                          }}
                        >
                          Confirm already sent
                        </AppleButton>
                      )}
                    </div>
                    {["sent", "uncertain"].includes(row.status) && (
                      <AppleButton variant="secondary" disabled={busy} onClick={() => viewEmailLog(row)}>
                        View email log
                      </AppleButton>
                    )}
                    <details>
                      <summary>
                        Delivery log · {row.attemptCount || 0} attempts
                      </summary>
                      {row.sentEmailId && (
                        <p>Email log ID: {row.sentEmailId}</p>
                      )}
                      {row.subject && <p>Subject: {row.subject}</p>}
                      {!!row.attachments?.length && (
                        <p>
                          Attachments:{" "}
                          {row.attachments
                            .map((item) => item.fileName)
                            .join(", ")}
                        </p>
                      )}
                      {(row.history || []).map((entry, index) => (
                        <p key={index}>
                          {dateLabel(entry.at)} · {statusLabel(entry.status)}
                          {entry.message && ` · ${entry.message}`}
                          {entry.actor && ` · ${entry.actor}`}
                        </p>
                      ))}
                    </details>
                  </article>
                );
              })}
            </div>
          )}
        </>
      )}
      </div>
      <dialog
        ref={dialogRef}
        className="announcement-dialog"
        onCancel={() => setEditor(null)}
        aria-labelledby="announcement-wizard-title"
      >
        {editor && (
          <>
            <div className="announcement-card-heading">
              <h2 id="announcement-wizard-title">
                {editor._id ? "Edit announcement" : "Add announcement"}
              </h2>
              <AppleButton
                variant="ghost"
                size="sm"
                aria-label="Close wizard"
                disabled={busy}
                onClick={() => setEditor(null)}
              >
                ×
              </AppleButton>
            </div>
            <ol className="announcement-wizard-steps">
              {["When", "Email", "Review"].map((label, index) => (
                <li
                  key={label}
                  aria-current={index === step ? "step" : undefined}
                >
                  {index + 1}. {label}
                </li>
              ))}
            </ol>
            {error && (
              <p role="alert" className="announcement-error">
                {error}
              </p>
            )}
            <div className="announcement-sentence">
              {announcementTiming(editor)} at {editor.sendTime}, send{" "}
              <strong>{selectedTemplate?.name || "your chosen email"}</strong>.
            </div>
            <AnnouncementDateExample retreatId={retreatId} timing={editor.timing} days={editor.days} sendTime={editor.sendTime} />
            {step === 0 && (
              <div className="announcement-fields">
                <label>
                  Number of days
                  <input
                    autoFocus
                    type="number"
                    min="0"
                    max="365"
                    step="1"
                    list="announcement-days"
                    value={editor.days}
                    onChange={(event) =>
                      setEditor({ ...editor, days: Number(event.target.value) })
                    }
                  />
                </label>
                <datalist id="announcement-days">
                  {[0, 1, 3, 5, 7, 10, 14, 30, 35, 45].map((day) => (
                    <option key={day} value={day} />
                  ))}
                </datalist>
                <label>
                  Before or after
                  <select
                    value={editor.timing}
                    onChange={(event) =>
                      setEditor({
                        ...editor,
                        timing: event.target.value as Rule["timing"],
                      })
                    }
                  >
                    <option value="before_start">
                      Before the retreat starts
                    </option>
                    <option value="after_end">After the retreat ends</option>
                  </select>
                </label>
                <label>
                  Send at (Prague time)
                  <input
                    type="time"
                    value={editor.sendTime}
                    onChange={(event) =>
                      setEditor({ ...editor, sendTime: event.target.value })
                    }
                  />
                </label>
                {!retreatId && <fieldset><legend>Apply to retreat types</legend>
                  {Object.entries(types).map(([id,label])=>{
                    const chosen=editor.eventTypes || Object.keys(types);
                    return <label key={id}><input type="checkbox" checked={chosen.includes(id)} disabled={chosen.length===1 && chosen.includes(id)}
                      onChange={e=>setEditor({...editor,eventTypes:e.target.checked?[...chosen,id]:chosen.filter(t=>t!==id)})}/>{label}</label>
                  })}</fieldset>}
                <p>
                  0 days before = arrival day. 0 days after = departure day. Use
                  any number from 0 to 365.
                </p>
              </div>
            )}
            {step === 1 && (
              <div className="announcement-fields">
                <label>
                  Action
                  <select value="email" onChange={() => {}}>
                    <option value="email">Send an email</option>
                  </select>
                </label>
                <label>
                  Search email templates
                  <input
                    type="search"
                    placeholder="Search by name or subject"
                    value={templateSearch}
                    onChange={(event) => setTemplateSearch(event.target.value)}
                  />
                </label>
                <label>
                  Template language
                  <select
                    value={templateLanguageFilter}
                    onChange={(event) => setTemplateLanguageFilter(event.target.value)}
                  >
                    <option value="">All languages</option>
                    {templateLanguages.map((language) => (
                      <option key={language} value={language}>{languageLabel(language)}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Email template
                  <select
                    value={templateId(editor)}
                    onChange={(event) => {
                      const selected = templates.find(
                        (item) => item._id === event.target.value,
                      );
                      setEditor({
                        ...editor,
                        emailTemplateId: event.target.value,
                        title: editor.title || selected?.name || "",
                      });
                    }}
                  >
                    <option value="">Choose an email template</option>
                    {selectedTemplateOutsideFilter && (
                      <option value={selectedTemplate._id}>
                        {selectedTemplate.name} ({templateLanguage(selectedTemplate).toUpperCase()}) — current selection
                      </option>
                    )}
                    {filteredTemplates.map((template) => (
                      <option value={template._id} key={template._id}>
                        {template.name} ({template.language?.toUpperCase()})
                      </option>
                    ))}
                  </select>
                </label>
                <p role="status">
                  {filteredTemplates.length === 0
                    ? "No email templates match. Try another search or language."
                    : `${filteredTemplates.length} matching email ${filteredTemplates.length === 1 ? "template" : "templates"}.`}
                  {selectedTemplateOutsideFilter && " Your selected template is kept even though it does not match these filters."}
                </p>
                <p>
                  <Link
                    to="/admin/communications"
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Manage email templates and PDF attachments ↗
                  </Link>
                </p>
                <label>
                  Announcement name
                  <input
                    value={editor.title}
                    maxLength={160}
                    onChange={(event) =>
                      setEditor({ ...editor, title: event.target.value })
                    }
                  />
                </label>
                <label className="announcement-checkbox">
                  <input
                    type="checkbox"
                    checked={editor.useRecipientLanguage}
                    onChange={(event) =>
                      setEditor({
                        ...editor,
                        useRecipientLanguage: event.target.checked,
                      })
                    }
                  />
                  Use each recipient’s preferred language
                </label>
                <p>
                  Uses matching translations of the selected template. Missing
                  translations appear in Needs attention; we never silently
                  switch languages.
                </p>
                {selectedTemplate && (
                  <details open>
                    <summary>
                      Template preview ·{" "}
                      {selectedTemplate.attachmentAssetIds?.length || 0}{" "}
                      attachments
                    </summary>
                    <strong>{selectedTemplate.subject}</strong>
                    <pre>{selectedTemplate.bodyText}</pre>
                    <small>
                      Placeholders are filled for each participant. Manage PDFs
                      and other attachments in the email template.
                    </small>
                  </details>
                )}
              </div>
            )}
            {step === 2 && (
              <div className="announcement-review">
                <h3>{editor.title}</h3>
                <p>
                  {editor.useRecipientLanguage
                    ? "Each recipient receives the matching language version."
                    : `Everyone receives the selected ${selectedTemplate?.language?.toUpperCase()} template.`}
                </p>
                <p>
                  {selectedTemplate?.attachmentAssetIds?.length || 0}{" "}
                  attachments on the selected template. Translations use their
                  own attachments.
                </p>
                <p>
                  {retreatId
                    ? "Applies only to this retreat. Already sent emails remain in history."
                    : "Saved to the default schedule. Retreats using defaults update automatically."}
                </p>
                <p>
                  Saving does not send an email now. Automatic sending must be
                  enabled for the retreat and the cron worker.
                </p>
              </div>
            )}
            <footer>
              <AppleButton
                variant="secondary"
                disabled={busy}
                onClick={() => (step ? setStep(step - 1) : setEditor(null))}
              >
                {step ? "Back" : "Cancel"}
              </AppleButton>
              {step < 2 ? (
                <AppleButton
                  disabled={
                    step === 0
                      ? !Number.isInteger(editor.days) ||
                        editor.days < 0 ||
                        editor.days > 365 ||
                        !editor.sendTime
                      : !selectedTemplate || !editor.title.trim()
                  }
                  onClick={() => setStep(step + 1)}
                >
                  Continue
                </AppleButton>
              ) : (
                <AppleButton
                  disabled={busy}
                  onClick={save}
                >
                  {busy ? "Saving…" : "Save announcement"}
                </AppleButton>
              )}
            </footer>
          </>
        )}
      </dialog>
      <dialog
        ref={previewRef}
        className="announcement-dialog"
        onCancel={() => setPreview(null)}
        aria-label="Recipient email preview"
      >
        {preview && (
          <>
            <div className="announcement-card-heading">
              <h2>Recipient preview · {preview.language.toUpperCase()}</h2>
              <AppleButton variant="secondary" onClick={() => setPreview(null)}>Close preview</AppleButton>
            </div>
            <h3>{preview.subject}</h3>
            {preview.deliveryStatus && (
              <p>Email provider status: {preview.deliveryStatus}</p>
            )}
            <pre>{preview.bodyText}</pre>
            <p>{preview.attachmentAssetIds.length} attachments</p>
          </>
        )}
      </dialog>
    </section>
  );
};
export default AnnouncementsPage;

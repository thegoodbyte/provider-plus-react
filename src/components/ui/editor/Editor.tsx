import React, { ReactNode } from 'react';
import { ArrowLeft } from 'lucide-react';
import AppleButton from '../../AppleButton';
import Modal from '../Modal';
import './Editor.css';

type PageProps = {
  title: string;
  busy: boolean;
  onCancel: () => void;
  children: ReactNode;
};

export function EditorPage({ title, busy, onCancel, children }: PageProps) {
  return (
    <div className="booking-editor-page">
      <header className="booking-editor-header">
        <AppleButton variant="ghost" disabled={busy} aria-label="Back" onClick={onCancel}>
          <ArrowLeft size={24} />
        </AppleButton>
        <h1>{title}</h1>
        <AppleButton variant="ghost" disabled={busy} onClick={onCancel}>
          Cancel
        </AppleButton>
      </header>
      <div className="booking-editor-page-body">{children}</div>
    </div>
  );
}

type LayoutProps = {
  children: ReactNode;
  summaryLabel: string;
  summary: ReactNode;
  compactLabel: string;
  compactValue: ReactNode;
  submitLabel: string;
  disabled: boolean;
};

// Both breakpoints use the same submit button and the enclosing form's native validation.
export function EditorLayout({
  children,
  summaryLabel,
  summary,
  compactLabel,
  compactValue,
  submitLabel,
  disabled,
}: LayoutProps) {
  return (
    <div className="booking-editor-layout">
      <div className="booking-editor-main">{children}</div>
      <div className="editor-actions">
        <aside className="booking-editor-summary" aria-label={summaryLabel}>
          <div className="booking-summary-details">
            <h2>Summary</h2>
            {summary}
          </div>
        </aside>
        <div className="booking-editor-bottom">
          <small>{compactLabel}</small>
          <strong>{compactValue}</strong>
        </div>
        <AppleButton type="submit" disabled={disabled} className="booking-editor-submit">
          {submitLabel}
        </AppleButton>
      </div>
    </div>
  );
}

type RecordProps = {
  icon: ReactNode;
  title: ReactNode;
  detail: ReactNode;
  children?: ReactNode;
  iconClass?: string;
};
export function SelectedRecord({ icon, title, detail, children, iconClass = '' }: RecordProps) {
  return (
    <div className="booking-selection">
      <span className={`booking-avatar ${iconClass}`} aria-hidden="true">
        {icon}
      </span>
      <div>
        <strong>{title}</strong>
        <small>{detail}</small>
      </div>
      {children}
    </div>
  );
}

export function EditorDialog(props: Omit<React.ComponentProps<typeof Modal>, 'size'>) {
  return <Modal {...props} size="sm" />;
}

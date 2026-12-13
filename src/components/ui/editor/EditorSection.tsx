import React from 'react';
export default function EditorSection({
  number,
  title,
  children,
}: {
  number: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="booking-editor-section" aria-label={title}>
      <h2>
        <span aria-hidden="true">{number}</span>
        {title}
      </h2>
      <div className="booking-editor-section-content">{children}</div>
    </section>
  );
}

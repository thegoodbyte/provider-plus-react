# Retreat Engine design system — PPVC-1071

`tokens.json` is the source of truth for palette, typography, control geometry and surfaces. `tokens.css` is generated (`npm run design:generate`);
Tailwind's standard neutral families and existing `apple.*` aliases and the Ant Design ConfigProvider consume the same tokens.
The existing PPVC-1002 `components/ui` kit is canonical; do not add another kit or copy a demo.

Use AppleButton (primary/secondary/ghost/danger), AppleInput, ui/Card, ui/Table, ui/Badge,
ui/Modal and EmptyState. Primary actions are blue; danger actions are soft red; status tones
retain business meaning. Success means completed/cleared, warning means pending/balance due,
critical means an actual error/overdue condition, info covers informational credit/overpayment.
Never choose a status or change its label based on its color. Status text/icons remain required.
Use Badge.colorClassName for genuine extra workflow states; it intentionally preserves their palette.

The administrative shell, plain form fields, legacy primary utility buttons and existing tables
have scoped compatibility adapters. No canvas/calendar/clinical evidence colors are globally
reclassified. Complex widgets use Ant Design tokens; popup portals inherit the same theme.
Native checkboxes/radios/range/file/color/hidden controls and Ant internal inputs (including
classless inputs inside compound date/number/prefix controls) are excluded
from the generic text-field adapter. A specialized native field can opt out with data-re-unstyled.
Printing retains white backgrounds. Disabled/loading/read-only, reduced motion and keyboard
focus are preserved. Mobile action targets are at least44px for the shared button.

`npm run design:check` verifies generated tokens and rejects growth in raw native buttons relative
to the explicit legacy inventory. `npm run design:inventory` reports the remaining debt; this is
an adoption guard, not a claim that every legacy widget has been rewritten. Reduce the inventory
when migrating a page. Updating the baseline is an explicit migration decision, not a workaround.
New UI should not use a raw button or literal brand color. Prefer existing semantic primitives.

Local interactive reference: start Vite and open `/e2e/fixtures/design-system.html`. It mounts the
real shared components, real theme and stylesheet, including a keyboard-accessible dialog and
third-party controls. It is test tooling, not a production navigation item. Playwright also checks
representative actual administrative routes at desktop/mobile sizes; the full browser gate
continues to cover live API persistence journeys and permissions.

Legacy stylesheet adoption also aliases common neutral literals in 57 stylesheets to the same
surface/text/border tokens. Clinical/status/event hues remain separate. Design checks parse
stylesheets and reject unresolved design-token references. Named Tasks selections and legacy
action adapters use the primary tone without altering their routing or state logic.

Release integration note (PPVC-1071/1077): the PaymentRequestsGrid inventory includes the 22 native buttons already present in production commit 5949429 (including deployed PPVC-1072 filters). This reconciles the independently branched foundation with deployed controls; no new release buttons are added to that inventory. PPVC-1077 new actions use AppleButton.

## Full-page editors (PPVC-1150)

Use `EditorPage` from `components/ui/editor/Editor` for a dedicated create or edit route. Keep navigation, data, permissions, validation and submission with the caller. Place one native form inside the page. A single submit button moves from the desktop summary to the compact action bar below 1200px. Below 600px, stack choices. The booking green and pale canvas are scoped to this editor.

```tsx
<EditorPage title="Edit record" busy={saving} onCancel={goBack}>
  <form className="booking-editor-form" onSubmit={save}>
    <EditorLayout summaryLabel="Record summary" summary={details}
      compactLabel="Selected" compactValue={name}
      submitLabel={saving ? 'Saving…' : 'Save changes'} disabled={saving}>
      <EditorSection number={1} title="Identity">{fields}</EditorSection>
    </EditorLayout>
  </form>
</EditorPage>
```

Derive both summaries from the same draft. Use SelectedRecord for a resolved identity and provide an explicit Change action when allowed. EditorChoices groups related radios under a visible legend. EditorDialog reuses the shared Modal for a compact review with Escape and focus return. Use labelled controls, keep errors visible and reachable, and keep every required action available even when the desktop summary is hidden. See BookingEditorForm and PaymentRequestForm for working examples.

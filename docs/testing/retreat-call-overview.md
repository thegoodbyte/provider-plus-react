# Multi-retreat payment requests (PPVC-1111)

Open **Retreats > Holistic View** or **Requirements** to compare operational
retreats. Each retreat retains its dates/location, shows capacity using the same
occupancy rule as the retreat register, and lists its own payment requests.
Conditional/cancelled bookings do not occupy places. Missing capacity is explicitly
unknown. Requests are not reservations or money received; open the numbered PR
to review its actual balance. The request panel remains visible when people are
collapsed or a booking search has no matches.

For existing admin/medical_staff access, **Create payment request** opens the
ordinary editor with that retreat selected. Choose the client, review the price
and accommodation, then explicitly save/send through the existing workflow.
Client-first booking defaults still work; a retreat-first entry only uses a
booking at the selected retreat. It never silently switches to the client's
booking elsewhere. This does not bypass backend ownership/payment rules.

Focused regressions:

```sh
npx jest src/components/RetreatCallSummary.test.tsx src/components/RetreatPaymentRequests.test.tsx src/components/PaymentRequestForm.test.tsx --runInBand
npx playwright test e2e/retreat-holistic-payments.spec.ts e2e/retreat-call-persistence.spec.ts --project=chromium --workers=1 --retries=0
```

The persistence browser test requires `TEST_API_CHECKOUT` pointing to the matching
built API and `TEST_MONGO_URL` pointing to disposable loopback MongoDB. It starts
and closes its own fixture, retaining real production schemas/indexes, request
controller/service and writer. Only delivery/configuration/accommodation boundary
responses are synthetic. It saves sibling requests at two viewport sizes, reloads,
and checks exact client/retreat ownership plus unchanged old requests, bookings,
payments and email effects. Its identifiable inherited synthetic GET catalog is
removed before Nest initialization, so the real guarded list route scopes reads.
The full coverage runner supplies the same environment and must report no skips.

Implementation alone is not deployment. See the shared ledger and ticket receipt.

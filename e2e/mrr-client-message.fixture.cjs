// Real production controller/services/schemas/indexes. Only AI/email/storage boundaries are captured.
const path = require('node:path');
module.exports = async function create(apiPath) {
  const load = (p) => require(path.join(apiPath, p));
  const f = await load('test/whatsapp-download-names.fixture.cjs').createFixture();
  const originalFetch = global.fetch;
  const savedEnv = Object.fromEntries(['APP_ENV','OPENAI_API_KEY','OPENAI_PHI_PROCESSING_ALLOWED'].map(k => [k,process.env[k]]));
  Object.assign(process.env, { APP_ENV: 'production', OPENAI_API_KEY: 'synthetic-only', OPENAI_PHI_PROCESSING_ALLOWED: 'true' });
  global.fetch = async (url, opts) => {
    if (String(url) === 'https://api.openai.com/v1/responses') return new Response(JSON.stringify({ output: [{ content: [{ type: 'output_text', text: 'Wyjaśnienie dla klienta' }] }] }), { status: 200 });
    return originalFetch(url, opts);
  };
  for (const [name, file, key] of [['AuditLog','audit-logs/audit-log.schema','AuditLogSchema'],['Task','tasks/schemas/task.schema','TaskSchema'],['SentEmail','communications/schemas/sent-email.schema','SentEmailSchema']]) {
    f.models[name] = f.db.model(name, load('dist/'+file)[key]); await f.models[name].init();
  }
  const Renderer = load('dist/communications/communications.service').CommunicationsService;
  const renderer = Object.create(Renderer.prototype);
  const communications = {
    getSettings: async () => ({}), getSentEmails: async filter => f.models.SentEmail.find(filter).lean().exec(),
    sendEmail: async data => f.models.SentEmail.create({ to: [data.to], subject: renderer.interpolate(data.subject,data.variables), bodyText: renderer.interpolate(data.bodyText,data.variables), bodyHtml: renderer.interpolate(data.bodyHtml,data.variables), variablesSnapshot: data.variables, clientId: data.clientId, relatedEntityType: data.relatedEntityType, relatedEntityId: data.relatedEntityId, status: 'sent', provider: 'synthetic-capture' })
  };
  const Notifier = load('dist/medical-review-requests/medical-review-notification.service').MedicalReviewNotificationService;
  const notifier = new Notifier(communications,f.models.Task,f.models.AuditLog,f.models.MedicalReviewRequest,f.models.Client,f.models.BookingFlowItem);
  Object.assign(f.app.get(Notifier), { notifyClientVisibleNote: (...args) => notifier.notifyClientVisibleNote(...args), getClientMessages: (...args) => notifier.getClientMessages(...args) });
  const first = await f.models.MedicalReviewRequest.findById(f.requestId).lean();
  const sibling = '000000000000000000000033';
  await f.models.MedicalReviewRequest.collection.insertOne({ ...first, _id: new (load('node_modules/mongoose').Types.ObjectId)(sibling), display_id: 1499, clientVisibleAdminNote: 'Sibling message' });
  await f.models.MedicalReviewRequest.updateOne({ _id: f.requestId }, { $set: { advisorAnswer: { notes: 'Stop all PRIVATE ADVISOR', decision: 'caution' }, medicalStaffNotes: 'PRIVATE CLINICAL', reviewMethod: 'review_link' } });
  await f.models.Client.updateOne({ _id: first.clientId }, { $set: { language: 'pl' } });
  await f.app.listen(0,'127.0.0.1');
  return { ...f, sibling, url: 'http://127.0.0.1:'+f.app.getHttpServer().address().port, close: async () => { global.fetch = originalFetch; for (const [k,v] of Object.entries(savedEnv)) if(v===undefined) delete process.env[k]; else process.env[k]=v; f.app.getHttpServer().closeIdleConnections?.(); await f.close(); } };
};

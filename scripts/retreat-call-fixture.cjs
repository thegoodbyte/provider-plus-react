// Synthetic loopback fixture. Production schemas/indexes, request controller and writer.
const path = require('node:path'), fs = require('node:fs');
const api = process.env.TEST_API_CHECKOUT;
if (!api || !process.env.TEST_MONGO_URL?.startsWith('mongodb://127.0.0.1:')) throw Error('Local API checkout and loopback Mongo required');
const {createFixture} = require(path.join(api, 'test/guided-scratchpad.fixture.cjs'));
(async () => {
  let f;
  try {
    f = await createFixture({ configureHttp: http => {
      // Remove only the inherited synthetic GET catalog so the real guarded
      // production controller/service handles retreat scoping and authorization.
      const stack = (http.router || http._router).stack;
      const adapters = stack.filter(x => x.route?.path === '/payment-requests' && x.route.methods.get && String(x.route.stack[0].handle).includes('req.query.bookingId'));
      if (adapters.length !== 1) throw Error('Expected exactly one synthetic request catalog');
      stack.splice(stack.indexOf(adapters[0]), 1);
      http.get('/bookings/client/:id', async (req, res) => res.json(await f.bookingService.findByClient(req.params.id)));
    }});
    const second = String(f.oid(11110));
    await f.models.Retreat.create({_id: second, name: 'February call retreat', code: 'CALL-FEB', capacity: 4, location: 'Synthetic location', startDate: new Date('2099-02-01'), endDate: new Date('2099-02-08')});
    await f.models.RetreatClient.create({_id: f.oid(11111), bookingNumber: 11111, clientId: f.ids.clients[0], retreatId: f.ids.retreat, status: 'confirmed', currency: 'PLN', totalAmount: 2500, amountPaid: 0, roomType: 'shared', accommodationKey: 'shared', registrationDate: new Date('2026-12-01')});
    await f.app.listen(0, '127.0.0.1');
    fs.writeFileSync(process.env.TEST_FIXTURE_OUTPUT, JSON.stringify({url: await f.app.getUrl(), ids: {...f.ids, second}, tokens: f.tokens}));
    const close = async () => { await f.close(); process.exit(0); };
    process.once('SIGTERM', close); process.once('SIGINT', close);
  } catch (error) { if (f) await f.close(); throw error; }
})().catch(error => { console.error(error); process.exitCode = 1; });

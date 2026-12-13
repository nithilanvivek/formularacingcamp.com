const test = require('node:test');
const assert = require('node:assert/strict');
const model = require('../assets/sales/model');
const store = require('../lib/sales-store');
const { salesFixture } = require('./helpers/sales-fixture');
const pay = (fixture, entry) => fixture.request('pay-author-transaction', { transactionId: entry.id, from: entry.from, to: entry.to, expectedAmountPaise: entry.amountPaise });
const pair = (dashboard, a, b) => dashboard.pairs.find(pair => [pair.first, pair.second].includes(a) && [pair.first, pair.second].includes(b));

test('each cash flow has five author shares, income reverses direction, and 15 pairs net both directions', () => {
  const ledger = { batches: [{ id: 'b', number: 1, costPaise: 60000, paidBy: 'Tejas' }], sales: [{ id: 's', number: 1, status: 'active', pricePaise: 120000, paidTo: 'Nithilan' }], extraCosts: [{ id: 'm', description: 'Mug', costPaise: 60000, paidBy: 'Jaskirat' }] };
  const dashboard = model.authorDashboard(ledger);
  assert.equal(dashboard.pending.length, 15);
  assert.equal(dashboard.pairs.length, 15);
  assert.equal(new Set(dashboard.pairs.map(pair => `${pair.first}:${pair.second}`)).size, 15);
  assert.equal(dashboard.pending.filter(entry => entry.kind === 'batch').every(entry => entry.to === 'Tejas' && entry.from !== 'Tejas' && entry.amountPaise === 10000), true);
  assert.equal(dashboard.pending.filter(entry => entry.kind === 'sale').every(entry => entry.from === 'Nithilan' && entry.to !== 'Nithilan' && entry.amountPaise === 20000), true);
  assert.equal(pair(dashboard, 'Tejas', 'Jaskirat').amountPaise, 0);
  assert.equal(pair(dashboard, 'Tejas', 'Nithilan').from, 'Nithilan');
  assert.equal(pair(dashboard, 'Tejas', 'Nithilan').amountPaise, 30000);
});

test('whole-paise splits conserve every cash flow, exclude self transfers, and flag unknown holders', () => {
  for (let amount = 1; amount < 20; amount++) {
    for (const holder of model.PEOPLE) {
      const dashboard = model.authorDashboard({ batches: [{ id: 'b', number: 1, costPaise: amount, paidBy: holder }], sales: [] });
      const ownShare = Math.floor(amount / 6) + (model.PEOPLE.indexOf(holder) < amount % 6 ? 1 : 0);
      assert.equal(dashboard.pending.reduce((sum, entry) => sum + entry.amountPaise, 0) + ownShare, amount);
      assert.equal(dashboard.pending.every(entry => entry.from !== entry.to && Number.isInteger(entry.amountPaise) && entry.amountPaise > 0), true);
    }
  }
  const dashboard = model.authorDashboard({ batches: [{ id: 'b', number: 1, costPaise: 100 }], sales: [{ id: 's', number: 1, pricePaise: 200, status: 'active' }, { id: 'cancelled', status: 'cancelled', pricePaise: 100 }] });
  assert.equal(dashboard.pending.length, 0);
  assert.deepEqual(dashboard.unattributed.map(entry => entry.missing), ['payer', 'recipient']);
  assert.equal(dashboard.pairs.every(pair => pair.amountPaise === 0), true);
});

test('mark paid and mark unpaid are durable, idempotent and do not change profit', async t => {
  const fixture = salesFixture(t);
  const added = await store.saveEntry(fixture.request('batch', { cost: '600' }));
  const entry = model.authorDashboard(added).pending.find(entry => entry.from === 'Nithilan');
  const request = pay(fixture, entry);
  const paid = await store.saveEntry(request);
  assert.equal(model.authorDashboard(paid).pending.length, 4);
  assert.equal(pair(model.authorDashboard(paid), 'Tejas', 'Nithilan').amountPaise, 0);
  assert.equal(model.summary(paid).profitPaise, model.summary(added).profitPaise);
  assert.ok(Number.isFinite(Date.parse(paid.authorPayments[0].createdAt)));
  assert.equal((await store.saveEntry(request)).authorPayments.length, 1);
  await assert.rejects(store.saveEntry(pay(fixture, entry)), { status: 409 });
  const undo = fixture.request('undo-author-payment', { paymentId: paid.authorPayments[0].id });
  const undone = await store.saveEntry(undo);
  assert.ok(undone.authorPayments[0].voidedAt);
  assert.equal(model.authorDashboard(undone).pending.length, 5);
  assert.equal((await store.saveEntry(undo)).revision, undone.revision);
  await store.saveEntry(request); // An old create retry cannot restore a reversed payment.
  assert.ok((await store.readLedger()).authorPayments[0].voidedAt);
  assert.equal(store.publicLedger(paid).authorPayments[0].fingerprint, undefined);
});

test('paid history survives edits, payer changes and deleted income with explicit adjustment/refund debts', async t => {
  const fixture = salesFixture(t);
  const added = await store.saveEntry(fixture.request('batch', { cost: '600' }));
  const batch = added.batches[0];
  const debt = model.authorDashboard(added).pending.find(entry => entry.from === 'Nithilan');
  const settled = await store.saveEntry(pay(fixture, debt));
  const edited = await store.saveEntry(fixture.request('edit-batch', { recordId: batch.id, expectedVersion: 0, cost: '900' }));
  let adjustment = model.authorDashboard(edited).pending.find(entry => entry.id === debt.id);
  assert.equal(adjustment.amountPaise, 5000);
  assert.equal(adjustment.from, 'Nithilan');
  assert.equal(adjustment.adjustment, true);
  assert.deepEqual(edited.authorPayments, settled.authorPayments);
  const reassigned = await store.saveEntry(fixture.request('edit-batch', { recordId: batch.id, expectedVersion: 1, cost: '900', paidBy: 'Nandana' }));
  adjustment = model.authorDashboard(reassigned).pending.find(entry => entry.id === debt.id);
  assert.equal(adjustment.from, 'Tejas');
  assert.equal(adjustment.to, 'Nithilan');
  assert.equal(adjustment.amountPaise, 10000);
  const refunded = await store.saveEntry(pay(fixture, adjustment));
  assert.equal(model.authorDashboard(refunded).pending.some(entry => entry.id === debt.id), false);
  const saleState = await store.saveEntry(fixture.request('batch-sale', { batchId: batch.id, format: 'Paperback', price: '1200', paidTo: 'Shaurya' }));
  const sale = saleState.sales[0];
  const income = model.authorDashboard(saleState).pending.find(entry => entry.kind === 'sale' && entry.to === 'Nihira');
  await store.saveEntry(pay(fixture, income));
  const deleted = await store.saveEntry(fixture.request('delete-sale', { recordId: sale.id, expectedVersion: 0 }));
  const refund = model.authorDashboard(deleted).pending.find(entry => entry.id === income.id);
  assert.equal(refund.from, 'Nihira');
  assert.equal(refund.to, 'Shaurya');
  assert.equal(refund.amountPaise, 20000);
  assert.equal(deleted.authorPayments.length, 3);
});

test('stale and concurrent paid markers cannot settle the same obligation twice or lose another payment', async t => {
  const fixture = salesFixture(t);
  const state = await store.saveEntry(fixture.request('batch', { cost: '600' }));
  const [first, second] = model.authorDashboard(state).pending;
  await assert.rejects(store.saveEntry({ ...pay(fixture, first), expectedAmountPaise: 1 }), { status: 409 });
  await assert.rejects(store.saveEntry({ ...pay(fixture, first), from: 'Nihira' }), { status: 409 });
  const results = await Promise.allSettled([pay(fixture, first), pay(fixture, first), pay(fixture, second)].map(request => store.saveEntry(request)));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 2);
  assert.equal((await store.readLedger()).authorPayments.length, 2);
  assert.equal(model.authorDashboard(await store.readLedger()).pending.length, 3);
});

function settle(fixture, balance) {
  return fixture.request('pay-author-pair', { from: balance.from, to: balance.to, expectedAmountPaise: balance.amountPaise });
}

test('a pair settlement records only the net, closes both directions and can be reversed as one payment', async t => {
  const fixture = salesFixture(t);
  const batch = await store.saveEntry(fixture.request('batch', { cost: '600' }));
  const previous = model.authorDashboard(batch).pending.find(entry => entry.from === 'Nihira');
  await store.saveEntry(pay(fixture, previous));
  await store.saveEntry(fixture.request('extra-cost', { description: 'Delivery', paidBy: 'Nihira', cost: '180' }));
  const before = await store.saveEntry(fixture.request('batch-sale', { batchId: batch.batches[0].id, format: 'Paperback', paidTo: 'Nihira', price: '420.01' }));
  const dashboard = model.authorDashboard(before);
  const balance = pair(dashboard, 'Nihira', 'Tejas');
  assert.equal(balance.from, 'Nihira');
  assert.equal(balance.amountPaise, 4001);
  const request = settle(fixture, balance);
  const paid = await store.saveEntry(request);
  const after = model.authorDashboard(store.publicLedger(await store.readLedger()));
  assert.equal(paid.revision, before.revision + 1);
  assert.deepEqual(model.summary(paid), model.summary(before));
  assert.equal(after.payments.length, 2);
  const payment = after.payments[1];
  assert.equal(payment.id, request.requestId);
  assert.equal(payment.amountPaise, 4001);
  assert.deepEqual(payment.allocations.map(part => [part.kind, part.from, part.amountPaise]), [['extra-cost', 'Tejas', 3000], ['sale', 'Nihira', 7001]]);
  assert.equal(pair(after, 'Nihira', 'Tejas').amountPaise, 0);
  assert.deepEqual(after.pending, dashboard.pending.filter(entry => !payment.allocations.some(part => part.transactionId === entry.id)));
  assert.equal((await store.saveEntry(request)).revision, paid.revision);
  await assert.rejects(store.saveEntry(settle(fixture, balance)), { status: 409 });
  const undone = await store.saveEntry(fixture.request('undo-author-payment', { paymentId: payment.id }));
  assert.deepEqual(model.authorDashboard(undone).pending, dashboard.pending);
  assert.deepEqual(undone.authorPayments[0], before.authorPayments[0]);
  assert.ok((await store.saveEntry(request)).authorPayments[1].voidedAt);
});

test('new obligations, edits and refunds after a pair settlement affect only the remaining difference', async t => {
  const fixture = salesFixture(t);
  const initial = await store.saveEntry(fixture.request('batch', { cost: '600' }));
  const batchId = initial.batches[0].id;
  const owing = state => pair(model.authorDashboard(state), 'Tejas', 'Jaskirat');
  await store.saveEntry(settle(fixture, owing(initial)));
  const edited = await store.saveEntry(fixture.request('edit-batch', { recordId: batchId, expectedVersion: 0, cost: '480' }));
  assert.equal(owing(edited).from, 'Tejas');
  assert.equal(owing(edited).amountPaise, 2000);
  const sale = await store.saveEntry(fixture.request('batch-sale', { batchId, format: 'Paperback', paidTo: 'Jaskirat', price: '360' }));
  assert.equal(owing(sale).amountPaise, 4000);
  const settled = await store.saveEntry(settle(fixture, owing(sale)));
  assert.equal(owing(settled).amountPaise, 0);
  const deleted = await store.saveEntry(fixture.request('delete-sale', { recordId: sale.sales[0].id, expectedVersion: 0 }));
  assert.equal(owing(deleted).from, 'Tejas');
  assert.equal(owing(deleted).amountPaise, 6000);
  assert.deepEqual(deleted.authorPayments, settled.authorPayments);
});

test('pair settlements reject invalid, stale and duplicate requests while independent pairs can settle concurrently', async t => {
  const fixture = salesFixture(t);
  const initial = await store.saveEntry(fixture.request('batch', { cost: '600' }));
  const dashboard = model.authorDashboard(initial);
  const [first, second] = dashboard.pairs;
  const request = settle(fixture, first);
  for (const fields of [{ from: first.to, to: first.from }, { from: 'Unknown' }, { expectedAmountPaise: 999 }, { from: 'Nihira', to: 'Shaurya', expectedAmountPaise: 0 }]) {
    await assert.rejects(store.saveEntry({ ...request, ...fields }), { status: 409 });
  }
  const results = await Promise.allSettled([request, settle(fixture, first), settle(fixture, second)].map(body => store.saveEntry(body)));
  assert.equal(results.filter(result => result.status === 'fulfilled').length, 2);
  const final = model.authorDashboard(await store.readLedger());
  assert.equal(final.payments.length, 2);
  assert.equal(final.pending.length, 3);
  const stale = settle(fixture, final.pairs[2]);
  await store.saveEntry(fixture.request('extra-cost', { description: 'Delivery', cost: '120' }));
  await assert.rejects(store.saveEntry(stale), { status: 409 });
});

test('all 15 pairs can be settled independently', async t => {
  const fixture = salesFixture(t);
  let ledger;
  for (const [index, paidBy] of model.PEOPLE.entries()) {
    ledger = await store.saveEntry(fixture.request('extra-cost', { description: 'Delivery', paidBy, cost: String(60 * (index + 1)) }));
  }
  for (const balance of model.authorDashboard(ledger).pairs) {
    ledger = await store.saveEntry(settle(fixture, balance));
  }
  const dashboard = model.authorDashboard(ledger);
  assert.equal(dashboard.payments.length, 15);
  assert.equal(dashboard.pending.length, 0);
  assert.ok(dashboard.pairs.every(item => item.amountPaise === 0));
});

function partialPayment(fixture, balance, paidPaise) {
  return { ...settle(fixture, balance), action: 'pay-author-pair-partial', paidPaise };
}

test('partial payments reduce the net, can repeat and can be reversed independently after settling the rest', async t => {
  const fixture = salesFixture(t);
  const owing = ledger => pair(model.authorDashboard(ledger), 'Tejas', 'Jaskirat');
  await store.saveEntry(fixture.request('batch', { cost: '600' }));
  await store.saveEntry(fixture.request('extra-cost', { description: 'Shipping', cost: '300' }));
  const before = await store.saveEntry(fixture.request('extra-cost', { description: 'Stickers', cost: '120', paidBy: 'Jaskirat' }));
  const first = partialPayment(fixture, owing(before), 11001);
  const paid = await store.saveEntry(first);
  assert.equal(owing(paid).amountPaise, 1999);
  assert.equal(owing(paid).lastPartialPaise, 11001);
  assert.deepEqual(paid.authorPayments[0].allocations.map(entry => entry.amountPaise), [10000, 1001]);
  assert.equal((await store.saveEntry(first)).revision, paid.revision);
  await assert.rejects(store.saveEntry({ ...first, paidPaise: 1 }), { status: 409 });
  const again = await store.saveEntry(partialPayment(fixture, owing(paid), 1998));
  assert.equal(owing(again).amountPaise, 1);
  const settled = await store.saveEntry(settle(fixture, owing(again)));
  assert.equal(owing(settled).amountPaise, 0);
  assert.equal(owing(settled).lastPartialPaise, 0);
  assert.equal(model.pairTransactions(model.authorDashboard(settled).pending, 'Tejas', 'Jaskirat').length, 0);
  assert.equal(settled.authorPayments[2].amountPaise, 1);
  const undone = await store.saveEntry(fixture.request('undo-author-payment', { paymentId: first.requestId }));
  assert.equal(owing(undone).amountPaise, 11001);
  assert.deepEqual(model.summary(undone), model.summary(before));
  const others = state => model.authorDashboard(state).pairs.filter(entry => entry.first !== 'Tejas' || entry.second !== 'Jaskirat');
  assert.deepEqual(others(undone), others(before));
});

test('partial payments reject invalid amounts, stale balances and competing saves', async t => {
  const fixture = salesFixture(t);
  const start = await store.saveEntry(fixture.request('batch', { cost: '600' }));
  const balance = model.authorDashboard(start).pairs[0];
  for (const invalid of [undefined, null, '50', 0, -1, 0.5, 10000, 10001, Number.MAX_SAFE_INTEGER + 1]) {
    await assert.rejects(store.saveEntry(partialPayment(fixture, balance, invalid)), { status: 400 });
  }
  assert.equal((await store.readLedger()).revision, start.revision);
  const requests = [1, 55].map(amount => partialPayment(fixture, balance, amount));
  const result = await Promise.allSettled(requests.map(request => store.saveEntry(request)));
  assert.equal(result.filter(item => item.status === 'fulfilled').length, 1);
  assert.equal(result.find(item => item.status === 'rejected').reason.status, 409);
  await assert.rejects(store.saveEntry(settle(fixture, balance)), { status: 409 });
  assert.equal((await store.readLedger()).authorPayments.length, 1);
});

test('partial payment against later-deleted income becomes a refund of only the amount paid', async t => {
  const fixture = salesFixture(t);
  const initial = await store.saveEntry(fixture.request('batch', { cost: '600' }));
  const sale = await store.saveEntry(fixture.request('batch-sale', { batchId: initial.batches[0].id, format: 'Paperback', paidTo: 'Nihira', price: '360' }));
  const owing = state => pair(model.authorDashboard(state), 'Nihira', 'Jaskirat');
  await store.saveEntry(partialPayment(fixture, owing(sale), 1234));
  const deleted = await store.saveEntry(fixture.request('delete-sale', { recordId: sale.sales[0].id, expectedVersion: 0 }));
  assert.equal(owing(deleted).from, 'Jaskirat');
  assert.equal(owing(deleted).amountPaise, 1234);
  assert.equal(owing(deleted).lastPartialPaise, 0);
});

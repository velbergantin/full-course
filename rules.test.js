'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const { runInNewContext } = require('node:vm')
const {
  parseCSV, patients, plan, formatCents, toActionsCSV, SAMPLE_NOW, SAMPLE_CSV
} = require('./rules')

const header = SAMPLE_CSV.split('\r\n')[0].replace(/,cancelled_at$/, '')
const now = Date.parse(SAMPLE_NOW)
const hour = 3600000
const day = 24 * hour

function appointment(hours, status, overrides = {}) {
  return {
    id: 'a' + hours, patientId: 'p', name: 'Avery Morgan', phone: '2025550100',
    email: 'avery@example.com', startAt: now + hours * hour, status,
    visit: 1, planVisits: null, fee: 9500, optOut: false, ...overrides
  }
}

function actions(appointments, type, time = SAMPLE_NOW) {
  return plan(appointments, { now: time }).actions.filter(action => action.type === type)
}

test('loads as a classic browser script and exports the same API in Node', () => {
  const context = {}
  runInNewContext(readFileSync(require.resolve('./rules'), 'utf8'), context)
  assert.deepEqual(Object.keys(context.FullCourse), Object.keys(require('./rules')))
})

test('CSV handles BOM, blank lines, reordered headers, quoted multiline cells, and invalid rows', () => {
  const columns = header.split(',')
  const cells = ['a', 'p', '"Avery ""AJ"",\r\nMorgan"', '+1 (202) 555-0100', 'AVERY@EXAMPLE.COM',
    '2026-12-07T09:00:00-05:00', 'AtTeNdEd', '1', '', '95.05', 'TRUE']
  const result = parseCSV([
    '\uFEFF', columns.reverse().join(',').toUpperCase(), cells.reverse().join(','), '',
    'bad,row', cells.map((v, i) => i === 6 || i === 7 ? '' : v).join(',')
  ].join('\r\n'))
  assert.deepEqual(result.appointments, [{
    row: 3, id: 'a', patientId: 'p', name: 'Avery "AJ",\nMorgan', phone: '2025550100',
    email: 'avery@example.com', startAt: now, status: 'attended', visit: 1,
    planVisits: null, fee: 9505, optOut: true
  }])
  assert.deepEqual(result.errors.map(e => e.row), [6, 7])
  assert.equal(parseCSV('wrong,header\n').errors[0].row, 1)
  assert.equal(parseCSV(header + '\n"unclosed').errors[0].row, 2)
})

test('reminder windows include both edges and stable IDs prevent duplicates', () => {
  const hours = [20, 28, 19.99, 28.01, 1, 3, 0.99, 3.01]
  const bookings = hours.map(h => appointment(h, 'booked'))
  assert.deepEqual(actions([...bookings, bookings[0]], 'REMIND_24H').map(a => a.id), ['REMIND_24H:a20', 'REMIND_24H:a28'])
  assert.deepEqual(actions(bookings, 'REMIND_2H').map(a => a.id), ['REMIND_2H:a1', 'REMIND_2H:a3'])
  assert.equal(patients(bookings).p[0].startAt, now + 0.99 * hour)
  assert.equal(actions(bookings, 'REMIND_2H', now + 1)[0].sendAt, now + 300000)
})

test('no-show rebooking requires the latest past visit, no future booking, and age at most 72 hours', () => {
  const missed = appointment(-72, 'no_show')
  assert.equal(actions([missed], 'NO_SHOW_REBOOK').length, 1)
  assert.equal(actions([appointment(-72.01, 'no_show')], 'NO_SHOW_REBOOK').length, 0)
  assert.equal(actions([appointment(0.01, 'no_show')], 'NO_SHOW_REBOOK').length, 0)
  assert.equal(actions([missed, appointment(49, 'booked')], 'NO_SHOW_REBOOK').length, 0)
  assert.equal(actions([missed, appointment(-1, 'attended')], 'NO_SHOW_REBOOK').length, 0)
})

test('late-cancel fill uses the cancellation window and addresses staff for upcoming slots', () => {
  const slot = (h, cancelledAt) => appointment(h, 'late_cancel', { cancelledAt, optOut: true, email: '' })
  const fills = actions([
    slot(-1, now - hour), slot(0, now), slot(168, now), slot(172, now - 48 * hour),
    slot(24, now - 48 * hour - 1), slot(25, now + 1), slot(26)
  ], 'LATE_CANCEL_FILL')
  assert.deepEqual(fills.map(a => a.id), ['LATE_CANCEL_FILL:a168', 'LATE_CANCEL_FILL:a172'])
  assert.ok(fills.every(a => a.channel === 'email' && a.message.startsWith('Hi Northside Physio team,')))
})

test('CSV reads cancellation timestamps and accepts legacy rows', () => {
  const row = 'a,p,Avery,2025550100,,2026-12-14T09:00:00-05:00,late_cancel,1,,,yes'
  const legacy = parseCSV(header + '\n' + row)
  assert.deepEqual(legacy.errors, [])
  assert.equal(actions(legacy.appointments, 'LATE_CANCEL_FILL').length, 0)
  const result = parseCSV([
    header + ',cancelled_at', row + ',2026-12-06T08:00:00-06:00', row + ',2026-02-30T14:00:00Z'
  ].join('\n'))
  assert.equal(result.appointments[0].cancelledAt, now - day)
  assert.deepEqual(result.errors, [{ row: 3, message: 'Invalid cancelled_at' }])
  assert.equal(actions(result.appointments, 'LATE_CANCEL_FILL').length, 1)
})

test('duplicate appointments are counted once across history and summary', () => {
  const visit = appointment(-300, 'attended', { planVisits: 2 })
  const result = plan([visit, { ...visit }], { now: SAMPLE_NOW })
  assert.equal(result.patients[0].visitsAttended, 1)
  assert.equal(result.patients[0].status, 'at_risk')
  assert.equal(result.summary.appointments, 1)
  assert.equal(result.actions.find(a => a.type === 'DROPOUT_RISK').value, 9500)
})

test('opted-out patient uses the latest available email from their history', () => {
  const history = [
    appointment(-48, 'attended', { email: 'old@example.com' }),
    appointment(-24, 'attended', { email: 'new@example.com' }),
    appointment(24, 'booked', { email: '', optOut: true })
  ]
  assert.equal(actions(history, 'REMIND_24H')[0].channel, 'email')
  assert.equal(require('./rules').patientEmail(patients(history).p), 'new@example.com')
})

test('dropout gap and missed rate thresholds are strict and bookings suppress the action', () => {
  const type = 'DROPOUT_RISK'
  const visit = h => appointment(h, 'attended', { planVisits: 6 })
  assert.equal(actions([visit(-240)], type).length, 0)
  assert.equal(actions([visit(-240.01)], type)[0].value, 47500)
  const recent = [-9, -8, -7, -6].map(visit)
  const missed = appointment(-5, 'late_cancel')
  assert.equal(actions([...recent, missed], type).length, 0)
  const risk = actions([...recent.slice(1), missed], type)[0]
  assert.equal(risk.id, 'DROPOUT_RISK:p')
  assert.match(risk.reason, /Missed 1 of 4/)
  assert.equal(actions([...recent.slice(1), missed, appointment(40, 'booked')], type).length, 0)
})

test('reviews include the seven-day edge and use only the latest completed plan', () => {
  const complete = h => appointment(h, 'attended', { visit: 2, planVisits: 2 })
  const type = 'REVIEW_REQUEST'
  assert.equal(actions([complete(-168.01)], type).length, 0)
  assert.equal(actions([complete(0.01)], type).length, 0)
  assert.equal(actions([complete(-168)], type)[0].value, 0)
  assert.deepEqual(actions([complete(-168), complete(-167)], type).map(a => a.appointmentId), ['a-167'])
})

test('reactivation uses strict 90 and 180 day cutoffs', () => {
  const type = 'REACTIVATE'
  const old = d => appointment(-24 * d, 'attended')
  const completed = d => ({ ...old(d), planVisits: 1 })
  assert.equal(actions([old(90)], type).length, 0)
  assert.equal(actions([old(91)], type)[0].value, 28500)
  assert.equal(actions([old(91), appointment(100, 'booked')], type).length, 0)
  assert.equal(actions([completed(180)], type).length, 0)
  assert.equal(actions([completed(181)], type).length, 1)
})

test('opt-out switches to email or suppresses and quiet hours use the appointment offset', () => {
  const input = [header,
    'a,p,Avery,2025550100,avery@example.com,2026-12-07T08:00:00-08:00,booked,1,,,yes',
    'b,q,Blake,2025550101,,2026-12-07T08:00:00-08:00,booked,1,,,true'
  ].join('\n')
  const result = plan(parseCSV(input).appointments, { now: SAMPLE_NOW })
  assert.deepEqual(result.actions.map(a => a.channel), ['email', 'none'])
  assert.deepEqual(result.actions.map(a => a.sendAt), [now + 2 * hour, now + 2 * hour])
  assert.match(result.actions[1].reason, /suppressed/i)
  assert.equal(result.summary.valueAtStake, 9500)
  assert.equal(result.summary.suppressed, 1)
  const atQuietStart = Date.parse('2026-12-07T20:00:00-05:00')
  const booking = appointment(0, 'booked', { startAt: atQuietStart + 2 * hour })
  assert.equal(actions([booking], 'REMIND_2H', atQuietStart)[0].sendAt, atQuietStart + 12 * hour)
  assert.match(actions([booking], 'REMIND_2H', atQuietStart)[0].message, /\[link\]\nReply STOP to opt out$/)
})

test('export escapes CSV fields, neutralises formulas, and defaults decisions to pending', () => {
  const action = { id: 'a', patientId: '=1+1', type: 'TEST', channel: 'sms',
    sendAt: now, value: 9505, reason: ' +SUM("1",\n2)' }
  const csv = toActionsCSV([action, { ...action, id: 'b' }], { a: { status: 'approved' } })
  assert.equal(csv, 'action_id,patient,type,channel,send_at,value,reason,decision\r\n' +
    "a,'=1+1,TEST,sms,2026-12-07T14:00:00.000Z,95.05,\"' +SUM(\"\"1\"\",\n2)\",approved\r\n" +
    "b,'=1+1,TEST,sms,2026-12-07T14:00:00.000Z,95.05,\"' +SUM(\"\"1\"\",\n2)\",pending")
  assert.equal(formatCents(123456), '$1,234.56')
})

test('generated workflow resolves recipients and waits for each selected action', () => {
  const workflow = require('./n8n/full-course-workflow.json')
  const nodes = Object.fromEntries(workflow.nodes.map(node => [node.name, node]))
  const poll = Date.parse('2026-12-07T07:50:00-05:00')
  const base = { patient_id: 'p', patient_name: 'Avery', phone: '2025550100',
    visit_number: 1, sms_opt_out: 'yes' }
  const appointments = [
    { ...base, appointment_id: 'past', email: 'avery@example.com',
      start_at: '2026-12-06T08:00:00-05:00', status: 'attended' },
    { ...base, appointment_id: 'next', start_at: '2026-12-08T08:00:00-05:00', status: 'booked' },
    { ...base, appointment_id: 'cancel', start_at: '2026-12-14T08:00:00-05:00',
      cancelled_at: '2026-12-07T07:00:00-05:00', status: 'late_cancel' }
  ]
  const result = runInNewContext('(function () {\n' + nodes['Plan actions'].parameters.jsCode + '\n})()', {
    $input: { all: () => [{ json: { appointments } }] },
    Date: class extends Date { static now() { return poll } }
  })
  assert.equal(result.length, 2)
  const reminder = result.find(item => item.json.type === 'REMIND_24H').json
  assert.equal(reminder.email, 'avery@example.com')
  assert.equal(reminder.channel, 'email')
  assert.equal(reminder.sendAt, poll + 10 * 60_000)
  assert.equal(result.find(item => item.json.type === 'LATE_CANCEL_FILL').json.email, 'frontdesk@example.invalid')
  const next = (name, output = 0) => workflow.connections[name].main[output][0].node
  assert.equal(next('Plan actions'), 'Loop over actions')
  assert.equal(nodes['Loop over actions'].parameters.batchSize, 1)
  assert.equal(next('Loop over actions', 1), 'Wait until send time')
  const wait = nodes['Wait until send time'].parameters
  assert.equal(wait.resume, 'specificTime')
  assert.equal(runInNewContext(wait.dateTime.slice(3, -2), { $json: reminder }), '2026-12-07T13:00:00.000Z')
  assert.equal(next('Wait until send time'), 'Channel is SMS')
  assert.equal(next('Channel is SMS'), 'Send SMS')
  assert.equal(next('Channel is SMS', 1), 'Channel is email')
  assert.equal(next('Channel is email'), 'Send email')
  assert.equal(next('Action log'), 'Loop over actions')
})

test('sample provides the exact summary and demonstrates both dropout triggers', () => {
  const { appointments, errors } = parseCSV(SAMPLE_CSV)
  const result = plan(appointments, { now: SAMPLE_NOW })
  assert.deepEqual(errors, [{ row: 61, message: 'Malformed CSV row' }])
  assert.deepEqual(result.summary, {
    patients: 18, appointments: 59, actions: 19,
    byType: { REMIND_24H: 3, REMIND_2H: 2, NO_SHOW_REBOOK: 2, LATE_CANCEL_FILL: 2,
      DROPOUT_RISK: 5, REVIEW_REQUEST: 3, REACTIVATE: 2 },
    valueAtStake: 258000, noShowRate: 5.9, suppressed: 1
  })
  assert.ok(result.actions.some(a => a.type === 'DROPOUT_RISK' && a.reason.includes('Last attended')))
  assert.ok(result.actions.some(a => a.type === 'DROPOUT_RISK' && a.reason.includes('Missed')))
  assert.ok(result.actions.some(a => a.type === 'REMIND_24H' && a.channel === 'email'))
  assert.ok(result.actions.some(a => a.sendAt > now))
})

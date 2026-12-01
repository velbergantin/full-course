const fs = require('node:fs')
const path = require('node:path')

const rules = fs.readFileSync(path.join(__dirname, '..', 'rules.js'), 'utf8')
const jsCode = [
  'const module = { exports: {} };',
  rules,
  'const R = module.exports;',
  String.raw`
const fields = R.HEADER.split(',')
const quote = value => '"' + String(value ?? '').replace(/"/g, '""') + '"'
const rows = $input.all().flatMap(({ json }) => Array.isArray(json.appointments) ? json.appointments : [json])
const csv = [fields.join(','), ...rows.map(row => fields.map(field => quote(row[field])).join(','))].join('\n')
const { appointments, errors } = R.parseCSV(csv)
if (errors.length) console.warn('Excluded booking API rows:', JSON.stringify(errors))
const now = Date.now()
const { actions } = R.plan(appointments, { now })
const patients = R.patients(appointments)
return actions.filter(action => action.channel !== 'none' && action.sendAt <= now + 15 * 60_000)
  .sort((a, b) => a.sendAt - b.sendAt).map(action => {
  const group = patients[action.patientId]
  const patient = group.at(-1)
  return { json: {
    ...action,
    phone: patient.phone ? '+1' + patient.phone : '',
    email: action.type === 'LATE_CANCEL_FILL' ? 'frontdesk@example.invalid' : R.patientEmail(group)
  } }
})
`
].join('\n')

function node(id, name, type, typeVersion, position, parameters, credentials) {
  return { id, name, type: 'n8n-nodes-base.' + type, typeVersion, position, parameters, credentials }
}

function channel(value, id) {
  return { conditions: {
    options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 },
    conditions: [{ id, leftValue: '={{ $json.channel }}', rightValue: value,
      operator: { type: 'string', operation: 'equals' } }],
    combinator: 'and'
  }, options: {} }
}

const credential = (type, name) => ({ [type]: { id: 'REPLACE_ME', name } })
const fields = ['action_id', 'patient_id', 'type', 'channel', 'send_at', 'value_cents']
const action = name => '={{ $("Plan actions").item.json.' + name + ' }}'
const nodes = [
  node('schedule', 'Schedule', 'scheduleTrigger', 1.2, [0, 0],
    { rule: { interval: [{ field: 'minutes', minutesInterval: 15 }] } }),
  node('appointments', 'Fetch appointments', 'httpRequest', 4.2, [220, 0], {
    url: 'https://booking.example.invalid/api/appointments',
    authentication: 'genericCredentialType', genericAuthType: 'httpHeaderAuth', options: {}
  }, credential('httpHeaderAuth', 'Booking system API key')),
  node('plan', 'Plan actions', 'code', 2, [440, 0], { jsCode }),
  node('loop', 'Loop over actions', 'splitInBatches', 3, [660, 0], { batchSize: 1, options: {} }),
  node('wait', 'Wait until send time', 'wait', 1.1, [880, 0], {
    resume: 'specificTime', dateTime: '={{ new Date($json.sendAt).toISOString() }}'
  }),
  node('if-sms', 'Channel is SMS', 'if', 2.2, [1100, 0], channel('sms', 'sms-condition')),
  node('if-email', 'Channel is email', 'if', 2.2, [1320, 160], channel('email', 'email-condition')),
  node('twilio', 'Send SMS', 'twilio', 1, [1540, -120], {
    from: '+15550100000', to: '={{ $json.phone }}', message: '={{ $json.message }}', options: {}
  }, credential('twilioApi', 'Clinic Twilio')),
  node('gmail', 'Send email', 'gmail', 2.1, [1540, 160], {
    sendTo: '={{ $json.email }}', subject: '={{ $json.type === "LATE_CANCEL_FILL" ? "Waitlist opening" : "A note from your clinic" }}',
    emailType: 'text', message: '={{ $json.message }}', options: { appendAttribution: false }
  }, credential('gmailOAuth2', 'Clinic Gmail')),
  node('prepare-log', 'Prepare action log row', 'set', 3.4, [1760, 0], {
    assignments: { assignments: [
      { id: 'log-id', name: 'action_id', type: 'string', value: action('id') },
      { id: 'log-patient', name: 'patient_id', type: 'string', value: action('patientId') },
      { id: 'log-type', name: 'type', type: 'string', value: action('type') },
      { id: 'log-channel', name: 'channel', type: 'string', value: action('channel') },
      { id: 'log-send-at', name: 'send_at', type: 'string', value: '={{ new Date($("Plan actions").item.json.sendAt).toISOString() }}' },
      { id: 'log-value', name: 'value_cents', type: 'number', value: action('value') }
    ] }, options: {}
  }),
  node('sheets', 'Action log', 'googleSheets', 4.5, [1980, 0], {
    operation: 'appendOrUpdate',
    documentId: { __rl: true, mode: 'id', value: 'REPLACE_ME' },
    sheetName: { __rl: true, mode: 'name', value: 'Action log' },
    columns: {
      mappingMode: 'defineBelow',
      value: Object.fromEntries(fields.map(field => [field, '={{ $json.' + field + ' }}'])),
      matchingColumns: ['action_id'],
      schema: fields.map(id => ({ id, displayName: id, required: false, defaultMatch: id === 'action_id',
        display: true, type: id === 'value_cents' ? 'number' : 'string', canBeUsedToMatch: true }))
    },
    options: { cellFormat: 'RAW' }
  }, credential('googleSheetsOAuth2Api', 'Clinic Google Sheets'))
]

const route = name => [{ node: name, type: 'main', index: 0 }]
const connections = {
  Schedule: { main: [route('Fetch appointments')] },
  'Fetch appointments': { main: [route('Plan actions')] },
  'Plan actions': { main: [route('Loop over actions')] },
  'Loop over actions': { main: [[], route('Wait until send time')] },
  'Wait until send time': { main: [route('Channel is SMS')] },
  'Channel is SMS': { main: [route('Send SMS'), route('Channel is email')] },
  'Channel is email': { main: [route('Send email'), route('Loop over actions')] },
  'Send SMS': { main: [route('Prepare action log row')] },
  'Send email': { main: [route('Prepare action log row')] },
  'Prepare action log row': { main: [route('Action log')] },
  'Action log': { main: [route('Loop over actions')] }
}

const workflow = { name: 'Full Course', nodes, connections, active: false, settings: { executionOrder: 'v1' } }
fs.writeFileSync(path.join(__dirname, 'full-course-workflow.json'), JSON.stringify(workflow, null, 2) + '\n')

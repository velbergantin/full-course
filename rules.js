(() => {
  'use strict'

  const HOUR = 3600000
  const DAY = 24 * HOUR
  const LEGACY_HEADER = 'appointment_id,patient_id,patient_name,phone,email,start_at,status,visit_number,plan_visits,fee,sms_opt_out'
  const fields = LEGACY_HEADER.split(',')
  const HEADER = LEGACY_HEADER + ',cancelled_at'
  const statuses = ['booked', 'attended', 'no_show', 'cancelled', 'late_cancel']
  const defaults = {
    name: 'Northside Physio', avgVisitFee: 9500, quietStart: 20, quietEnd: 8,
    dormantDays: 90, gapDays: 10, timeZoneOffsetMinutes: -300
  }

  function* csvRows(text) {
    let row = 1
    let line = 1
    let cells = []
    let cell = ''
    let quoted = false
    let closed = false
    let invalid = false
    let present = false
    for (const char of text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n') + '\n') {
      if (quoted && char !== '"') {
        cell += char
        if (char === '\n') line++
      } else if (quoted) {
        quoted = false
        closed = true
      } else if (closed && char === '"') {
        cell += '"'
        quoted = true
        closed = false
      } else if (char === ',' || char === '\n') {
        cells.push(cell)
        if (char === '\n') {
          if (present || cells.length > 1 || cell.trim()) yield { row, cells, invalid }
          row = ++line
          cells = []
          invalid = false
          present = false
        }
        cell = ''
        closed = false
      } else if (char === '"' && !cell && !closed) {
        quoted = true
        present = true
      } else {
        if (closed || char === '"') invalid = true
        cell += char
      }
    }
    if (quoted) yield { row, cells, invalid: true }
  }

  function offset(value) {
    const match = typeof value === 'string' && value.match(/(Z|([+-])(\d{2}):?(\d{2}))$/i)
    if (!match) return undefined
    if (!match[2]) return 0
    return (match[2] === '-' ? -1 : 1) * (60 * Number(match[3]) + Number(match[4]))
  }

  function parseTimestamp(value) {
    if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:?\d\d)$/i.test(value)) return NaN
    const localDate = value.slice(0, 10)
    const midnight = new Date(localDate + 'T00:00:00Z')
    return Number.isFinite(+midnight) && midnight.toISOString().slice(0, 10) === localDate
      ? Date.parse(value) : NaN
  }

  function parseCSV(text) {
    const rows = csvRows(text)
    const header = rows.next().value
    const columns = header?.cells.map(cell => cell.trim().toLowerCase()) ?? []
    const appointments = []
    const errors = []
    if (!header || header.invalid || new Set(columns).size !== columns.length ||
        columns.some(column => column !== 'cancelled_at' && !fields.includes(column)) || fields.some(field => !columns.includes(field))) {
      return { appointments, errors: [{ row: 1, message: 'Missing or invalid appointment header' }] }
    }

    const integer = value => /^\d+$/.test(value) && Number.isSafeInteger(+value) && +value > 0
    for (const { row, cells, invalid } of rows) {
      const get = key => cells[columns.indexOf(key)]?.trim() ?? ''
      const id = get('appointment_id')
      const patientId = get('patient_id')
      const name = get('patient_name')
      const phone = get('phone').replace(/\D/g, '').slice(-10)
      const email = get('email').toLowerCase()
      const date = get('start_at')
      const startAt = parseTimestamp(date)
      const cancellation = get('cancelled_at')
      const cancelledAt = parseTimestamp(cancellation)
      const status = get('status').toLowerCase()
      const visit = get('visit_number')
      const planVisits = get('plan_visits')
      const fee = get('fee')
      const [whole, fraction = ''] = fee.split('.')
      const cents = Number(whole) * 100 + Number(fraction.padEnd(2, '0'))
      const optOut = get('sms_opt_out').toLowerCase()
      let message
      if (invalid || cells.length !== columns.length) message = 'Malformed CSV row'
      else if (!id || !patientId || !name) message = 'Missing appointment ID, patient ID, or name'
      else if (!phone && !email) message = 'Patient needs a phone or email'
      else if (!Number.isFinite(startAt)) message = 'Invalid start_at'
      else if (cancellation && !Number.isFinite(cancelledAt)) message = 'Invalid cancelled_at'
      else if (!statuses.includes(status)) message = 'Invalid status'
      else if (!integer(visit) || (planVisits && !integer(planVisits))) message = 'Invalid visit count'
      else if (fee && (!/^\d+(?:\.\d{1,2})?$/.test(fee) || !Number.isSafeInteger(cents))) message = 'Invalid fee'
      else if (!/^(yes|no|true|false|1|0)?$/.test(optOut)) message = 'Invalid sms_opt_out'
      if (message) {
        errors.push({ row, message })
        continue
      }
      const appointment = {
        row, id, patientId, name, phone, email, startAt, status, visit: +visit,
        planVisits: planVisits ? +planVisits : null, fee: fee ? cents : null,
        optOut: /^(yes|true|1)$/.test(optOut)
      }
      if (cancellation) appointment.cancelledAt = cancelledAt
      Object.defineProperty(appointment, 'offset', { value: offset(date) })
      appointments.push(appointment)
    }
    return { appointments, errors }
  }

  function patients(appointments) {
    const grouped = Object.create(null)
    const seen = new Set()
    for (const appointment of appointments) {
      if (seen.has(appointment.id)) continue
      seen.add(appointment.id)
      const group = grouped[appointment.patientId] ??= []
      group.push(appointment)
    }
    for (const group of Object.values(grouped)) group.sort((a, b) => a.startAt - b.startAt)
    return grouped
  }

  const patientEmail = group => group.findLast(appointment => appointment.email)?.email ?? ''

  function sendTime(time, zone, clinic, reminder) {
    const { quietStart, quietEnd } = clinic
    const shift = value => {
      const local = value + zone * 60000
      const day = Math.floor(local / DAY) * DAY
      const hour = (local - day) / HOUR
      const wraps = quietStart > quietEnd
      const quiet = wraps ? hour >= quietStart || hour < quietEnd : hour >= quietStart && hour < quietEnd
      return quiet ? day + (wraps && hour >= quietStart ? DAY : 0) + quietEnd * HOUR - zone * 60000 : value
    }
    const shifted = shift(time)
    return reminder && shifted === time ? shift(Math.ceil(time / 300000) * 300000) : shifted
  }

  function plan(appointments, { now, clinic: options } = {}) {
    const clinic = { ...defaults, ...options }
    const time = typeof now === 'string' ? Date.parse(now) : Number(now)
    const zone = offset(now) ?? clinic.timeZoneOffsetMinutes
    const actions = []
    const seen = new Set()
    const summaries = []
    const fee = appointment => appointment.fee ?? clinic.avgVisitFee
    const date = appointment => new Date(appointment.startAt + (appointment.offset ?? zone) * 60000)
      .toISOString().slice(0, 10)

    const groups = patients(appointments)
    for (const [patientId, group] of Object.entries(groups)) {
      const latest = group.at(-1)
      const { name } = latest
      const past = group.filter(a => a.startAt <= time)
      const lastPast = past.at(-1)
      const bookings = group.filter(a => a.status === 'booked' && a.startAt > time)
      const attended = past.filter(a => a.status === 'attended')
      const lastVisit = attended.at(-1)
      const planVisits = past.findLast(a => a.planVisits != null)?.planVisits ??
        bookings.findLast(a => a.planVisits != null)?.planVisits ?? null
      const noShows = past.filter(a => a.status === 'no_show').length
      const lateCancels = past.filter(a => a.status === 'late_cancel').length
      const finished = attended.findLast(a => a.visit === a.planVisits)
      const gap = lastVisit && time - lastVisit.startAt > clinic.gapDays * DAY
      const missed = (noShows + lateCancels) * 5 > past.length
      const atRisk = planVisits !== null && attended.length < planVisits &&
        !bookings.length && (gap || missed)
      const dormant = !bookings.length && time - latest.startAt > clinic.dormantDays * DAY
      const first = name.split(/\s+/)[0]
      const optedOut = group.some(a => a.optOut)
      const channel = optedOut ? (patientEmail(group) ? 'email' : 'none') : (latest.phone ? 'sms' : 'email')

      function add(type, appointment, value, reason, body) {
        const appointmentId = appointment?.id ?? null
        const id = type + ':' + (appointmentId || patientId)
        if (seen.has(id)) return
        seen.add(id)
        const staff = type === 'LATE_CANCEL_FILL'
        const target = staff ? 'email' : channel
        actions.push({
          id, patientId, type, channel: target,
          sendAt: sendTime(time, appointment?.offset ?? zone, clinic, type.startsWith('REMIND_')),
          reason: target === 'none' ? reason + ' Suppressed because SMS is opted out and no email is available.' : reason,
          message: (staff ? 'Hi ' + clinic.name + ' team, ' : 'Hi ' + first + ', ') +
            body + ' [link]' + (target === 'sms' ? '\nReply STOP to opt out' : ''),
          value, appointmentId
        })
      }

      for (const booking of bookings) {
        const hours = (booking.startAt - time) / HOUR
        const type = hours >= 20 && hours <= 28 ? 'REMIND_24H' :
          hours >= 1 && hours <= 3 ? 'REMIND_2H' : null
        if (type) add(type, booking, fee(booking),
          name + ' has a visit booked for ' + date(booking) + '.',
          'a reminder about your ' + clinic.name + ' visit on ' + date(booking) + '. Manage your booking:')
      }
      if (lastPast?.status === 'no_show' && time - lastPast.startAt <= 72 * HOUR && !bookings.length) {
        add('NO_SHOW_REBOOK', lastPast, fee(lastPast), name + ' missed the visit on ' + date(lastPast) + '.',
          'we missed you at ' + clinic.name + '. Book another visit:')
      }
      for (const a of group) {
        if (a.status === 'late_cancel' && a.startAt > time && Number.isFinite(a.cancelledAt) &&
            a.cancelledAt <= time && time - a.cancelledAt <= 48 * HOUR) {
          add('LATE_CANCEL_FILL', a, fee(a), name + ' cancelled the slot on ' + date(a) + '.',
            first + ' cancelled the slot on ' + date(a) + '. Offer it to the waitlist:')
        }
      }
      if (atRisk) {
        const remaining = planVisits - attended.length
        const knownFees = past.filter(a => a.fee != null)
        const average = knownFees.length ? knownFees.reduce((sum, a) => sum + a.fee, 0) / knownFees.length : clinic.avgVisitFee
        add('DROPOUT_RISK', null, Math.round(remaining * average),
          name + ' has ' + remaining + ' visits left. ' + (gap ?
            'Last attended on ' + date(lastVisit) + '.' :
            'Missed ' + (noShows + lateCancels) + ' of ' + past.length + ' appointments.'),
          'you have ' + remaining + ' visits left in your ' + clinic.name + ' plan. Book your next visit:')
      }
      if (finished && time - finished.startAt <= 7 * DAY) {
        add('REVIEW_REQUEST', finished, 0,
          name + ' completed ' + finished.planVisits + ' planned visits on ' + date(finished) + '.',
          'congratulations on completing your plan at ' + clinic.name + '! We would appreciate your feedback:')
      }
      if (dormant && (!finished || time - finished.startAt > 180 * DAY)) {
        // Three visits represent a typical return course start.
        add('REACTIVATE', null, 3 * clinic.avgVisitFee, name + ' last had an appointment on ' + date(latest) + '.',
          'it has been a while since your last appointment at ' + clinic.name + '. Book a visit:')
      }
      summaries.push({
        patientId, name, visitsAttended: attended.length, planVisits, noShows, lateCancels,
        lastVisitAt: lastVisit?.startAt ?? null, nextBookingAt: bookings[0]?.startAt ?? null,
        status: dormant ? 'dormant' : atRisk ? 'at_risk' :
          finished || (planVisits && attended.length >= planVisits) ? 'completed' :
            attended.length ? 'active' : 'new'
      })
    }
    const uniqueAppointments = Object.values(groups).flat()
    const past = uniqueAppointments.filter(a => a.startAt <= time)
    const byType = {}
    let valueAtStake = 0
    let suppressed = 0
    for (const action of actions) {
      byType[action.type] = (byType[action.type] ?? 0) + 1
      if (action.channel === 'none') suppressed++
      else valueAtStake += action.value
    }
    return { actions, patients: summaries, summary: {
      patients: summaries.length, appointments: uniqueAppointments.length, actions: actions.length, byType, valueAtStake,
      noShowRate: past.length ? Math.round(1000 * past.filter(a => a.status === 'no_show').length / past.length) / 10 : 0,
      suppressed
    } }
  }

  const formatCents = cents => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(cents / 100)

  function toActionsCSV(actions, decisions = {}) {
    const escape = value => {
      let cell = String(value)
      if (typeof value === 'string' && /^(?:\s*[=+@-]|[\t\r\n])/.test(cell)) cell = "'" + cell
      return /[",\r\n]/.test(cell) ? '"' + cell.replace(/"/g, '""') + '"' : cell
    }
    return ['action_id,patient,type,channel,send_at,value,reason,decision', ...actions.map(a => [
      a.id, a.patientId, a.type, a.channel, new Date(a.sendAt).toISOString(),
      (a.value / 100).toFixed(2), a.reason, decisions[a.id]?.status ?? 'pending'
    ].map(escape).join(','))].join('\r\n')
  }

  const SAMPLE_NOW = '2026-12-07T09:00:00-05:00'
  const samplePatients = [
    ['Avery Morgan', 5, '10-22 10:00 a 11-05 10:00 a 11-24 10:00 a 12-08 09:00 b', 'yes'],
    ['Blake Shaw', 4, '11-12 09:00 a 11-26 09:00 a 12-08 08:00 b', 'yes'],
    ['Casey Park', 6, '10-29 10:00 a 11-12 10:00 a 11-26 10:00 a 12-08 11:00 b'],
    ['Devon Lane', 4, '11-19 11:00 a 11-30 11:00 a 12-07 11:00 b'],
    ['Ellis Chen', 5, '11-09 09:00 a 11-23 09:00 a 11-30 09:00 a 12-07 11:30 b'],
    ['Finley Reed', 4, '11-20 13:00 a 11-27 13:00 a 12-04 13:00 n'],
    ['Gray Quinn', 5, '11-18 08:00 a 11-25 08:00 a 12-05 08:00 n'],
    ['Harper Bell', 4, '11-19 12:00 a 11-27 12:00 a 12-04 12:00 a 12-07 12:00 l'],
    ['Indigo Hall', 6, '10-19 10:00 a 11-02 10:00 a 11-16 10:00 a 11-25 10:00 a'],
    ['Jules Patel', 6, '10-21 14:00 a 11-04 14:00 a 11-18 14:00 a 11-23 14:00 a'],
    ['Kai Brooks', 5, '11-25 09:00 a 12-01 09:00 n 12-03 09:00 a'],
    ['Logan Cruz', 4, '11-13 13:00 a 11-20 13:00 a 11-27 13:00 a 12-04 13:00 a'],
    ['Marley Fox', 3, '11-20 10:00 a 11-27 10:00 a 12-05 10:00 a'],
    ['Nico West', null, '09-01 09:00 a'],
    ['Oakley Wells', null, '09-02 09:00 a'],
    ['Parker King', 6, '11-18 15:00 a 11-25 15:00 a 12-02 15:00 a 12-10 15:00 b'],
    ['Quinn Stone', 3, '11-17 11:00 a 11-24 11:00 a 12-01 11:00 a'],
    ['Robin Young', 5, '11-17 09:00 a 11-24 09:00 a 12-04 09:30 a 12-07 18:00 l']
  ]
  const sampleStatus = { a: 'attended', b: 'booked', n: 'no_show', l: 'late_cancel' }
  const SAMPLE_CSV = [HEADER, ...samplePatients.flatMap(([name, count, schedule, optOut = ''], i) =>
    schedule.match(/\S+ \S+ \S+/g).map((slot, j) => {
      const [day, hour, status] = slot.split(' ')
      const zone = i === 7 && status === 'l' ? '-08:00' : day.startsWith('09') || day.startsWith('10') ? '-04:00' : '-05:00'
      return ['a' + (i + 1) + '-' + (j + 1), 'p' + (i + 1), name, '202555' + (100 + i).toString().padStart(4, '0'),
        i === 1 ? '' : name.toLowerCase().replace(' ', '.') + '@example.com', '2026-' + day + 'T' + hour + ':00' + zone,
        sampleStatus[status], j + 1, count, j ? '95.00' : '125.00', optOut,
        status === 'l' ? '2026-12-07T08:30:00-05:00' : ''].join(',')
    })
  ), 'bad,row'].join('\r\n')

  const api = { HEADER, parseCSV, patients, patientEmail, plan, formatCents, toActionsCSV, SAMPLE_NOW, SAMPLE_CSV }
  globalThis.FullCourse = api
  if (typeof module !== 'undefined' && module.exports) module.exports = api
})()

# Full Course setup guide for clinic staff

## Try the demo

Open `index.html` and choose **Start guided tour**. Read the sample clinic numbers, open an at-risk patient card, look through the action queue, and approve or skip an action. **Export actions CSV** saves the queue and your decisions to a file. To try importing, choose **Download sample CSV** and then **Upload CSV**. The demo runs in the browser and sends no messages.

## GoHighLevel · Allow 60–90 minutes

Have an admin login, an appointment export, your clinic links, and a staff phone number ready.

1. Create custom fields for prescribed and attended visits. Add the Active, At risk, Done, and Dormant tags.
2. Add a 45-minute calendar called **Physio visit (45 min)**.
3. Create the **Patient journey** pipeline with stages matching the four tags.
4. Import patients and map their visit and contact fields, including SMS opt-outs.
5. Turn on FC1 through FC6 one at a time, starting with appointment reminders.
6. Test each workflow with a staff phone number before using it with patients. Check the recipient, timing, and booking link.

## n8n · Allow 45–60 minutes

Have access to n8n, your booking API, Twilio, Gmail, and Google Sheets. Use a staff test contact.

1. Import [the Full Course workflow](n8n/full-course-workflow.json) into n8n.
2. Add the Booking API, Twilio, Gmail, and Google Sheets credentials in n8n.
3. Set the HTTP node URL to your booking system. Enter your Twilio sender, front-desk address, and clinic links. Use the [README setup notes](README.md#n8n-workflow-configuration) to prepare the action log.
4. Run the workflow manually with staff test data. Check who receives each message and what appears in the action log. Set up deduplication by action ID so repeated checks do not send the same message twice.
5. Activate the workflow once testing passes.

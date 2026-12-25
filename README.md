# Kashf (كشف)

A doctor's clinic as a phone app: patients book and follow their turn, reception runs the day, and the
doctor writes the visit and the prescription. Arabic first, with English, in light and dark.

**[Live demo](https://kashf-hazel.vercel.app)**. Every visitor gets a private, made-up clinic for a day.
Switch between patient, reception and doctor at the top of the screen. Do not enter real details.

| The clinic's door | The doctor's day | A visit |
|---|---|---|
| ![The home page: an enamel clinic sign showing the number being seen now](docs/home.jpg) | ![The doctor's list, with patient 7 inside](docs/today.jpg) | ![A visit with an allergy warning at the top](docs/visit.jpg) |

## What it does

**Patients** need no account and no password.
- Book in three steps, then watch the real queue: who is inside, how many are before you, and the expected time.
- Open the prescription on the phone after the visit, with the phone number used to book.
- Add the booking to the calendar, or cancel it, from one private link.

**Reception**
- Mark arrivals, call the next patient, put urgent cases first, and tell waiting patients the doctor is late.
- Book for someone on the phone or at the desk, and hand over the link as a QR code or by WhatsApp.
- Take cash, InstaPay or card, and see who has not paid.

**The doctor**
- See allergies before anything else. A prescription for a patient with an allergy cannot be signed until the doctor confirms the check.
- Write the visit with drafts that save themselves, and medicines that fill in from earlier prescriptions.
- Print the prescription, set a follow-up, read earlier visits, and check the day's and month's money.

## How the records are protected

- **The database enforces who sees what.** The app signs in as a role that owns nothing, and row-level
  security limits every query to one clinic and one job. Reception cannot read a diagnosis, even through a bug in a page.
- **Medical text is encrypted** (AES-256-GCM) before it is stored, and tied to its patient or visit, so a record copied onto someone else is refused.
- **Patient links are stored as hashes.** A copy of the database opens none of them.
- **Staff sign-in** uses scrypt passwords, optional two-step codes that work once, and sessions that end after 12 hours.
- **The activity log is append-only.** The app has no permission to change or delete it.
- Limits on repeated tries, a strict content security policy, and no third-party scripts, fonts or trackers.

The tests cover the parts that would hurt: twenty people booking the same time at once, two devices calling
the next patient together, one clinic reaching for another's records, and drafts staying with the doctor.

## Before a real clinic uses it

This is a working project, not a certified medical system.
- Phone numbers are not checked by SMS. Fake bookings are only slowed down by limits.
- Clinic hours cannot cross midnight.
- Storing health data has legal duties (in Egypt, Law 151 of 2020). Get advice first.
- Back up `DATA_KEY`. Without it, medical records cannot be read again.

## Run it

You need Node 22 or newer and Postgres.

```bash
npm install
cp .env.example .env.local      # fill in the passwords and DATA_KEY
createdb kashf
npm run db:migrate              # creates the tables and the restricted app role
npm run dev
```

For a real clinic, leave `DEMO_MODE` empty and run `npm run clinic -- create`. It asks for the clinic's
details and the doctor's sign-in. `npm run clinic -- reset-2fa EMAIL` helps a doctor who lost their phone.

Tests need a separate, empty database called `kashf_test`. They erase it each time.

```bash
createdb kashf_test
npm test
```

Built with Next.js, React, TypeScript and Postgres, on Vercel and Neon. MIT licence.

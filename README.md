# Fourche Maline Ticketing System

Staff application for corporate travel and travel-document management. Built with Next.js (App Router), TypeScript, Tailwind CSS and Supabase (database, sign-in, private file storage). The front end is intended for Cloudflare.

## Status: slice 5

Built so far:

- Design tokens and shared building blocks; app shell with a role-based menu and sign-out.
- Wording follows the agency's earlier app (Home, Personnel, Walk-ins, Travel, Document hub). Addresses did not change: Personnel is `/passengers`, Walk-ins is `/customers`, Travel is `/trips`, batch upload is `/imports`.
- Personnel groups: Expatriate and Local are stored on the person; a private customer is a Walk-in. Personnel status on Home is worked out from flights (`src/domain/personnel.ts`) and says "Not known" rather than guess.
- Visas and permits (`entry_documents` table) sit on each profile. They warn 3 months before expiry and do not affect travel readiness.
- Dashboard (`/`) and Trips (`/trips?view=d3|d14|upcoming|past|cancelled`), now reading Supabase.
- Travel readiness rules (`src/domain/readiness.ts`) and the `ReadinessPill` with its checks popover.
- Database: tables, row-level security, append-only activity log and sign-in lockout (`supabase/migrations`), with a rollback script (`supabase/rollback`) and fictional sample data (`supabase/seed.sql`).
- Staff sign-in: email and password, then a 6-digit code from Microsoft Authenticator (required for everyone). Lockout for 10 minutes after 5 wrong passwords, or after 5 wrong authenticator codes, password reset by email, first sign-in (own password, then authenticator), no backup codes (a Staff Admin resets a lost phone), and sign-out after 30 minutes without activity.
- Clients (`/clients`, register, profile with coordinator, passengers, upcoming trips and document alerts), Passengers (`/passengers`) and Customers (`/customers`): add by manual entry, edit contact details, close a profile with a reason. Writes run as the signed-in staff member under row-level security.
- Documents (`/documents`): expiry overview, action-required list, superseded documents; numbers shown masked only. Document intake (`/intake`): upload a passport or Ghana Card, read its machine-readable lines in the staff member's browser (Tesseract, and PDF.js for PDFs, served from `public/ocr`, copied by `scripts/copy-ocr-assets.mjs` before `dev` and `build`), check every field against the original, then save as verified. Files go to the private `travel-documents` bucket only on save.
- New trip (`/trips?new=1`, or from a passenger's profile): one or more flights, a live check of the passenger's document against the dates, and an optional ticket name that the database compares with the verified document. Change or cancel a booked trip at `/trips/<id>`; cancelled trips stay on record with a reason.
- Roles: Staff Admin, Staff and IT (`src/domain/auth-policy.ts`). IT has no access to passenger, document or trip data.

**Not ready for production yet.** See "Known gaps" below.

## Setting up Supabase

New to this? Follow the plain-language, step-by-step version instead: [docs/setup-guide.md](docs/setup-guide.md).

1. Create a Supabase project (region close to Ghana, for example eu-west).
2. Copy `.env.example` to `.env.local` and fill it in from Project Settings > API Keys. Keep the secret key out of git and chat.
3. Run the database migrations, in number order. With the Supabase CLI: `npx supabase link` then `npx supabase db push`. Without it: paste each file in `supabase/migrations/` into the SQL editor and run it, oldest first.
4. Optional sample data: run `supabase/seed.sql` the same way (fictional people only).
5. In the dashboard, match `supabase/config.toml`:
   - Authentication > Sign In / Providers: turn off "Allow new users to sign up". Email provider on.
   - Authentication > Multi-Factor: TOTP enabled.
   - Authentication > Policies (passwords): minimum 8 characters, letters and digits; turn on leaked password protection.
   - Authentication > URL Configuration: Site URL is your address; add `<site>/auth/confirm` as a redirect URL.
   - Email OTP / link expiry: 1800 seconds.
   - Email templates > Reset password: link to `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/sign-in/new-password`.
6. Create the first Staff Admin. In Authentication > Users, "Add user" with their work email and a temporary password (tick "Auto confirm"). Then in the SQL editor:

   ```sql
   insert into public.staff_profiles (user_id, full_name, role)
   select id, 'Full Name', 'staff_admin' from auth.users where email = 'their.work@email';
   ```

   On first sign-in they choose their own password, and set up Microsoft Authenticator. Further staff are added in the app: **User management → Add staff** (Staff Admin or IT).

To undo, run the files in `supabase/rollback/` newest first (`20261225000001…`, `20261222000006…`, `20261222000005…`, `20261222000004…`, `20261222000003…`, `20261222000002…`, `20261222000001…`, `20261221000003…`, `20261221000002…`, `20261221000001…`, then `20261217000002…`, then `20261217000001…`). The core rollback deletes all data in these tables.

Database access tests (`supabase/tests/rls.test.sql`) run with `npx supabase test db`, which needs Docker or a linked project.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Development server on http://localhost:3000 |
| `npm run check` | Type check, lint and unit tests |
| `npm run test:e2e` | Builds, starts on port 3100 and runs the Playwright browser and accessibility tests |

First run of the browser tests needs `npx playwright install chromium`.

### End-to-end tests

Without Supabase settings, only the signed-out tests run; the rest are skipped. To run the screens behind sign-in, use a test Supabase project with the sample data and a test staff account, then save a signed-in session once by hand:

```
npx playwright codegen http://localhost:3000/sign-in --save-storage=e2e/.auth/staff.json
```

Sign in fully (including the authenticator code), close the window, then run with `E2E_STORAGE_STATE=e2e/.auth/staff.json`. The `e2e/.auth` folder is ignored by git; never commit it. Sessions expire, so repeat this when tests start skipping or failing at sign-in.

## Layout

```
src/
  app/                    pages and routes only (kept thin)
    (staff)/              staff screens inside the app shell: Dashboard, Trips, No access
    sign-in/              sign-in, code, set-up, password and reset screens
    auth/confirm/         landing page for email links
  assets/                 company logo
  components/
    brand/                logo component
    auth/                 sign-in forms, one per file
    readiness/            readiness pill and icons
    shell/                sidebar and menu list
    trips/                trip tables
    ui/                   shared building blocks (chips, buttons, cards, tables)
  domain/                 business rules with no screens or database code, plus their tests
  data/                   loads screen data from Supabase (server only) and the shapes it returns
  lib/
    env/                  settings: public.ts (browser-safe) and server.ts (secret key, server only)
    supabase/             server.ts (as the signed-in person) and admin.ts (secret key, server only)
    auth/                 session and role checks, cookie names
  server/
    auth/actions/         sign-in server actions, one file per step
    auth/                 lockout rules, lock counter
    activity-log.ts       append-only activity log
  proxy.ts                runs before every request: session refresh, sign-in redirects, 30-minute timeout
scripts/                  check-browser-bundle.mjs: fails the build if a secret reaches browser code
supabase/                 migrations (run in number order), rollbacks, sample data, database tests, local config
e2e/                      Playwright browser tests
docs/                     setup-guide.md: plain-language, step-by-step setup
```

## Readiness rules

Each booked trip gets three checks: document verified, validity (passport: at least 6 months left at departure; Ghana Card on domestic trips: valid on the day) and name matches booking.

- Any failed check: **Not travel ready**.
- Otherwise any check needing review: **Action required** (for example, a passport valid for less than one month above the minimum).
- Otherwise anything not explicitly passed: **Pending assessment**. An upload is not a verification, and unknown results never count as passed.
- Only when every check passed: **Travel ready**.

The 6-month minimum and 1-month warning margin are constants for now and become Settings in a later slice.

## Known gaps

- The database tests (`supabase/tests/rls.test.sql`) have not been run yet; they need the Supabase CLI.
- Photos and PDFs are read automatically (PDFs: first page only, turned into a picture by PDF.js in the browser). Reading quality depends on the photo: glare and blur make it fail, and staff then type the details.
- Stored document files cannot yet be opened again from a profile; reminders ("Send reminder") come with the Reminders slice.
- Reopening a closed profile from the screen is not built yet (the database already allows it for Staff Admins).
- Password reset links from User management use Supabase's built-in email sender, which sends only a few emails an hour until custom SMTP is set up.
- Data screens load all rows and filter on the server; paging and SQL-side filtering come as data grows.

## Going live

See [docs/going-live.md](docs/going-live.md) for putting the portal on Cloudflare. `npm run cf:preview` runs the Cloudflare version on your computer (needs Node 22.19 or newer).

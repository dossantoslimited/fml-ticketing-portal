# Setup guide: getting the Ticketing System working

This guide is written for someone who is not a developer. Do the parts in order. Each step says what to do and what you should see. If something looks different from what is described, stop and tell Claude what you see on the screen. Supabase changes its menus from time to time.

Allow about 1 hour for Parts 1 to 7.

---

## First, what has been built (in plain words)

Think of the system as three pieces:

1. **The screens.** This is what staff see in the browser: sign-in, Home and Travel. The code lives on your computer in `C:\Users\MacOS\Desktop\fml-ticketing-portal`.
2. **Supabase.** This is an online service that does two jobs for us:
   - **The database:** where passengers, travel documents and trips are stored.
   - **The login service:** it checks passwords and authenticator codes.
3. **The rules.** These decide who can see what. They are written in two places, so that if one is ever wrong the other still protects the data:
   - in the screens (for example, IT never gets a menu link to Trips), and
   - inside the database itself (for example, the database refuses to give trip data to an IT account, even if someone tried to ask it directly).

### How signing in works

1. The person types their email and password.
2. Then they type the 6-digit code from the **Microsoft Authenticator** app on their phone. Everyone must do this. The code changes every 30 seconds.
3. Only then can they see anything.

Extra protections:

| Situation | What happens |
|---|---|
| Someone types the wrong password 5 times | The account is locked for 10 minutes. After the 4th wrong try they get a warning. |
| Someone types an email that does not exist | They get the same message as a wrong password ("Invalid email or password."), so an attacker cannot find out which emails are real. |
| A staff member is idle for 30 minutes | They are signed out automatically. |
| A staff member loses their phone | There are no backup codes. A Staff Admin or IT opens **User management → Manage → Reset verification**. They set up Microsoft Authenticator again on the new phone at their next sign-in. |
| A staff member forgets their password | They click "Forgot password?" and get an email link. The link works once and lasts 30 minutes. |
| A new staff member signs in for the first time | 1) They choose their own password, 2) they set up Microsoft Authenticator. |

### The three roles

| Role | Can see |
|---|---|
| **Staff Admin** | Everything. |
| **Staff** | Day-to-day travel work (Home, Travel, personnel, documents). Not the admin areas (activity log, data retention). |
| **IT** | Only technical areas (activity log, settings). Never passenger, passport or trip information. |

### Words you will see

| Word | Meaning |
|---|---|
| **Project** (in Supabase) | Your company's own private space in Supabase: one database plus one login service. |
| **Migration** | A script that builds the empty tables (like creating the columns of a spreadsheet) and the access rules. You run it once. |
| **Seed data** | Pretend passengers and trips, so you can see the screens working. All names are made up. |
| **Keys** | Long codes that let the screens talk to your Supabase project. Treat the **secret key** like a password. |
| **`.env.local`** | A small private settings file on your computer where the keys go. It is never sent to Git. |
| **Terminal** | The text window in VS Code where you type commands. |

---

## Where every key goes (read this once)

The system uses five settings. Two of them are keys. You never send them to anyone, including Claude. You only paste them into the places below.

| Setting | What it is | Secret? | On your computer | On Cloudflare (when live) |
|---|---|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Your project's address | No | `.env.local` | Build variable |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Key the screens use; the database rules still apply | No | `.env.local` | Build variable |
| `NEXT_PUBLIC_SITE_URL` | The address staff type in the browser | No | `.env.local` | Build variable |
| `SUPABASE_SECRET_KEY` | Master key that skips the database rules | **Yes** | `.env.local` | **Secret** (encrypted), never a plain variable |
| `ALLOWED_EMAIL_DOMAINS` | Work email domains allowed to sign in, separated by commas (e.g. `fourche-maline.com,pmdgl.com`). Anyone else is refused | No | `.env.local` | Plain variable |

Rules that keep the secret key safe:

- **Only names starting with `NEXT_PUBLIC_` are ever sent to the browser.** The secret key does not start with that, and must never be renamed to.
- **The code is locked down three ways:**
  1. The file that reads the secret key is marked "server only". If any browser code tries to use it, the build stops.
  2. The build stops if any setting starting with `NEXT_PUBLIC_` has "SECRET" in its name.
  3. After every build, a check scans all browser files for secret keys and fails if it finds one. You will see `no secrets found` at the end of `npm run build`.
- `.env.local` is ignored by Git, so it is never pushed. Only `.env.example` (with empty values) is pushed.
- If a secret key is ever pasted somewhere public by mistake, go to **Supabase → Project Settings → API Keys**, create a new secret key, delete the old one, and update `.env.local` and Cloudflare.

---

## Part 1: Create the Supabase project (10 minutes)

1. Go to **supabase.com** and sign in (or create an account) using the company's email.
   - Tip: if the company already has a Supabase organisation, ask to be invited to it so the project belongs to the company, not to you personally.
2. Click **New project**.
3. Fill in:
   - **Name:** `fml-ticketing-portal` (or `fml-ticketing-portal-test` if this is just for trying it out).
   - **Database password:** click **Generate a password**, then save it in a password manager. You will rarely need it, but you cannot see it again.
   - **Region:** choose the one closest to Ghana that is offered (a Europe region such as London is usually the closest).
4. Click **Create new project** and wait 1 to 2 minutes until the project dashboard appears.

**You should see:** a project home page with your project name at the top.

---

## Part 2: Put the keys on your computer (5 minutes)

The screens need to know the address of your Supabase project and its keys.

1. In Supabase, click the **Connect** button at the top of the page (or go to **Project Settings → Data API**). Copy the **Project URL**. It looks like `https://abcdefghijkl.supabase.co`.
2. Go to **Project Settings → API Keys**. You will see:
   - a **Publishable key** (starts with `sb_publishable_`). This one is not secret.
   - a **Secret key** (starts with `sb_secret_`). This one **is** secret. Click to reveal and copy it only when you need to paste it.
3. Open VS Code, then **File → Open Folder…** and choose `C:\Users\MacOS\Desktop\fml-ticketing-portal`.
4. In the file list on the left, right-click an empty area and choose **New File…**. Name it exactly: `.env.local`
5. Open `.env.example` (in the same list), copy all of its text, and paste it into `.env.local`.
6. In `.env.local`, fill in the values after the `=` signs, with no spaces and no quote marks:

   ```
   NEXT_PUBLIC_SUPABASE_URL=https://abcdefghijkl.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
   SUPABASE_SECRET_KEY=sb_secret_...
   NEXT_PUBLIC_SITE_URL=http://localhost:3000
   ALLOWED_EMAIL_DOMAINS=fourche-maline.com,pmdgl.com
   ```

7. Save the file (Ctrl+S).

**Important:**
- Never paste the secret key into a chat (including with Claude), an email or a document.
- `.env.local` is already set to be ignored by Git, so it will not be pushed. In VS Code's Source Control panel it should **not** appear in the list of changes. If it does, stop and ask.

---

## Part 3: Build the database (5 minutes)

1. In Supabase, open **SQL Editor** (in the left menu).
2. Click **New query** (or the **+** button).
3. In VS Code, open `supabase/migrations/20261217000001_core.sql`. Select all (Ctrl+A), copy (Ctrl+C).
4. Paste it into the Supabase SQL editor (Ctrl+V) and click **Run**.

**You should see:** "Success. No rows returned."

5. Click **New query** again and do the same with the second file, `supabase/migrations/20261217000002_auth_helpers.sql`. The order matters: always run the files in number order.
   Then do the same with `supabase/migrations/20261221000001_clients_passengers.sql` (clients and passengers). Supabase may warn about "destructive operations": that is expected, click **Run query**.
   Then `supabase/migrations/20261221000002_documents.sql` (documents, and the private file storage for passport photos).
   Then `supabase/migrations/20261221000003_trips.sql` (adding trips).
   Then `supabase/migrations/20261222000001_trip_changes.sql` (changing and cancelling trips).
   Then `supabase/migrations/20261222000002_passenger_phone.sql` (phone number required for new passengers).
   Then `supabase/migrations/20261222000003_staff_access.sql` (Staff Admins and IT manage staff accounts).
   Then `supabase/migrations/20261222000004_activity_log_it_only.sql` (only IT can read the activity log).
   Then `supabase/migrations/20261222000005_settings.sql` (Settings: document rules, sign-in security, staff phone numbers).
   Then `supabase/migrations/20261222000006_delete_and_files.sql` (open stored files; Staff Admins and Staff delete documents and people).
   Then `supabase/migrations/20261225000001_personnel_visas.sql` (Expatriates and Local, visas and work permits).
6. **Skip `supabase/seed.sql`.** It adds pretend passengers and trips, and the system should start empty.

**Check:** open **Table Editor** in the left menu. You should see tables such as `passengers`, `trips`, `travel_documents`, `staff_profiles` and `activity_log`.

If you see a red error instead, copy the error message (not the keys) and send it to Claude.

If you already ran the first file earlier (before this second file existed), you only need to run the second one now.

---

## Part 4: Set the sign-in rules in Supabase (15 minutes)

All of these are under **Authentication** in the left menu. Names may differ slightly; if you cannot find one, tell Claude what you see.

### 4a. Stop strangers creating accounts
1. **Authentication → Sign In / Providers.**
2. Turn **off** "Allow new users to sign up".
3. Make sure the **Email** provider is turned **on**.
4. Click **Save**.

Why: only a Staff Admin should create staff accounts.

### 4b. Turn on authenticator codes
1. **Authentication → Multi-Factor** (sometimes under "Configuration").
2. Make sure **TOTP (App Authenticator)** is **enabled**.
3. Save.

### 4c. Password rules
1. In **Sign In / Providers → Email** (or a "Password" section), set:
   - **Minimum password length:** 8
   - **Password requirements:** letters and digits
2. If you see **"Prevent use of leaked passwords"**, turn it on. (It may need a paid plan; skip it if it is locked.)
3. Set **Email OTP expiration** (or "link expiry") to **1800** seconds (30 minutes).
4. Save.

The screens also add their own rules on top: at least one special character, and the password must not contain the person's name.

### 4d. Tell Supabase where the screens live
1. **Authentication → URL Configuration.**
2. **Site URL:** `http://localhost:3000`
3. Under **Redirect URLs**, click **Add URL** and enter: `http://localhost:3000/auth/confirm`
4. Save.

(When the system goes live on a real web address, these change to that address. Claude will remind you.)

### 4e. Fix the "reset password" email
1. **Authentication → Emails → Templates → Reset Password.**
2. In the message body, find the link (it contains `{{ .ConfirmationURL }}`).
3. Replace the whole link address with exactly this:

   ```
   {{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/sign-in/new-password
   ```

   So the line looks something like:
   `<a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=recovery&next=/sign-in/new-password">Reset your password</a>`
4. Save.

### 4f. Know this about emails
Supabase's built-in email sender is only for testing. It sends very few emails per hour, and may only send to people who are members of your Supabase organisation. For testing that is fine. **Before real staff use the system**, the company must connect its own email service (called "Custom SMTP", under **Authentication → Emails → SMTP Settings**). Claude can walk you through that later.

---

## Part 5: Create the first Staff Admin (5 minutes)

### 5a. Create the login
1. **Authentication → Users → Add user → Create new user.**
2. **Email:** the Staff Admin's work email.
3. **Password:** a temporary password, for example made by a password manager. Note it down to give to the person.
4. Tick **Auto Confirm User**.
5. Click **Create user**.

### 5b. Give them the Staff Admin role
A login on its own has no access. The system only lets someone in if they also have a staff profile with a role.

1. Open **SQL Editor → New query**.
2. Paste this, then change the two things in quotes: the person's **full name** and their **email**:

   ```sql
   insert into public.staff_profiles (user_id, full_name, role)
   select id, 'Full Name Here', 'staff_admin'
   from auth.users
   where email = 'their.email@company.com';
   ```

3. Click **Run**. You should see "Success. 1 row" (or similar).

If it says 0 rows, the email does not match the one in step 5a exactly. Check spelling.

Only the first Staff Admin is added this way. Everyone else is added in the app: **User management → Add staff** (open to Staff Admins and IT). The app shows a temporary password once; give it to the person in person or by phone.

**Why the full name matters:** passwords that contain parts of the person's name are refused, so type the name correctly.

---

## Part 6: Start the system on your computer (5 minutes)

1. In VS Code, open the terminal: **Terminal → New Terminal**.
2. Check it shows the right folder (`C:\Users\MacOS\Desktop\fml-ticketing-portal`). Then type:

   ```
   npm run dev
   ```

   and press Enter.
3. Wait until you see a line with `http://localhost:3000`.
4. Open your browser and go to **http://localhost:3000**.

**You should see:** the Sign in page (not "The system is not set up yet"). If you see "not set up yet", the `.env.local` file is wrong or not saved. Stop the server (click in the terminal and press Ctrl+C), fix the file, and run `npm run dev` again.

Leave the terminal open while you use the system. Closing it stops the system.

---

## Part 7: First sign-in as Staff Admin (10 minutes)

Before you start: install **Microsoft Authenticator** on your phone (free, App Store or Google Play).

1. On the Sign in page, type the Staff Admin email and the temporary password. Click **Continue**.
2. **Create your password.** Choose a new password. The ticks turn green as each rule is met. Click **Save password**.
3. **Set up verification.**
   - On your phone, open Microsoft Authenticator, tap **+**, choose **Other account**, and scan the QR code on screen.
   - Type the 6-digit code the app shows. Click **Verify and continue**.
4. You go straight to the dashboard.

**You should see:** an empty Home screen (no flights yet), and your name and "Staff Admin" at the bottom of the menu.

### Quick tests (5 minutes)
Try each one and note what happens:

- [ ] Click **Sign out** (bottom of the menu). Sign in again: email, password, then the code from your phone.
- [ ] Type a wrong password 4 times. On the 4th you should see a warning. (Don't do a 5th unless you want to wait 10 minutes.) Then sign in correctly.
- [ ] Click a coloured readiness pill on Home. A box explains the 3 checks.
- [ ] Open **Trips** and click the different filters.

---

## Part 8: Tell Claude when you get here

Send a message such as: "Supabase is set up and I signed in." Do **not** send any keys.

Claude will then:
- check the database access rules work as intended (for example, that an IT account really cannot see trips),
- fix anything that did not behave as described,
- start the next part of the system.

---

## Later, before real staff use it (not today)

These are needed before going live. Claude will walk you through each one when it is time:

1. **Company email sending** (Custom SMTP), so reset emails reach every staff member.
2. **Hosting on Cloudflare**, so staff can open the system from a web address instead of your computer.
3. **Change the addresses** in Part 4d and `.env.local` to the real web address.
4. **Supabase paid plan** (recommended) for daily backups and leaked-password protection.
5. ~~The Staff screen~~ Done: **User management** (Staff Admins and IT).

---

## If something goes wrong

| What you see | What to do |
|---|---|
| "The system is not set up yet" | `.env.local` is missing, misnamed or not saved. Check Part 2, then restart (Ctrl+C, then `npm run dev`). |
| "This account does not have access" | The person has a login but no staff profile. Do Part 5b. |
| "Invalid email or password" with the right password | Check the user was created with **Auto Confirm User** ticked (Part 5a). |
| "Account locked" | Wait 10 minutes. Or in Table Editor, open `sign_in_attempts` and delete its rows. |
| The authenticator code is always "incorrect" | Make sure the phone's clock is set automatically (phone Settings → Date & time → automatic). |
| Lost phone | In the app: **User management → Manage → Reset verification**. If nobody can sign in: in Supabase **Authentication → Users**, open the person and remove their MFA factor. |
| The reset email never arrives | Check junk mail. Remember Part 4f: the built-in sender is limited. |
| A red error in the SQL Editor | Copy the error text (never the keys) and send it to Claude. |

# Going live on Cloudflare

This puts the portal on the internet, so staff can open it from any computer. The data stays in Supabase.
Do these steps once. After that, every push to GitHub updates the live site by itself.

**Never paste a key into a file, a chat, or GitHub.** Keys only go into the Cloudflare and Supabase screens below.

---

## Before you start

- Everything works when you test on your computer.
- Your latest work is pushed to GitHub.
- **The company account needs the Workers Paid plan** (Cloudflare shows the price before you agree; it was 5 US dollars a month when this was written). The free plan allows each page only 10 milliseconds of computing time, which is too little for a sign-in system like this: pages would fail at random.

## Step 1: Connect the GitHub project

1. Sign in to the company Cloudflare account at dash.cloudflare.com.
2. Open **Workers & Pages** and click **Create application**.
3. Choose **GitHub**. Sign in to GitHub if asked, and allow the **dossantoslimited** organisation.
4. Choose the repository **fml-ticketing-portal**.
5. Fill in:
   - **Project name:** `fml-ticketing-portal` (exactly this, or the build fails)
   - **Build command:** `npx opennextjs-cloudflare build`
   - **Deploy command:** `npx opennextjs-cloudflare deploy`
6. Under **Build variables and secrets**, add these three:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | The same as in your `.env.local` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The same as in your `.env.local` (starts with `sb_publishable_`) |
| `NEXT_PUBLIC_SITE_URL` | `https://example.com` for now. You change it in Step 3 |

**Do not put the secret key here.** It goes in Step 2.

7. Click **Save and Deploy** and wait a few minutes. Cloudflare then shows the address, ending in `.workers.dev`. Copy it.

If you did not see the variables in step 6, open the project → **Settings** → **Build** → **Build variables and secrets**, add them there, then retry the build.

## Step 2: Add the secret key and the email rule

Open the project → **Settings** → **Variables and Secrets**, and add:

| Type | Name | Value |
|---|---|---|
| **Secret** | `SUPABASE_SECRET_KEY` | The same as in your `.env.local` (starts with `sb_secret_`) |
| Text | `ALLOWED_EMAIL_DOMAINS` | The same as in your `.env.local` |

The secret key must be type **Secret**, never Text. Save, and deploy if it asks.

## Step 3: Tell the system its address

1. In Cloudflare: project → **Settings** → **Build** → **Build variables and secrets**. Change `NEXT_PUBLIC_SITE_URL` to the address from Step 1, starting with `https://` and with no `/` at the end.
2. In Supabase: **Authentication** → **URL Configuration**.
   - **Site URL:** the same address.
   - **Redirect URLs:** add the same address followed by `/**`. Keep the `http://localhost:3000` one, so testing on your computer still works.
3. In Cloudflare: open the latest build and retry it, so the new address is used.

## Step 4: Check it

1. Open the address. You should see the sign-in page.
2. Sign in with your password and Microsoft Authenticator code.
3. Open a passenger, a document file, and Itinerary imports.

If something fails, open the project → **Observability** (logs) and tell Claude what the message says (never the keys).

## Later: your own address

When the company wants `portal.fourche-maline.com` instead of `.workers.dev`: project → **Settings** → **Domains & Routes** → **Add** → **Custom domain**. Then repeat Step 3 with the new address.

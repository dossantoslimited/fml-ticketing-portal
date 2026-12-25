# Going live on Cloudflare

This puts the portal on the internet, so staff can open it from any computer. The data stays in Supabase.
Do these steps once. After that, every push to GitHub updates the live site by itself.

**Never paste a key into a file, a chat, or GitHub.** Keys only go into the Cloudflare and Supabase screens below.

---

## Before you start

- Everything works when you test on your computer.
- Your latest work is pushed to GitHub.

## Step 1: Connect the GitHub project to Cloudflare

1. Sign in to the company Cloudflare account at dash.cloudflare.com.
2. In the left menu, click **Compute (Workers)** → **Workers & Pages**.
3. Click **Create** → **Import a repository**.
4. Connect GitHub if asked, and choose the **dossantoslimited** organisation, then **fml-ticketing-portal**.
5. Fill in:
   - **Project name:** `fml-ticketing-portal` (exactly this, it must match the project's settings file)
   - **Build command:** `npx opennextjs-cloudflare build`
   - **Deploy command:** `npx opennextjs-cloudflare deploy`
6. Open **Advanced settings** → **Build variables** and add:

| Name | Value | Where you find it |
|---|---|---|
| `NODE_VERSION` | `24` | Type it as shown |
| `NEXT_PUBLIC_SUPABASE_URL` | Your project address | Supabase → Project Settings → API Keys (same as in `.env.local`) |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | The publishable key (`sb_publishable_…`) | Same place |
| `NEXT_PUBLIC_SITE_URL` | Leave as `https://example.invalid` for now | You change it in Step 3 |

7. Click **Deploy**. The first build takes a few minutes. When it finishes, Cloudflare shows the address, ending in `.workers.dev`. Copy it.

## Step 2: Add the secret key and the email rule

1. Open the project → **Settings** → **Variables and Secrets** → **Add**.
2. Add:

| Type | Name | Value |
|---|---|---|
| **Secret** | `SUPABASE_SECRET_KEY` | The secret key (`sb_secret_…`), from Supabase → Project Settings → API Keys |
| Text | `ALLOWED_EMAIL_DOMAINS` | `fourche-maline.com,pmdgl.com` |

The secret key must be type **Secret** (hidden), never Text.

## Step 3: Tell the system its new address

1. In Cloudflare, project → **Settings** → **Build** → **Variables**: change `NEXT_PUBLIC_SITE_URL` to the address from Step 1 (for example `https://fml-ticketing-portal.your-account.workers.dev`).
2. In Supabase → **Authentication** → **URL Configuration**:
   - **Site URL:** the same address.
   - **Redirect URLs:** add the address followed by `/**`.
3. In Cloudflare, project → **Deployments** → **Retry deployment** (or push anything to GitHub) so the new address is used.

## Step 4: Check it

1. Open the address. You should see the sign-in page.
2. Sign in with your password and Microsoft Authenticator code.
3. Open a passenger, a document file, and Itinerary imports.

If something fails, open the project → **Observability** (logs) and tell Claude what the message says (never the keys).

## Later: your own address

When the company wants `portal.fourche-maline.com` instead of `.workers.dev`: project → **Settings** → **Domains & Routes** → **Add** → **Custom domain**. Then repeat Step 3 with the new address.

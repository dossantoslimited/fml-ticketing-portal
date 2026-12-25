// Settings for running this app on Cloudflare (OpenNext adapter).
// No page cache is kept between requests: every page shows live data behind a sign-in anyway.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";

export default defineCloudflareConfig({});

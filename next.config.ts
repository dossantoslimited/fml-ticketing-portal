import type { NextConfig } from "next";

// Stop the build if a secret was named with NEXT_PUBLIC_ by mistake:
// anything with that prefix is copied into the code every visitor downloads.
const leakedNames = Object.keys(process.env).filter((name) => name.startsWith("NEXT_PUBLIC_") && /SECRET|SERVICE_ROLE|PRIVATE/i.test(name));
if (leakedNames.length) {
  throw new Error(`These settings look secret but start with NEXT_PUBLIC_, which would publish them: ${leakedNames.join(", ")}`);
}

const nextConfig: NextConfig = {
  // Every staff page is built for the signed-in person on each request. Cache Components stays off:
  // the Cloudflare adapter does not support it yet, and with it on, pages fail there with an error 500.

  // Document uploads: up to 10 MB per file, and a Ghana Card has two files.
  experimental: {
    serverActions: { bodySizeLimit: "21mb" },
  },

  // Security headers sent with every page.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          // Do not let other websites show these pages inside a frame (stops click-jacking).
          { key: "X-Frame-Options", value: "DENY" },
          // Browsers must not guess file types.
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Send only the site name, not full addresses, when following links elsewhere.
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Switch off device features the system never uses.
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },

  // Tailwind CSS is processed by its own plug-in.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;

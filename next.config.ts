import type { NextConfig } from "next";

const config: NextConfig = {
  // Docker builds set NEXT_OUTPUT=standalone for a small self-contained image; plain `npm start` uses the normal output.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
  // These read files / native assets at runtime and must not be bundled.
  serverExternalPackages: ["pdfkit", "exceljs", "@prisma/client", "bcryptjs"],
  outputFileTracingIncludes: { "/api/**/*": ["./assets/fonts/**/*"] },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
    ];
  },
};
export default config;

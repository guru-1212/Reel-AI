import type { NextConfig } from "next";

/** `npm run build:mobile`: the static build that is packed into the Android app. */
const mobile = process.env.NEXT_PUBLIC_LOCAL_MODE === "1";

const nextConfig: NextConfig = {
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  ...(mobile ? { output: "export", distDir: "out-mobile", images: { unoptimized: true } } : {}),
};

export default nextConfig;

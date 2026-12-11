import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {(phase: string) => import('next').NextConfig} */
export default function createNextConfig(phase) {
  const isDev = phase === "phase-development-server";

  return {
    reactStrictMode: true,
    outputFileTracingRoot: __dirname,
    // Isolate dev artifacts from production build artifacts to prevent manifest/chunk collisions
    distDir: isDev ? ".next-dev" : ".next",
    env: {
      NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL || "http://localhost:8000/api/v1",
      NEXT_PUBLIC_REVERB_HOST: process.env.NEXT_PUBLIC_REVERB_HOST || "localhost",
      NEXT_PUBLIC_REVERB_PORT: process.env.NEXT_PUBLIC_REVERB_PORT || "8080",
      NEXT_PUBLIC_REVERB_KEY: process.env.NEXT_PUBLIC_REVERB_KEY || "myconnect-reverb-key",
    },
  };
}

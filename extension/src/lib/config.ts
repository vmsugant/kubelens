/** Backend base URL — set via PLASMO_PUBLIC_BACKEND_URL in .env.development */
export const BACKEND_URL =
  process.env.PLASMO_PUBLIC_BACKEND_URL ?? "http://localhost:8000"

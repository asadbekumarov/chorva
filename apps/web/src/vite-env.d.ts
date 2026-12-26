/// <reference types="vite/client" />

interface ImportMetaEnv {
  /**
   * Base URL of the ChorvaBozor API (for example `https://api.example.com`).
   * Leave empty in development to call same-origin `/api/*`, which Vite proxies
   * to `http://localhost:3000`.
   */
  readonly VITE_API_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

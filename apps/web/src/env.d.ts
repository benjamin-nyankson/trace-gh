// Public (browser) environment variables. Next.js inlines NEXT_PUBLIC_* at build time, so they
// must never hold secrets. Declared here so they can be read with dot access.
declare namespace NodeJS {
  interface ProcessEnv {
    /** MapLibre style for the dark theme. Defaults to OpenFreeMap "dark". */
    readonly NEXT_PUBLIC_MAP_STYLE_URL_DARK?: string;
    /** MapLibre style for the light theme. Defaults to OpenFreeMap "positron". */
    readonly NEXT_PUBLIC_MAP_STYLE_URL_LIGHT?: string;
  }
}

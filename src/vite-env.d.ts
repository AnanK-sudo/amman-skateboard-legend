/// <reference types="vite/client" />

/** Short hashes of the files in public/, by path; empty on the dev server. See vite.config.ts */
declare module 'virtual:versions' {
  const versions: Record<string, string>;
  export default versions;
}

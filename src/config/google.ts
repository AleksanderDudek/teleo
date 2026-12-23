/**
 * The OAuth client of the optional cloud backup (DECISIONS #172; how to make one: docs/GOOGLE_DRIVE.md). A client id is
 * public by design — Google ties it to the site's address — and there is no secret. Empty = the cloud backup is hidden.
 */
export const GOOGLE_CLIENT_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? ''
export const cloudAvailable = GOOGLE_CLIENT_ID !== ''

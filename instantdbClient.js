import { init } from '@instantdb/react';

const APP_ID = import.meta.env.VITE_INSTANTDB_APP_ID;

// If the app ID is ever missing from the host's settings, keep the site up:
// the contact form still emails, it just skips the database record.
export const db = APP_ID ? init({ appId: APP_ID }) : null;

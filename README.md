# Polling Station Information/Management

An Angular dashboard for managing polling-station elector records for Parts 205 and 206.

## Features

- Filter and manage the elector roll by part, section, age, gender, and voting status.
- View household members in the family / house directory.
- Print booth slips and export elector records.
- Compare current records with the 2003 audit data.
- Review section and demographic analytics.
- Draft one-to-one festival greetings from the family directory when an elector has a valid mobile number.

## Requirements

- Node.js compatible with Angular 21
- npm

## Setup

Install dependencies and start the development server:

```bash
npm ci
npm start
```

Open [http://localhost:4200](http://localhost:4200). The development server reloads when source files change.

## Build and tests

```bash
npm run build
npm test
```

Production build output is written to `dist/`.

## Deploy on Netlify

The repository includes `netlify.toml` with the Angular production build command, publish directory, Node.js version, and SPA route fallback.

1. Push the project to a Git provider supported by Netlify.
2. In Netlify, choose **Add new site** → **Import an existing project** and select the repository.
3. Keep the detected build settings from `netlify.toml`, then deploy.

The elector records are bundled into the client-side JavaScript, and this app has no authentication or backend. A default Netlify site is public; anyone with access to it can inspect the shipped records. Confirm you are authorized to publish this personal data, or add access controls and a protected data service before deploying.

## Elector data

The bundled records are in:

- `src/app/data/part-205.data.ts`
- `src/app/data/part-206.data.ts`
- `src/app/data/audit-2003.data.ts`

Elector records include `mobileNo`. Set it to a valid number to show the WhatsApp greeting icon in the family directory; use `null` when no number is available. If importing the database schema, map its `MobileNo` column to the app's `mobileNo` property.

## WhatsApp and contact privacy

The app does not send WhatsApp messages automatically and has no WhatsApp Business API integration. The per-elector action requires explicit opt-in, saves the consent and phone association in this browser's local storage, and opens WhatsApp with a prefilled draft. The operator must review and press **Send** in WhatsApp. Local storage is not encrypted or synced, so use this only on a trusted device. The general festival composer is draft-only.

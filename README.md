# Polling Station Management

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

## Elector data

The bundled records are in:

- `src/app/data/part-205.data.ts`
- `src/app/data/part-206.data.ts`
- `src/app/data/audit-2003.data.ts`

Elector records include `mobileNo`. Set it to a valid number to show the WhatsApp greeting icon in the family directory; use `null` when no number is available. If importing the database schema, map its `MobileNo` column to the app's `mobileNo` property.

## WhatsApp and contact privacy

The app does not send WhatsApp messages automatically and has no WhatsApp Business API integration. The per-elector action requires explicit opt-in, saves the consent and phone association in this browser's local storage, and opens WhatsApp with a prefilled draft. The operator must review and press **Send** in WhatsApp. Local storage is not encrypted or synced, so use this only on a trusted device. The general festival composer is draft-only.

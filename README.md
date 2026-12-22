# Radhika Sales Agency Website

Bilingual (English/Marathi) website + admin backend for Radhika Sales Agency.

## Local run (Windows)
1. Double-click `start-website.bat`
   OR run:
   ```bat
   npm.cmd install
   node server.js
   ```
2. Open http://localhost:3000

## Admin
- URL: `/admin/login`
- Default admin: `admin@radhikasales.com` / `admin123`
- Default staff: `staff@radhikasales.com` / `admin123`

**Change both passwords after first login.**

## Important notes
- Uses SQLite database at `data/app.db`.
- For production hosting, use a platform with **persistent disk/volume** so data is not lost.
- Set environment variables from `.env.example`.

## Production env
- `PORT` - provided by host
- `SESSION_SECRET` - long random secret
- Optional Google OAuth: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`
- Optional WhatsApp notifications: `ADMIN_NOTIFY_WEBHOOK` or WhatsApp Cloud API vars

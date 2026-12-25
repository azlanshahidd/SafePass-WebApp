# SafePass

**SafePass** is a secure, multi-cloud file access platform that lets you browse, upload, and download files from Google Drive, Dropbox, and pCloud through a single interface — without ever exposing your storage provider passwords on shared or untrusted devices.

You sign into SafePass once with your own credentials. After that, your storage provider passwords never touch any device you use SafePass on.

---

## Table of Contents

- [How It Works](#how-it-works)
- [Screenshots](#screenshots)
- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Getting Started](#getting-started)
  - [1. Clone the Repository](#1-clone-the-repository)
  - [2. Install Dependencies](#2-install-dependencies)
  - [3. Configure Environment Variables](#3-configure-environment-variables)
  - [4. Set Up OAuth Applications](#4-set-up-oauth-applications)
    - [Google Drive](#google-drive)
    - [Dropbox](#dropbox)
    - [pCloud](#pcloud)
  - [5. Run the Server](#5-run-the-server)
- [Environment Variable Reference](#environment-variable-reference)
- [Usage Guide](#usage-guide)
- [Security Model](#security-model)
- [Responsive Design](#responsive-design)
- [License](#license)
- [Credits](#credits)

---

## Screenshots

### Homepage

![Homepage](screenshots/home.PNG)

### Homepage — Mobile

![Homepage Mobile](screenshots/home%20mobile.PNG)

### Sign In

| Desktop | Mobile |
|---|---|
| ![Sign In](screenshots/signin%20web.PNG) | ![Sign In Mobile](screenshots/signin%20mobile.PNG) |

### Sign Up

| Desktop | Mobile |
|---|---|
| ![Sign Up](screenshots/signup%20web.PNG) | ![Sign Up Mobile](screenshots/signup%20mobile.PNG) |

### File Browser

| Desktop | Mobile |
|---|---|
| ![App](screenshots/app%20web.PNG) | ![App Mobile](screenshots/app%20mobile.PNG) |

### Storage Providers

![Providers](screenshots/providers.PNG)

### Settings

| Desktop | Mobile |
|---|---|
| ![Settings](screenshots/settings%20web.PNG) | ![Settings Mobile](screenshots/app%20settings%20mobile.PNG) |

---

## How It Works

1. **Create a SafePass account** — register with an email and a strong password. This is the only password you will ever type on shared or unfamiliar devices.
2. **Connect your storage** — click "Connect" next to Google Drive, Dropbox, or pCloud. You are taken directly to that provider's own official OAuth login page. SafePass never sees your storage password; it only receives a limited access token back.
3. **Sign in anywhere** — on any subsequent sign-in from a new device, SafePass sends a one-time 6-character code to your email to verify the device before granting access.
4. **Trust a device** — optionally mark a device as trusted for 30 days so you skip the code on that device next time.
5. **Access your files** — browse, search, upload, and download files across all your connected providers from one place.

---

## Features

- **Zero storage-password exposure** — connections happen on the provider's own login page via OAuth 2.0. SafePass only ever holds a limited-scope access token.
- **New-device OTP verification** — unrecognized devices require a 6-character email code before access is granted.
- **Trusted devices** — optional 30-day device trust with full revocation control.
- **Multi-provider support** — Google Drive, Dropbox, and pCloud in a single interface.
- **File operations** — browse folders, search by name, upload files, download files.
- **Security log** — every sign-in, device trust, password change, and provider connection is recorded and shown in your account.
- **Password management** — change your SafePass password at any time with current-password verification.
- **Fully responsive** — desktop sidebar layout on wide screens, hamburger drawer navigation on mobile and tablet.
- **Animated 3D hero globe** — WebGL-powered rotating icosahedron with security icon sprites on the homepage, built with Three.js.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Runtime | Node.js ≥ 18 |
| Server framework | Express 4 |
| Authentication | bcryptjs (passwords), jsonwebtoken (sessions & trusted devices) |
| Token storage | AES-256-GCM encryption at rest |
| Database | JSON flat-file (`data/vaultway.json`) — no database server required |
| Email | Resend (swappable — see `server/utils/email.js`) |
| Security headers | Helmet |
| Rate limiting | express-rate-limit |
| Frontend | Vanilla HTML, CSS, JavaScript — no framework, no build step |
| 3D graphics | Three.js (vendored, no CDN dependency) |
| OAuth providers | Google APIs, Dropbox SDK, pCloud REST |

---

## Project Structure

```
secure-cloud-platform/
├── data/                      # JSON flat-file database (auto-created)
│   └── vaultway.json
├── public/                    # Frontend — served statically
│   ├── css/
│   │   ├── main.css           # Design system + marketing pages
│   │   └── app.css            # Authenticated app shell
│   ├── js/
│   │   ├── api.js             # Fetch wrapper
│   │   ├── app.js             # File browser logic
│   │   ├── homepage.js        # Three.js globe animation
│   │   ├── providerLogos.js   # SVG logos + labels for all providers
│   │   ├── settings.js        # Settings panels logic
│   │   ├── signin.js          # Sign-in flow + OTP step
│   │   ├── signup.js          # Registration flow
│   │   ├── reveal.js          # Scroll-reveal animations
│   │   └── pageTransitions.js # View transition animations
│   ├── index.html             # Homepage / marketing
│   ├── app.html               # Authenticated file browser
│   ├── settings.html          # Account settings
│   ├── signin.html            # Sign in
│   ├── signup.html            # Create account
│   ├── privacy.html           # Privacy policy
│   ├── terms.html             # Terms of service
│   └── contact.html           # Contact page
├── server/
│   ├── config/
│   │   └── env.js             # Environment variable validation
│   ├── db/
│   │   ├── store.js           # JSON flat-file data store
│   │   └── migrate.js         # Schema migration helper
│   ├── middleware/
│   │   ├── auth.js            # JWT session middleware
│   │   ├── errorHandler.js    # Global error handler
│   │   └── rateLimiter.js     # Rate limiting middleware
│   ├── models/
│   │   ├── user.js            # User accounts
│   │   ├── oauthToken.js      # Encrypted provider tokens
│   │   ├── otp.js             # One-time codes
│   │   ├── trustedDevices.js  # Trusted device records
│   │   └── securityLog.js     # Security event log
│   ├── routes/
│   │   ├── auth.js            # /api/auth/*
│   │   ├── settings.js        # /api/settings/*
│   │   ├── files.js           # /api/files/*
│   │   └── providers/
│   │       ├── google.js      # Google Drive OAuth + file API
│   │       ├── dropbox.js     # Dropbox OAuth + file API
│   │       └── pcloud.js      # pCloud OAuth + file API
│   ├── services/
│   │   └── providerRouter.js  # Routes file operations to correct provider
│   └── utils/
│       ├── crypto.js          # AES-256-GCM token encryption
│       ├── email.js           # Email sending (Resend adapter)
│       ├── otp.js             # OTP generation and verification
│       └── token.js           # JWT helpers
├── .env.example               # Environment variable template
├── package.json
└── README.md
```

---

## Prerequisites

- **Node.js 18 or later** — [nodejs.org](https://nodejs.org)
- **npm** (comes with Node.js)
- A free account on [Resend](https://resend.com) (or another email provider) for OTP delivery — optional for local testing, codes print to the terminal if no key is configured
- OAuth app credentials for whichever storage providers you want to enable (see below)

---

## Getting Started

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/secure-cloud-platform.git
cd secure-cloud-platform
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Configure Environment Variables

Copy the example file and fill in your values:

```bash
cp .env.example .env
```

Open `.env` in a text editor. At minimum, fill in the three secret keys — everything else has sensible defaults for local development:

```bash
# Generate each with:
openssl rand -hex 32
```

```env
SESSION_JWT_SECRET=<your-64-char-hex>
TRUSTED_DEVICE_JWT_SECRET=<different-64-char-hex>
TOKEN_ENCRYPTION_KEY=<32-byte-hex>
```

> **Never commit your `.env` file.** It is already listed in `.gitignore`.

### 4. Set Up OAuth Applications

You only need to configure the providers you want to use. Any provider whose credentials are left blank will simply not be available to connect.

#### Google Drive

1. Go to [Google Cloud Console](https://console.cloud.google.com) and create a new project (or select an existing one).
2. Navigate to **APIs & Services → Library** and enable the **Google Drive API**.
3. Go to **APIs & Services → Credentials** and click **Create Credentials → OAuth client ID**.
4. Choose **Web application**.
5. Under **Authorized redirect URIs**, add:
   ```
   http://localhost:3000/api/providers/google/callback
   ```
6. Copy the **Client ID** and **Client Secret** into your `.env`:
   ```env
   GOOGLE_CLIENT_ID=your-client-id
   GOOGLE_CLIENT_SECRET=your-client-secret
   GOOGLE_REDIRECT_URI=http://localhost:3000/api/providers/google/callback
   ```
7. Under **APIs & Services → OAuth consent screen**, add your email as a test user while in development mode.

#### Dropbox

1. Go to [Dropbox App Console](https://www.dropbox.com/developers/apps) and click **Create app**.
2. Choose **Scoped access** → **Full Dropbox** (or **App folder** if you prefer restricted access).
3. Give your app a name.
4. Under **OAuth 2 → Redirect URIs**, add:
   ```
   http://localhost:3000/api/providers/dropbox/callback
   ```
5. Copy the **App key** and **App secret** into your `.env`:
   ```env
   DROPBOX_CLIENT_ID=your-app-key
   DROPBOX_CLIENT_SECRET=your-app-secret
   DROPBOX_REDIRECT_URI=http://localhost:3000/api/providers/dropbox/callback
   ```

#### pCloud

1. Go to [pCloud App Console](https://docs.pcloud.com) and register a new application.
2. Set the redirect URI to:
   ```
   http://localhost:3000/api/providers/pcloud/callback
   ```
3. Copy the **Client ID** and **Client Secret** into your `.env`:
   ```env
   PCLOUD_CLIENT_ID=your-client-id
   PCLOUD_CLIENT_SECRET=your-client-secret
   PCLOUD_REDIRECT_URI=http://localhost:3000/api/providers/pcloud/callback
   ```

### 5. Run the Server

**Development** (auto-restarts on file changes — requires Node.js 18+):

```bash
npm run dev
```

**Production:**

```bash
npm start
```

The server starts on `http://localhost:3000` by default. Open that URL in your browser.

---

## Environment Variable Reference

| Variable | Required | Default | Description |
|---|---|---|---|
| `PORT` | No | `3000` | Port the server listens on |
| `NODE_ENV` | No | `development` | `development` or `production` |
| `APP_BASE_URL` | No | `http://localhost:3000` | Full base URL — used in OAuth callbacks and email links |
| `SESSION_JWT_SECRET` | **Yes** | — | Secret for signing session JWTs. Generate with `openssl rand -hex 32` |
| `TRUSTED_DEVICE_JWT_SECRET` | **Yes** | — | Separate secret for trusted-device tokens |
| `TOKEN_ENCRYPTION_KEY` | **Yes** | — | 32-byte hex key for AES-256-GCM encryption of OAuth tokens |
| `SESSION_IDLE_TIMEOUT_MINUTES` | No | `20` | Minutes of inactivity before a session expires |
| `TRUSTED_DEVICE_DAYS` | No | `30` | How many days a trusted device skips the OTP |
| `OTP_TTL_MINUTES` | No | `8` | How long a one-time code is valid |
| `OTP_MAX_ATTEMPTS` | No | `5` | Failed attempts before an OTP is invalidated |
| `OTP_RESEND_COOLDOWN_SECONDS` | No | `60` | Minimum seconds between OTP resend requests |
| `EMAIL_PROVIDER` | No | `resend` | Email adapter (`resend` is the only built-in one) |
| `RESEND_API_KEY` | No | — | Your Resend API key. Leave blank to print emails to the terminal instead |
| `EMAIL_FROM` | No | — | Sender name and address, e.g. `SafePass <no-reply@yourdomain.com>` |
| `GOOGLE_CLIENT_ID` | No | — | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | No | — | Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | No | — | Must match what is registered in Google Cloud Console |
| `DROPBOX_CLIENT_ID` | No | — | Dropbox app key |
| `DROPBOX_CLIENT_SECRET` | No | — | Dropbox app secret |
| `DROPBOX_REDIRECT_URI` | No | — | Must match what is registered in the Dropbox App Console |
| `PCLOUD_CLIENT_ID` | No | — | pCloud OAuth client ID |
| `PCLOUD_CLIENT_SECRET` | No | — | pCloud OAuth client secret |
| `PCLOUD_REDIRECT_URI` | No | — | Must match what is registered in the pCloud App Console |

---

## Usage Guide

### Creating an Account

1. Open `http://localhost:3000` and click **Sign Up** or **Create your account**.
2. Enter your email address and choose a strong password (minimum 10 characters). This is the only password you will type on shared devices — keep it secure.
3. You are redirected to the app. Connect a storage provider to get started.

### Connecting a Storage Provider

1. After signing in, if no providers are connected the app shows provider chips — click **Connect** next to the provider you want.
2. You are taken to that provider's own login page. Sign in there with your storage account credentials.
3. After authorizing, you are redirected back to SafePass and your files appear.

You can connect multiple providers and switch between them using the sidebar filter.

### Signing In from a New Device

1. Enter your email and SafePass password on the sign-in page and click **Continue**.
2. If the device is unrecognized, a 6-character one-time code is sent to your email. Enter it in the code boxes.
3. Optionally check **Trust this device for 30 days** to skip the code on this device next time.

> **Local development tip:** If `RESEND_API_KEY` is not set, the OTP code is printed directly to your terminal window instead of being emailed.

### Managing Your Account

Go to **Settings** (the gear icon in the topbar) to:

- **Connected storage** — connect or disconnect providers. Each connection is made through that provider's own login page.
- **Trusted devices** — see all devices you have marked as trusted and revoke any you no longer recognize.
- **Security log** — a full history of sign-ins, device trusts, password changes, and provider connections, including IP addresses.
- **Change password** — update your SafePass password. Requires your current password.

### Uploading Files

Click the **Upload** button in the topbar (or drag and drop a file anywhere on the page). If you have more than one provider connected, a modal asks which one to upload to.

### Downloading Files

Click the **Download** button in the row of any file. The file streams directly from your storage provider to your browser.

---

## Security Model

SafePass is designed around the principle that your storage provider passwords should never touch an untrusted device.

| Concern | How SafePass addresses it |
|---|---|
| Storage passwords | Never sent to or stored by SafePass. OAuth tokens are used instead. |
| OAuth tokens | Stored encrypted at rest using AES-256-GCM with a key you control. |
| New device access | Blocked until verified with a time-limited email OTP. |
| Session security | Short-lived JWTs with configurable idle timeout. |
| Brute force | Rate limiting on all authentication endpoints. |
| Security visibility | Every sensitive event is logged and shown to the user. |
| Provider scope | Requests the minimum access scope each provider offers. |

---

## Responsive Design

SafePass is fully responsive:

- **Desktop (> 768px)** — fixed sidebar with provider filters, full topbar with labeled buttons.
- **Tablet / Mobile (≤ 768px)** — sticky top nav bar with a hamburger menu that opens a slide-in drawer containing navigation, provider filters, and actions. File rows render as cards instead of a table.

---

## License

This project is licensed under the **Creative Commons Attribution 4.0 International (CC BY 4.0)** license.

You are free to use, share, and adapt this code for any purpose, including commercially, **as long as you give appropriate credit to the original author.**

**Required credit format:**

```
SafePass by AzLaN — https://github.com/azlanshahidd/SafePass-WebApp
```

This credit must appear in a visible place in your project (README, about page, footer, or similar). See the full license text at [creativecommons.org/licenses/by/4.0](https://creativecommons.org/licenses/by/4.0/).

---

## Credits

Built and designed by **AzLaN (https://github.com/azlanshahidd/)**.

- 3D globe animation powered by [Three.js](https://threejs.org)
- Typography: [Inter](https://rsms.se/inter/) and [IBM Plex Mono](https://www.ibm.com/plex/) via Google Fonts
- Step card numbering: [Space Grotesk](https://fonts.google.com/specimen/Space+Grotesk) via Google Fonts
- OAuth integrations: [Google APIs Node.js Client](https://github.com/googleapis/google-api-nodejs-client), [Dropbox JavaScript SDK](https://github.com/dropbox/dropbox-sdk-js), pCloud REST API
                

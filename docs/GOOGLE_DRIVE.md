# Google Drive backup: one-time setup

> **On hold** (owner, 2026-12-23; DECISIONS #175). The code is there but hidden while no client id is set. Before turning it
> on, put the Drive section back into `public/privacy.html` (both languages; see commit `eade779`) and the changelog.

The app needs an OAuth **client id**. It is public (it ends up in the built JavaScript) and there is no secret to keep.

1. [Google Cloud Console](https://console.cloud.google.com/) → create a project, e.g. *Teleo*. Stay on the free standard
   tier; do not enrol in the paid scaled tier.
2. *APIs & Services → Library* → **Google Drive API** → *Enable*.
3. *Google Auth Platform* → *Branding*: app name, support e-mail, home page, and the privacy policy
   (`…/teleo/privacy.html`). *Audience*: **External**.
4. *Data access* → add the scope `https://www.googleapis.com/auth/drive.appdata` (non-sensitive).
5. *Clients → Create client → Web application*. Authorised JavaScript origins (no path, no trailing slash):
   the GitHub Pages origin (`https://<account>.github.io`) and, for development, `http://localhost:5173`. No redirect URIs.
6. *Audience → Publish app* (**In production**). In *Testing* only listed test users can sign in and access ends after
   seven days. An app with only non-sensitive scopes does not have to pass verification; without brand verification
   Google may not show the name and logo.
7. GitHub repository → *Settings → Secrets and variables → Actions → Variables* → `GOOGLE_CLIENT_ID` = the client id.
   Then run the deploy workflow again. For development put `VITE_GOOGLE_CLIENT_ID=…` in `.env.local` (not committed).

Then check on real phones, **from the installed icon as well as in the browser**: turn the backup on, say a sentence, back up,
and restore on another device or in a private window. The sign-in window of an installed app on iPhone is the part that
tests with a faked Google cannot cover.

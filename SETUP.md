# SocialStudio — account and cloud sync setup

This update prepares **real email/password accounts via Supabase Auth** and a private per-user workspace database. It does not create a Supabase project or enable sign-up until the project owner completes the configuration. Guest mode works without configuration. The new account interface is deliberately disabled until the connection exists.

## 1. Prepare a project you control

Have an eligible project owner set up a new Supabase project on the Free plan, reviewing provider eligibility, terms and usage limits. No paid plan is required for initial development. Keep all database passwords and secret/service-role keys private. Never place those keys into a GitHub repository, browser JavaScript, website form or chat.

## 2. Create private workspace storage

In the project's SQL Editor, create a new query, paste the contents of `setup.sql` and run it in the new project. The SQL creates the table, enables row-level security, limits size, and grants access only to each authenticated user's own row. If there is an existing table of this name, review the migration before running it. Do not disable row-level security.

## 3. Configure authentication

In the project's Authentication configuration:
- Enable email/password sign-in, and keep email confirmation enabled.
- Set Site URL to the **actual published Netlify address**, with the correct HTTPS scheme and trailing slash.
- Add the same precise URL to the permitted redirect URLs for confirmation and password recovery. Do not use unrestricted wildcard redirect URLs.
- The default email service is only for limited testing and does not deliver to general visitors. Before a public signup launch, configure an appropriate custom SMTP provider with a verified sender. Keep SMTP credentials in the provider dashboard, not source code.

## 4. Connect the website

Open `site/cloud-config.js` in a text editor. Enter the project's HTTPS URL (the official project endpoint ending in .supabase.co) and the **publishable key starting with sb_publishable_**. Those are public browser configuration values; no service-role or secret keys may be entered. The code intentionally refuses nonmatching keys or endpoints.

Replace these four files at the root of the existing GitHub repository (the root folder containing index.html):
- index.html
- cloud-config.js
- studio-cloud.js
- sw.js

Do not replace or remove the existing photos, icons, manifest or AI worker scripts. Commit the files to main. The linked Netlify deployment will rebuild on commit. Keep setup.sql and this guide out of the public site files; run the setup SQL in the private dashboard instead.

## 5. Test before public registration

Use authorized test accounts and test data only. Test in a normal browser and a different device or browser profile:
1. Open the live site. If the backend is not yet configured, the Account dialog explains why signup is disabled.
2. Create a test account, verify the email, log in, and create a workspace and draft.
3. Open Account and wait until it says Synced.
4. Log in to the same account on a second device; confirm drafts/workspaces/feed preview and calendar entries load.
5. Edit on one device, then refresh from cloud on the other. If both devices edited the same revision, verify the conflict interface prevents automatic overwrite.
6. Sign in with another authorized test account and verify it cannot see the first account's workspace. Sign out and confirm guest data remains independent.
7. Test password-reset email, email confirmation, sign out and return, and a lost internet connection.
8. Test account deletion and applicable privacy/retention requirements with the project owner before offering public registration. This prototype does not implement automated account deletion; remove account data through the authorized provider dashboard as necessary. Restrict general signup until privacy notices and support processes are ready.

## What is synced?

Saved brand workspaces, draft and calendar content, campaigns, locally saved marketing plans, feed/profile previews (resized photos and notes), and analytics entries are saved to a single private snapshot. A conservative **3.5 MB per-account sync limit** prevents large requests; over-limit changes stay local and the interface explains how to retry. Database policies have a hard 4 MB limit. Refresh from cloud manually to pull other-device updates while the app remains open, and the latest version loads automatically on verified sign-in. Concurrent edits use database revision checks; conflict choices never silently overwrite the other version.

Original media, video files, AI image originals/model downloads, and assistant chat history are not cloud-synced. Device-local account caches are isolated from guest work and other accounts, but persist on the device; use a private browser profile on shared devices. Guest work is never imported automatically; the account panel provides a confirmation-protected import action. Export important work independently.

## Costs and limitations

Supabase offers a Free plan with limited storage, bandwidth, and active users; it can pause inactive projects. Custom authentication email delivery may need its own service and sender/domain configuration. The app currently uses the Supabase JS client over HTTPS; the static Netlify host still requires no build command. This is a deployable integration scaffold, not an activated or end-to-end tested backend. Backend setup, RLS verification with distinct test accounts, email delivery, and real cross-device tests are still required. Social network account integrations remain inactive.

Official references:
- https://supabase.com/docs/guides/getting-started/api-keys
- https://supabase.com/docs/guides/database/postgres/row-level-security
- https://supabase.com/docs/guides/auth/redirect-urls
- https://supabase.com/docs/guides/auth/auth-smtp

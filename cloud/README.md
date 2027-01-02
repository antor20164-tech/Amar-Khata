# Secure cloud sync setup (Supabase)
This foundation uses Supabase Auth and Postgres Row Level Security. It does not use the old Apps Script Users sheet or store passwords in the app database.

## Provisioning
1. Create a Supabase project controlled by the shop owner.
2. Run supabase/migrations/202701020001_secure_cloud_sync.sql in the SQL Editor.
3. Enable email/password in Authentication settings. Configure email confirmation and password-reset redirect URLs for the app domain.
4. Copy the Project URL and public anon/publishable key from API settings. Never put the service-role key in browser code.
5. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in the hosting environment.
6. Deploy only after reviewing the migration and completing the integration tests.

## Security model
- Every row is keyed by the authenticated Supabase user ID.
- RLS is enabled and forced; users can access only their own row.
- Anonymous table access is revoked. No service-role secret belongs in frontend code.
- Writes use an authenticated Postgres RPC with a row lock and expected revision. Concurrent devices cannot silently overwrite each other; stale writes receive status=conflict and the latest cloud snapshot.
- The server rejects payloads larger than 5 MB.
- HTTPS and Supabase-managed at-rest encryption protect transport/storage. This is not end-to-end encryption.

## Conflict policy
Never use last-write-wins for accounting data. Show both device and cloud versions and let the user choose which full snapshot to keep, after offering a backup. Never auto-retry a conflict with the newer revision.

## Device PIN
The legacy 4-digit local PIN is deliberately not uploaded to the cloud. It is not account authentication and remains device-local; cloud access is controlled by the Supabase email/password session. Do not treat the old PIN as a secure login credential.

## Important
These files are infrastructure, not proof that cloud sync is active. No Supabase project or credentials exist in this repository yet. Keep sync visibly disabled until provisioning and full UI integration tests are complete. Existing browser data is not deleted by this migration.

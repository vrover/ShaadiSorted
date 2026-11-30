# R2 setup — 30 November 2026

## Latest owner-approved shared setup

**Owner completion confirmation — 30 November 2026:** before the drawer-fix source delivery, the owner confirmed both matching `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` values are saved in Vercel Production. This resolves the interrupted key-entry checkpoint below by owner confirmation; credentials were not reread or independently provider-tested. The next automatic deployment can consume the shared-bucket configuration.

The owner subsequently confirmed that local and Vercel use the same MongoDB database and explicitly chose the same existing bucket, `shaadisorted-media-dev`, for both application environments. This supersedes the earlier separate-bucket target below. Local/deployed uploads, recovery, moves and deletions therefore refer to shared records and files; isolated automated tests must continue using their dedicated test database and fake storage.

Cloudflare CORS was saved and verified with `https://shaadi-sorted.vercel.app` added alongside both local origins; GET/HEAD/PUT, Content-Type, ETag and 3600-second preflight caching were preserved. Public access stayed disabled. The production bucket was observed empty and was not deleted or altered.

**Last observed Vercel state:** `R2_BUCKET` was saved as `shaadisorted-media-dev`, scoped to Production. Computer-use was then stopped by the user before the matching `R2_ACCESS_KEY_ID` and `R2_SECRET_ACCESS_KEY` pair was saved. The account ID remains the same. Both key values still need to be saved together from the matching local configuration before redeployment; do not infer completion from the saved bucket name. No deployment was triggered. This is the last observed checkpoint, not a claim about subsequent user changes. Existing object records/keys were not migrated or rewritten.

## Applied and verified in Cloudflare

| Setting | Development | Production |
| --- | --- | --- |
| Bucket | `shaadisorted-media-dev` | `shaadisorted-media-prod` |
| Default storage class | Standard | Standard |
| Placement | Automatic, Asia-Pacific | Automatic, Asia-Pacific |
| Public access | Disabled; no public development URL/custom domain | Disabled; no public development URL/custom domain |
| CORS origins | `http://127.0.0.1:3000`, `http://localhost:3000` | `https://shaadi-sorted.vercel.app` |
| CORS methods | GET, HEAD, PUT | GET, HEAD, PUT |
| Allowed request header | Content-Type | Content-Type |
| Exposed response header | ETag | ETag |
| Preflight cache | 3600 seconds | 3600 seconds |

Creation and saved CORS policies were verified through the Cloudflare dashboard. No photo objects were uploaded. Public access, paid Workers/event notifications, Basin Catalog, local uploads, data-access logs and migration features were not enabled. The provider-created multipart abort rule remains unchanged; it is not cleanup for ordinary single-PUT pending photos.

## Credentials and application connection

The owner provided action-time approval to create two `Object Read & Write` account API tokens, each scoped only to its corresponding bucket, valid until revoked. Both were created and their displayed permission/bucket summaries verified. Development credentials were saved directly to ignored `.env.local`, verified without printing values, and existing non-R2 environment entries preserved. The encrypted transfer's temporary private key was removed. No credential values were printed in chat or added to source files. A proposed Notepad scratch-file transfer was rejected by automatic review and did not paste credentials; the successful path used an encrypted transfer and a direct local file write instead.

**Production Vercel configuration completed.** The four R2 names initially existed as write-only secrets shared by Production and Preview. Adding duplicates failed; an intermediate plan to remove/recreate Production entries was rejected by automatic review and cancelled. The owner then clarified that Vercel R2 settings should be Production only. Updated each existing entry in place with the production account/bucket/key values, retained Production and removed Preview. Saved and verified all four rows labelled Production and secret-type storage. No Production entry was temporarily removed, and no new credential was assigned to Preview or Development. Existing unrelated environment variables were not modified. No deployment was triggered; the saved configuration applies on a subsequent deployment.

Development configuration is stored in ignored `.env.local`; the corresponding production configuration is saved in the Vercel project's Production environment:

```dotenv
R2_ACCOUNT_ID=<Cloudflare account ID>
R2_BUCKET=<environment-specific bucket name>
R2_ACCESS_KEY_ID=<matching bucket-scoped key ID>
R2_SECRET_ACCESS_KEY=<matching secret>
```

These are server-only settings; never use `NEXT_PUBLIC_*`. Preview deployments should not inherit production credentials by default. Any additional permitted app origin must be added explicitly to the appropriate CORS policy. The eventual adapter may need additional checksum headers; adjust CORS only to match headers actually sent.

## Troubleshooting local photos on Production

Each photo records the identity of the account/bucket where it was uploaded. The local app uses the development bucket, while Vercel Production uses the production bucket. If both environments share a MongoDB database, production can see development photo records but cannot safely resolve those files from its own bucket. The Gallery now reports this per photo without breaking other records; it never signs a development key into production storage.

Privately compare local `.env.local` and Vercel Production `MONGODB_DB` and the cluster portion of `MONGODB_URI`. Keep credentials out of chat/logs. Separate development and production databases are the intended setup. Existing local photos require an explicitly planned migration or a new upload from Production to become production photos; changing a database record's storage identity alone cannot move the files. No photo migration or production configuration change was performed for the loading/error correction.

If Vercel masks the stored variables, after deploying the connection diagnostic, open the project's runtime Logs and find `shaadisorted.database.ready` after an authenticated request opens a database connection. It reports only the actual database name, execution region and initial connection duration. It does not print the URI, hosts, credentials, session or photo data. The event appears once per newly opened server-instance connection, rather than on every request. No diagnostic API or browser-visible configuration endpoint is exposed.

An empty gallery returns an empty successful page and the No wedding photos yet state, even without configured R2. Recovery is read from MongoDB; it does not inspect bucket contents. A READY record may still need temporary-original cleanup. An empty production bucket cannot itself explain recovery records or a failed gallery-list response. A list read validates database metadata and generates signed URLs locally; it does not make an R2 ListObjects request or establish provider connectivity.

## Function region

On 30 November 2026 the locally configured Atlas cluster reported AWS `AP_SOUTH_1` (Mumbai), while the deployed response header showed `bom1::iad1` routing/execution. The repository now specifies the single Mumbai region `bom1` in [vercel.json](../vercel.json) for the next deployment. This places functions near this Atlas cluster without adding another deployment region. It does not change the database, migrate records or activate a deployment. Confirm the runtime region after deployment and confirm that Production uses the intended cluster. See [Vercel function regions](https://vercel.com/docs/functions/configuring-functions/region) and [region identifiers](https://vercel.com/docs/regions).

## Cost and readiness boundary

The owner directed proceeding with R2 configuration after the free allowance/overage distinction was explained. This does not create a zero-cost guarantee. Both buckets share the account's Standard free allowance: storage and Class A/B operations all matter. Cloudflare currently documents no R2 blocking spending cap. No budget alert or application quota was installed in this setup step; conservative admission/operation controls and cleanup must be implemented and verified with the gallery. Keep sufficient combined development/production headroom below the account allowance.

At the configuration checkpoint, gallery application workflows remained unimplemented. The subsequently authorised team-gallery slice now implements private uploads/viewing, image validation/re-encoding, basic accounting and explicit recovery. Its verification is recorded in [project status](project-status.md), including a tiny development-only provider smoke check. Interactive application testing and deployment remain separate. Bucket/configuration checks do not establish ongoing provider health or a billing ceiling. No Git commit/push or deployment was performed for the setup or current implementation task.

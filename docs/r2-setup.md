# R2 setup — 30 November 2026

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

## Cost and readiness boundary

The owner directed proceeding with R2 configuration after the free allowance/overage distinction was explained. This does not create a zero-cost guarantee. Both buckets share the account's Standard free allowance: storage and Class A/B operations all matter. Cloudflare currently documents no R2 blocking spending cap. No budget alert or application quota was installed in this setup step; conservative admission/operation controls and cleanup must be implemented and verified with the gallery. Keep sufficient combined development/production headroom below the account allowance.

At the configuration checkpoint, gallery application workflows remained unimplemented. The subsequently authorised team-gallery slice now implements private uploads/viewing, image validation/re-encoding, basic accounting and explicit recovery. Its verification is recorded in [project status](project-status.md), including a tiny development-only provider smoke check. Interactive application testing and deployment remain separate. Bucket/configuration checks do not establish ongoing provider health or a billing ceiling. No Git commit/push or deployment was performed for the setup or current implementation task.

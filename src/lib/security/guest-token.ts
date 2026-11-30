import "server-only";

import { createCipheriv, createHash, randomBytes } from "node:crypto";
import { getServerConfig } from "../config/server.ts";
import { unavailable } from "../db/access.ts";

export function galleryTokenAad(weddingId: string, linkId: string, generation: number) {
  return `guest-link:GALLERY:${linkId}:${weddingId}:${generation}`;
}

/** Bootstrap only: no guest URL or recoverable token leaves this server function. */
export function newGalleryToken(weddingId: string, linkId: string) {
  const config = getServerConfig();
  if (!config.TOKEN_ENCRYPTION_KEY) throw unavailable();
  const token = randomBytes(32).toString("base64url");
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(config.TOKEN_ENCRYPTION_KEY, "hex"), iv);
  cipher.setAAD(Buffer.from(galleryTokenAad(weddingId, linkId, 1)));
  const ciphertext = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);
  return {
    tokenHash: createHash("sha256").update(token).digest("hex"),
    tokenEncrypted: { keyVersion: config.TOKEN_ENCRYPTION_KEY_VERSION, iv: iv.toString("base64url"), ciphertext: ciphertext.toString("base64url"), authTag: cipher.getAuthTag().toString("base64url") },
  };
}

/** Internal household bootstrap only; no sharing URL or plaintext credential is returned. */
export function newHouseholdToken(weddingId:string,householdId:string,linkId:string){
 const config=getServerConfig();if(!config.TOKEN_ENCRYPTION_KEY)throw unavailable();
 const token=randomBytes(32).toString("base64url"),iv=randomBytes(12),cipher=createCipheriv("aes-256-gcm",Buffer.from(config.TOKEN_ENCRYPTION_KEY,"hex"),iv);
 cipher.setAAD(Buffer.from(`guest-link:HOUSEHOLD:${linkId}:${weddingId}:${householdId}:1`));
 const ciphertext=Buffer.concat([cipher.update(token,"utf8"),cipher.final()]);
 return {tokenHash:createHash("sha256").update(token).digest("hex"),tokenEncrypted:{keyVersion:config.TOKEN_ENCRYPTION_KEY_VERSION,iv:iv.toString("base64url"),ciphertext:ciphertext.toString("base64url"),authTag:cipher.getAuthTag().toString("base64url")}};
}

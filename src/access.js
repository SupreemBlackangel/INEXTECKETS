import { createRemoteJWKSet, jwtVerify } from "jose";
const keySets = new Map();
export async function verifyAccess(token, env, keys) {
  if (
    !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(env.ACCESS_TEAM_DOMAIN || "") ||
    !env.ACCESS_AUD ||
    !token
  )
    throw new Error("Access configuration or token missing");
  const issuer = `https://${env.ACCESS_TEAM_DOMAIN}`;
  if (!keys) {
    if (!keySets.has(issuer))
      keySets.set(
        issuer,
        createRemoteJWKSet(new URL(issuer + "/cdn-cgi/access/certs")),
      );
    keys = keySets.get(issuer);
  }
  const { payload } = await jwtVerify(token, keys, {
    issuer,
    audience: env.ACCESS_AUD,
    algorithms: ["RS256"],
    requiredClaims: ["exp", "iat", "email"],
  });
  if (typeof payload.email !== "string" || !payload.email.includes("@"))
    throw new Error("Missing verified email");
  return payload.email.toLowerCase();
}

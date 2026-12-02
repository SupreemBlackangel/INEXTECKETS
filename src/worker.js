import { createApp, json, secureResponse } from "./app.js";
import { d1Adapter } from "./d1.js";
import { verifyAccess } from "./access.js";
import { translateFor } from "./locale.js";
export default {
  async fetch(request, env) {
    if (
      !env.DB ||
      !env.APP_ORIGIN ||
      !env.ACCESS_TEAM_DOMAIN ||
      !env.ACCESS_AUD
    )
      return secureResponse(
        json(
          {
            error: translateFor(request)(
              "إعداد الاستضافة وتسجيل الدخول المؤسسي غير مكتمل",
            ),
          },
          503,
        ),
      );
    const db = d1Adapter(env.DB);
    return createApp({
      db,
      origin: env.APP_ORIGIN,
      mode: "access",
      assets: (r) => env.ASSETS.fetch(r),
      authenticate: async (r) => {
        try {
          const email = await verifyAccess(
            r.headers.get("Cf-Access-Jwt-Assertion"),
            env,
          );
          return await db.first(
            "SELECT id,email,name,role FROM users WHERE email=? AND active=1",
            [email],
          );
        } catch {
          return null;
        }
      },
    }).fetch(request);
  },
};

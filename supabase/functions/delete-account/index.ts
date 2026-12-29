// delete-account: borra la cuenta de MotoRoutes de quien la llama.
//
// 1. Comprueba quién llama con su token de sesión (verify_jwt sigue activado).
// 2. Si la cuenta tiene identidad de Apple (aunque tenga también Google): con el
//    código de un solo uso que la app acaba de pedir a Apple, obtiene el token de
//    Apple de esa persona y lo revoca: Apple lo exige al borrar una cuenta. Antes
//    comprueba que ese código es de la misma cuenta de Apple. Sin código válido,
//    no se borra nada.
//    Si solo tiene Google (Android), no hay paso de Apple: la app quita el acceso
//    en Google desde el móvil después de borrar la cuenta.
// 3. Borra el usuario de Supabase Auth; su perfil (y lo que cuelgue de él) se
//    borra en cascada.
//
// Secrets (supabase secrets set …), nunca en la app ni en el repositorio:
//   APPLE_TEAM_ID       Team ID de Apple Developer
//   APPLE_KEY_ID        Key ID de la clave con "Sign In with Apple"
//   APPLE_PRIVATE_KEY   contenido del .p8 (BEGIN/END PRIVATE KEY incluidos)
//   APPLE_CLIENT_ID     bundle ID de la app: com.joseabadon.motoroutes
// SUPABASE_URL y SUPABASE_SECRET_KEYS (o SUPABASE_SERVICE_ROLE_KEY) los pone Supabase.

import { createClient } from '@supabase/supabase-js';
import { decodeJwt, importPKCS8, SignJWT } from 'jose';

const APPLE = 'https://appleid.apple.com';

function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function required(name: string): string {
  const value = Deno.env.get(name);
  if (!value) throw new Error(`Falta el secret ${name}`);
  return value;
}

/** The project's secret key: the new default one, or the legacy service_role. */
function secretKey(): string {
  const keys = Deno.env.get('SUPABASE_SECRET_KEYS');
  if (keys) {
    const parsed = JSON.parse(keys) as Record<string, string>;
    if (parsed.default) return parsed.default;
  }
  return required('SUPABASE_SERVICE_ROLE_KEY');
}

/** Apple's client secret: a JWT signed with the .p8 key, valid for five minutes. */
async function appleClientSecret(clientId: string): Promise<string> {
  const key = await importPKCS8(required('APPLE_PRIVATE_KEY').replace(/\n/g, '\n'), 'ES256');
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: required('APPLE_KEY_ID') })
    .setIssuer(required('APPLE_TEAM_ID'))
    .setIssuedAt()
    .setExpirationTime('5m')
    .setAudience(APPLE)
    .setSubject(clientId)
    .sign(key);
}

async function postForm(path: string, fields: Record<string, string>): Promise<Response> {
  return fetch(`${APPLE}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(fields),
  });
}

Deno.serve(async (request) => {
  if (request.method !== 'POST') return reply(405, { error: 'method_not_allowed' });

  const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '');
  if (!token) return reply(401, { error: 'no_session' });

  let authorizationCode: unknown;
  try {
    const body: unknown = await request.json();
    if (typeof body !== 'object' || body === null) return reply(400, { error: 'bad_request' });
    authorizationCode = (body as Record<string, unknown>).authorizationCode;
  } catch {
    return reply(400, { error: 'bad_request' });
  }

  try {
    const admin = createClient(required('SUPABASE_URL'), secretKey(), {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user }, error: userError } = await admin.auth.getUser(token);
    if (userError || !user) return reply(401, { error: 'no_session' });

    const appleIdentity = user.identities?.find((identity) => identity.provider === 'apple');
    if (appleIdentity) {
      // 2. Apple (also with Google linked): its code is required and its access revoked.
      if (typeof authorizationCode !== 'string' || authorizationCode.length < 10 || authorizationCode.length > 1000) {
        return reply(400, { error: 'bad_request' });
      }
      const revoked = await revokeApple(authorizationCode, appleIdentity.identity_data?.sub ?? appleIdentity.id);
      if (revoked) return revoked;
    }

    // 3. Delete the user; profiles go with it (on delete cascade).
    const { error: deleteError } = await admin.auth.admin.deleteUser(user.id);
    if (deleteError) return reply(500, { error: 'delete_failed' });

    return reply(200, { deleted: true });
  } catch (error) {
    // Never the code, tokens or user data in the logs.
    console.error('delete-account', error instanceof Error ? error.message : 'error');
    return reply(500, { error: 'server_error' });
  }
});

/**
 * Revokes Apple's access with the one-time code, after checking that it belongs
 * to the same Apple account. Returns the error reply, or null when revoked.
 */
async function revokeApple(authorizationCode: string, appleSub: unknown): Promise<Response | null> {
  const clientId = required('APPLE_CLIENT_ID');
  const clientSecret = await appleClientSecret(clientId);
  const tokenResponse = await postForm('/auth/token', {
    client_id: clientId,
    client_secret: clientSecret,
    code: authorizationCode,
    grant_type: 'authorization_code',
  });
  if (!tokenResponse.ok) return reply(502, { error: 'apple_token', status: tokenResponse.status });
  const tokens = await tokenResponse.json() as { refresh_token?: string; access_token?: string; id_token?: string };

  // The code must belong to the same Apple account as the session.
  const codeSub = tokens.id_token ? decodeJwt(tokens.id_token).sub : undefined;
  if (typeof appleSub !== 'string' || !codeSub || codeSub !== appleSub) return reply(403, { error: 'apple_account_mismatch' });

  const revokeToken = tokens.refresh_token ?? tokens.access_token;
  if (!revokeToken) return reply(502, { error: 'apple_token' });
  const revokeResponse = await postForm('/auth/revoke', {
    client_id: clientId,
    client_secret: clientSecret,
    token: revokeToken,
    token_type_hint: tokens.refresh_token ? 'refresh_token' : 'access_token',
  });
  if (!revokeResponse.ok) return reply(502, { error: 'apple_revoke', status: revokeResponse.status });
  return null;
}

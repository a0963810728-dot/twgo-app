// Native Google Sign-In helper. Used in EAS dev/prod builds only — NOT Expo Go.
// In Expo Go, importing this file will crash because the native module is missing.
//
// Phase 7.5 status: helper exists but is NOT wired to UI. LoginScreen still uses
// the existing expo-auth-session path. Phase 7.B will wire this in.
//
// To roll back: simply delete this file. Nothing else imports it.

import { GoogleSignin, statusCodes } from '@react-native-google-signin/google-signin';

// `webClientId` here is what Google embeds as `aud` in the issued idToken.
// The Render backend (server/src/index.js) MUST list this value in its
// GOOGLE_AUDIENCES env var (Phase 7.6) for verifyIdToken() to accept it.
const GOOGLE_WEB_CLIENT_ID =
  '380207229600-ppgnr46m1a41ltli43vjsctf6hdrj8fv.apps.googleusercontent.com';

let configured = false;

export function configureGoogleSignIn(): void {
  if (configured) return;
  GoogleSignin.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    offlineAccess: false,
    forceCodeForRefreshToken: false,
  });
  configured = true;
}

export type NativeGoogleResult =
  | {
      ok: true;
      idToken: string;
      email?: string;
      name?: string;
    }
  | {
      ok: false;
      reason: 'cancelled' | 'no_play_services' | 'no_id_token' | 'unknown';
      message?: string;
    };

/**
 * Trigger the native Google sign-in sheet and return an idToken on success.
 * The idToken is intended to be POSTed to /api/auth/google for verification.
 *
 * Caller MUST keep idToken in memory only — do not log or persist the raw value.
 */
export async function nativeGoogleSignIn(): Promise<NativeGoogleResult> {
  try {
    configureGoogleSignIn();
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });

    const result = await GoogleSignin.signIn();

    if (result.type === 'cancelled') {
      return { ok: false, reason: 'cancelled' };
    }

    const idToken = result.data.idToken;
    if (!idToken) {
      return { ok: false, reason: 'no_id_token' };
    }

    return {
      ok: true,
      idToken,
      email: result.data.user.email,
      name: result.data.user.name ?? undefined,
    };
  } catch (e) {
    const code = (e as { code?: string } | null | undefined)?.code;
    if (code === statusCodes.SIGN_IN_CANCELLED) {
      return { ok: false, reason: 'cancelled' };
    }
    if (code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      return { ok: false, reason: 'no_play_services' };
    }
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, reason: 'unknown', message };
  }
}

/**
 * Sign out the current Google session locally. Best-effort — never throws.
 */
export async function nativeGoogleSignOut(): Promise<void> {
  try {
    configureGoogleSignIn();
    await GoogleSignin.signOut();
  } catch {
    // intentionally swallowed — logout should never block the user
  }
}

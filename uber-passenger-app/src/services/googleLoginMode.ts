// Feature flag for which Google Login backend to use.
// Read once at bundle time from EXPO_PUBLIC_GOOGLE_LOGIN_MODE.
//
// Phase 7.C status: helper exists but is NOT yet imported by LoginScreen.
// Default behaviour without the env var is unchanged (Expo Go proxy path).
//
// Modes:
//   'expo_proxy' — current behaviour, expo-auth-session via auth.expo.io
//   'native'     — @react-native-google-signin (requires EAS dev/prod build)
//   'disabled'   — Google login button is rendered but does nothing useful
//                  (used when both paths are misconfigured but we want the UI
//                  intact for password testers)

export type GoogleLoginMode = 'expo_proxy' | 'native' | 'disabled';

const VALID: readonly GoogleLoginMode[] = ['expo_proxy', 'native', 'disabled'];

export function getGoogleLoginMode(): GoogleLoginMode {
  const raw = (process.env.EXPO_PUBLIC_GOOGLE_LOGIN_MODE ?? '').trim().toLowerCase();
  if ((VALID as readonly string[]).includes(raw)) {
    return raw as GoogleLoginMode;
  }
  return 'expo_proxy';
}

/** True when running on an EAS dev/prod build (NOT Expo Go). */
export function canUseNativeGoogleLogin(): boolean {
  // The check is conservative: native mode only when the operator has
  // explicitly opted in. Detecting Expo Go vs dev build at runtime is possible
  // (Constants.appOwnership === 'expo') but wiring that requires importing
  // expo-constants — left for the wiring step.
  return getGoogleLoginMode() === 'native';
}

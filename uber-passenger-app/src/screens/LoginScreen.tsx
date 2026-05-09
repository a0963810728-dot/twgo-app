import React, { useEffect, useState } from 'react';
import { ActivityIndicator, SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useAuth, UserRole } from '../context/AuthContext';

// =============================================================================
// Google Login flow status (2026-05-09)
// -----------------------------------------------------------------------------
// PATH A — Expo Go via expo-auth-session proxy: ACTIVE (this file)
//   · Works for Expo Go testing only. Known to be unreliable around proxy
//     callback redirect ("Something went wrong trying to finish signing in").
//   · responseType is forced to `code` by the library; idToken extraction
//     can fail silently.
//
// PATH B — Native via @react-native-google-signin (EAS dev/prod build): READY
//   · Helper at src/services/googleNativeAuth.ts — NOT yet wired here.
//   · Will replace PATH A's onPress when running in dev build.
//   · See NATIVE_GOOGLE_LOGIN_WIRING_PLAN.md for the planned diff.
//
// Diagnostic logs ([google][diag] and [google][diag2]) below are kept for
// PATH A debugging and will be dropped after PATH B proves stable.
// =============================================================================

WebBrowser.maybeCompleteAuthSession();
const GOOGLE_WEB_CLIENT_ID = '380207229600-ppgnr46m1a41ltli43vjsctf6hdrj8fv.apps.googleusercontent.com';

export default function LoginScreen({ navigation }: any) {
  const { currentUser, isAuthReady, loginAs, loginWithPassword, loginWithGoogle } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);

  const [googleRequest, googleResponse, promptGoogle] = Google.useIdTokenAuthRequest({
    clientId: GOOGLE_WEB_CLIENT_ID,
    scopes: ['openid', 'profile', 'email'],
    redirectUri: 'https://auth.expo.io/@a0963810728-dot/uber-passenger-app',
  });

  const navigateByRole = (role: UserRole) => {
    navigation.replace(role === 'ADMIN' ? 'OrderManagement' : role === 'DRIVER' ? 'Dispatch' : 'Welcome');
  };

  useEffect(() => {
    if (isAuthReady && currentUser) {
      navigateByRole(currentUser.role);
    }
  }, [currentUser, isAuthReady, navigation]);

  // [PATH A diag] One-shot dump of the Expo Go AuthRequest. Helps confirm the
  // Expo proxy redirectUri is being honoured. Safe to remove after PATH B ships.
  useEffect(() => {
    if (!googleRequest) return;
    console.log('[google][diag] clientId=', GOOGLE_WEB_CLIENT_ID);
    console.log('[google][diag] redirectUri=', googleRequest.redirectUri);
    console.log('[google][diag] scopes=', googleRequest.scopes);
    console.log('[google][diag] responseType=', googleRequest.responseType);
  }, [googleRequest]);

  // [PATH A diag] Inspect what the Expo proxy returned. Logs only structural
  // info (types, keys, lengths) — never raw token values. See PATH B for the
  // native replacement that won't need this round-trip.
  useEffect(() => {
    if (!googleResponse) return;

    const respAny = googleResponse as any;
    console.log('[google][diag2] response.type=', googleResponse.type);
    console.log('[google][diag2] params keys=', Object.keys(respAny.params || {}));
    console.log('[google][diag2] hasAuthentication=', !!respAny.authentication);
    if (respAny.authentication) {
      console.log('[google][diag2] authentication keys=', Object.keys(respAny.authentication));
    }
    if (respAny.error) {
      console.log('[google][diag2] error message=', respAny.error?.message);
    }

    if (googleResponse.type === 'success') {
      const idToken = (googleResponse.params as any)?.id_token
        ?? (googleResponse as any).authentication?.idToken;
      console.log('[google][diag2] idToken present?=', !!idToken, ' len=', idToken?.length ?? 0);
      if (!idToken) {
        setError('Google 未回傳 idToken — 請看 console');
        return;
      }
      setError(undefined);
      setGoogleLoading(true);
      loginWithGoogle(idToken)
        .then(u => { navigateByRole(u.role); })
        .catch(e => { console.error('[google] login failed:', e); setError(e instanceof Error ? e.message : 'Google 登入失敗'); })
        .finally(() => setGoogleLoading(false));
    } else if (googleResponse.type === 'error') {
      setError('Google 授權失敗');
    }
  }, [googleResponse]);

  const handleLogin = async (role: UserRole) => {
    await loginAs(role);
    navigateByRole(role);
  };

  const handleSubmit = async () => {
    if (!username.trim() || !password) {
      setError('請輸入帳號與密碼');
      return;
    }
    setError(undefined);
    setSubmitting(true);
    try {
      const user = await loginWithPassword(username.trim(), password);
      navigateByRole(user.role);
    } catch (e) {
      setError(e instanceof Error ? e.message : '登入失敗');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isAuthReady) {
    return (
      <SafeAreaView style={styles.centerContainer}>
        <ActivityIndicator size="large" color="#111827" />
        <Text style={styles.loadingText}>正在讀取登入狀態...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.panel}>
        <Text style={styles.brand}>TW-GO</Text>
        <Text style={styles.title}>選擇登入身分</Text>
        <Text style={styles.subtitle}>乘客端叫車、司機端派單與後台營運分開管理，資料會依登入身分隔離。</Text>

        <View style={styles.formSection}>
          <Text style={styles.formLabel}>帳號密碼登入</Text>
          <TextInput
            style={styles.formInput}
            placeholder="帳號 (e.g. customer)"
            placeholderTextColor="#9ca3af"
            value={username}
            onChangeText={setUsername}
            autoCapitalize="none"
            autoCorrect={false}
            editable={!submitting}
          />
          <TextInput
            style={styles.formInput}
            placeholder="密碼"
            placeholderTextColor="#9ca3af"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!submitting}
            onSubmitEditing={handleSubmit}
          />
          {error ? <Text style={styles.formError}>{error}</Text> : null}
          <TouchableOpacity
            style={[styles.formButton, submitting && styles.formButtonDisabled]}
            onPress={handleSubmit}
            disabled={submitting}
            activeOpacity={0.88}
          >
            <Text style={styles.formButtonText}>{submitting ? '登入中...' : '登入'}</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.googleButton, (!googleRequest || googleLoading || submitting) && styles.formButtonDisabled]}
            onPress={() => promptGoogle()}
            disabled={!googleRequest || googleLoading || submitting}
            activeOpacity={0.88}
          >
            <Text style={styles.googleButtonText}>{googleLoading ? '登入中...' : '使用 Google 登入'}</Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.devLabel}>開發模式（不打 API，僅本地 demo）</Text>

        <TouchableOpacity style={[styles.roleButton, styles.customerButton]} onPress={() => handleLogin('CUSTOMER')} activeOpacity={0.88}>
          <Text style={styles.roleEyebrow}>乘客端</Text>
          <Text style={styles.roleTitle}>用戶叫車</Text>
          <Text style={styles.roleText}>查看我的訂單、預約接送與包車旅遊。</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.roleButton, styles.driverButton]} onPress={() => handleLogin('DRIVER')} activeOpacity={0.88}>
          <Text style={[styles.roleEyebrow, styles.driverEyebrow]}>司機端</Text>
          <Text style={[styles.roleTitle, styles.driverTitle]}>司機派單</Text>
          <Text style={[styles.roleText, styles.driverText]}>接新單、執行任務、完成收款與取消紀錄。</Text>
        </TouchableOpacity>

        <TouchableOpacity style={[styles.roleButton, styles.adminButton]} onPress={() => handleLogin('ADMIN')} activeOpacity={0.88}>
          <Text style={[styles.roleEyebrow, styles.adminEyebrow]}>管理端</Text>
          <Text style={[styles.roleTitle, styles.adminTitle]}>後台管理</Text>
          <Text style={[styles.roleText, styles.adminText]}>查看營運儀表板、訂單明細、收款狀態與操作紀錄。</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f3f4f6', justifyContent: 'center', padding: 22 },
  centerContainer: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  loadingText: { marginTop: 12, color: '#4b5563', fontWeight: '800' },
  panel: { backgroundColor: '#fff', borderRadius: 18, padding: 22, borderWidth: 1, borderColor: '#e5e7eb' },
  brand: { color: '#dc2626', fontSize: 18, fontWeight: '900', marginBottom: 8 },
  title: { color: '#111827', fontSize: 28, fontWeight: '900', marginBottom: 8 },
  subtitle: { color: '#6b7280', fontSize: 14, lineHeight: 22, marginBottom: 18 },
  roleButton: { borderRadius: 16, padding: 18, marginTop: 12 },
  customerButton: { backgroundColor: '#111827' },
  driverButton: { backgroundColor: '#fff7ed', borderWidth: 1, borderColor: '#fed7aa' },
  adminButton: { backgroundColor: '#eef2ff', borderWidth: 1, borderColor: '#c7d2fe' },
  roleEyebrow: { color: '#fbbf24', fontSize: 12, fontWeight: '900', marginBottom: 6 },
  roleTitle: { color: '#fff', fontSize: 21, fontWeight: '900', marginBottom: 6 },
  roleText: { color: '#d1d5db', fontSize: 14, lineHeight: 20 },
  driverEyebrow: { color: '#9a3412' },
  driverTitle: { color: '#111827' },
  driverText: { color: '#7c2d12' },
  adminEyebrow: { color: '#3730a3' },
  adminTitle: { color: '#111827' },
  adminText: { color: '#3730a3' },
  formSection: { marginBottom: 6 },
  formLabel: { color: '#111827', fontSize: 14, fontWeight: '800', marginBottom: 8 },
  formInput: { backgroundColor: '#f9fafb', borderRadius: 12, borderWidth: 1, borderColor: '#e5e7eb', paddingHorizontal: 14, height: 46, fontSize: 15, color: '#111827', marginBottom: 8 },
  formError: { color: '#dc2626', fontSize: 13, fontWeight: '700', marginBottom: 8 },
  formButton: { backgroundColor: '#111827', borderRadius: 12, height: 46, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  formButtonDisabled: { opacity: 0.6 },
  formButtonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  googleButton: { backgroundColor: '#fff', borderRadius: 12, height: 46, alignItems: 'center', justifyContent: 'center', marginTop: 8, borderWidth: 1, borderColor: '#d1d5db' },
  googleButtonText: { color: '#111827', fontSize: 15, fontWeight: '700' },
  devLabel: { color: '#6b7280', fontSize: 11, fontWeight: '700', marginTop: 18, marginBottom: -4, letterSpacing: 1 },
});
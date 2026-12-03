import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  ActivityIndicator,
  Linking,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Lock, Eye, EyeOff, Check, ChevronLeft } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ error_description?: string | string[] }>();

  const [checking, setChecking] = useState(true);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    // The reset email lands here with recovery tokens in the URL fragment
    // (implicit flow: .../reset-password#access_token=...&refresh_token=...).
    // Our Supabase client has detectSessionInUrl disabled, so exchange the
    // tokens for a session ourselves.
    const consumeTokens = async (url: string): Promise<boolean> => {
      const fragment = url.includes('#') ? url.split('#')[1] : '';
      const search = url.includes('?') ? url.split('?')[1]?.split('#')[0] ?? '' : '';
      const raw = fragment || search;
      if (!raw) return false;
      const p = new URLSearchParams(raw);
      const errDesc = p.get('error_description');
      if (errDesc) {
        setLinkError(
          errDesc.includes('expired')
            ? 'This reset link has expired. Please request a new one.'
            : 'This reset link is not valid. Please request a new one.'
        );
        return true;
      }
      const accessToken = p.get('access_token');
      const refreshToken = p.get('refresh_token');
      if (!accessToken || !refreshToken) return false;
      const { error: sessionErr } = await supabase.auth.setSession({
        access_token: accessToken,
        refresh_token: refreshToken,
      });
      if (sessionErr) {
        setLinkError('This reset link could not be verified. Please request a new one.');
        return true;
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.history.replaceState({}, '', window.location.pathname);
      }
      return true;
    };

    (async () => {
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        await consumeTokens(window.location.href);
      } else {
        const initial = await Linking.getInitialURL();
        if (initial) await consumeTokens(initial);
      }
      if (!cancelled) setChecking(false);
    })();

    const sub = Linking.addEventListener('url', ({ url }) => {
      consumeTokens(url);
    });

    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  const handleUpdatePassword = async () => {
    setError(null);
    if (password.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setSaving(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setSuccess(true);
    setTimeout(() => {
      router.replace('/(tabs)/chats');
    }, 1600);
  };

  if (checking) {
    return (
      <View style={[styles.container, styles.centerWrap]}>
        <ActivityIndicator size="large" color={theme.accent.primary} />
        <Text style={styles.checkingText}>Opening reset link…</Text>
      </View>
    );
  }

  if (linkError) {
    return (
      <View style={[styles.container, styles.centerWrap]}>
        <Text style={styles.linkErrorTitle}>Link problem</Text>
        <Text style={styles.linkErrorBody}>{linkError}</Text>
        <TouchableOpacity
          style={styles.primaryButton}
          onPress={() => router.back()}
          activeOpacity={0.85}
        >
          <Text style={styles.primaryButtonText}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.replace('/(auth)/login')}
            hitSlop={12}
          >
            <ChevronLeft size={24} color={theme.text.primary} strokeWidth={2.2} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>New Password</Text>
          <View style={{ width: 40 }} />
        </View>

        {success ? (
          <View style={styles.centerWrap}>
            <Text style={styles.successTitle}>Password updated</Text>
            <Text style={styles.successBody}>
              Your new password is ready. Taking you to your chats…
            </Text>
          </View>
        ) : (
          <View style={styles.form}>
            <Text style={styles.title}>Choose a new password</Text>
            <Text style={styles.subtitle}>
              Pick something strong that you haven&apos;t used before.
            </Text>

            <View style={styles.inputWrap}>
              <Lock size={20} color={theme.text.tertiary} strokeWidth={2} />
              <TextInput
                style={styles.input}
                placeholder="New password (min 6 characters)"
                placeholderTextColor={theme.text.tertiary}
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                textContentType="newPassword"
              />
              <TouchableOpacity onPress={() => setShowPassword(!showPassword)} hitSlop={8}>
                {showPassword ? (
                  <EyeOff size={18} color={theme.text.tertiary} strokeWidth={2} />
                ) : (
                  <Eye size={18} color={theme.text.tertiary} strokeWidth={2} />
                )}
              </TouchableOpacity>
            </View>

            <View style={styles.inputWrap}>
              <Lock size={20} color={theme.text.tertiary} strokeWidth={2} />
              <TextInput
                style={styles.input}
                placeholder="Confirm new password"
                placeholderTextColor={theme.text.tertiary}
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                secureTextEntry={!showPassword}
                textContentType="newPassword"
              />
            </View>

            {error && <Text style={styles.error}>{error}</Text>}

            <TouchableOpacity
              style={[styles.primaryButton, saving && styles.btnDisabled]}
              onPress={handleUpdatePassword}
              disabled={saving}
              activeOpacity={0.85}
            >
              {saving ? (
                <ActivityIndicator size="small" color={theme.text.onAccent} />
              ) : (
                <>
                  <Check size={18} color={theme.text.onAccent} strokeWidth={2.4} />
                  <Text style={styles.primaryButtonText}>Update Password</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg.deepest,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 56,
    paddingBottom: 40,
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  checkingText: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.secondary,
    marginTop: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 28,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  headerTitle: {
    fontFamily: 'Inter-Bold',
    fontSize: 20,
    color: theme.text.primary,
  },
  form: {
    width: '100%',
  },
  title: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 22,
    color: theme.text.primary,
    marginBottom: 6,
  },
  subtitle: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.secondary,
    lineHeight: 22,
    marginBottom: 26,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg.input,
    borderWidth: 1,
    borderColor: theme.border.subtle,
    borderRadius: 14,
    paddingHorizontal: 16,
    height: 56,
    marginBottom: 14,
  },
  input: {
    flex: 1,
    fontFamily: 'Inter-Regular',
    fontSize: 16,
    color: theme.text.primary,
    marginLeft: 12,
    padding: 0,
  },
  error: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.error.text,
    marginBottom: 14,
    marginLeft: 4,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accent.primaryDim,
    height: 56,
    borderRadius: 14,
    marginTop: 6,
  },
  primaryButtonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 16,
    color: theme.text.onAccent,
    marginRight: 8,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  linkErrorTitle: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 22,
    color: theme.text.primary,
    marginBottom: 10,
  },
  linkErrorBody: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 26,
  },
  successTitle: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 22,
    color: theme.success,
    marginBottom: 10,
  },
  successBody: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});

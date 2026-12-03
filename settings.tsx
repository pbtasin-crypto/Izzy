import React, { useState, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router, Redirect } from 'expo-router';
import * as Linking from 'expo-linking';
import {
  ChevronLeft,
  Lock,
  Trash2,
  Info,
  LogOut,
  Eye,
  EyeOff,
  Check,
  Mail,
} from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';

export default function SettingsScreen() {
  const { session, profile, setOnline } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [changing, setChanging] = useState(false);
  const [pwSuccess, setPwSuccess] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  // Reset password states
  const [resetSending, setResetSending] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);

  const handleSendResetEmail = useCallback(async () => {
    setResetError(null);
    setResetSent(false);
    const email = session?.user?.email;
    if (!email) {
      setResetError('No signed-in user found.');
      return;
    }
    setResetSending(true);
    // The reset email link must land back in this app, not on a default
    // localhost URL. Build the app's own deep link (myapp://reset-password on
    // device, or the hosted preview URL on web) and pass it to Supabase.
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: Linking.createURL('/reset-password'),
    });
    setResetSending(false);
    if (error) {
      setResetError(error.message);
      return;
    }
    setResetSent(true);
    setTimeout(() => setResetSent(false), 4000);
  }, [session]);

  // Delete account states
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deleteStep, setDeleteStep] = useState<'warning' | 'confirm'>('warning');
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleChangePassword = useCallback(async () => {
    setPwError(null);
    setPwSuccess(false);

    if (!currentPassword || !newPassword) {
      setPwError('Please fill in both password fields.');
      return;
    }
    if (newPassword.length < 6) {
      setPwError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('New passwords do not match.');
      return;
    }

    // Verify current password by signing in
    const email = session?.user?.email;
    if (!email) {
      setPwError('No signed-in user found.');
      return;
    }
    setChanging(true);
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email,
      password: currentPassword,
    });
    if (verifyError) {
      setChanging(false);
      setPwError('Your current password is incorrect.');
      return;
    }

    const { error: updateError } = await supabase.auth.updateUser({ password: newPassword });
    setChanging(false);
    if (updateError) {
      setPwError(updateError.message);
      return;
    }
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setPwSuccess(true);
    setTimeout(() => setPwSuccess(false), 3000);
  }, [currentPassword, newPassword, confirmPassword, session]);

  const handleDeleteAccount = useCallback(async () => {
    setDeleteError(null);
    setDeleting(true);
    try {
      const userToken = session?.access_token;
      if (!userToken) {
        setDeleteError('Not authenticated.');
        setDeleting(false);
        return;
      }
      const url = `${process.env.EXPO_PUBLIC_SUPABASE_URL}/functions/v1/delete-account`;
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${userToken}`,
          'Content-Type': 'application/json',
        },
      });
      if (!resp.ok) {
        let msg = 'Could not delete account.';
        try {
          const body = await resp.json();
          if (body?.error) msg = body.error;
        } catch {
          // ignore parse errors, use default
        }
        setDeleteError(msg);
        setDeleting(false);
        return;
      }
      // Deleted successfully - sign out locally and go to login
      await supabase.auth.signOut();
      router.replace('/(auth)/login');
    } catch (e) {
      setDeleteError('An unexpected error occurred. Please try again.');
      setDeleting(false);
    }
  }, [session]);

  const handleSignOut = useCallback(async () => {
    await setOnline(false);
    await supabase.auth.signOut();
    router.replace('/(auth)/login');
  }, [setOnline]);

  if (!session) return <Redirect href="/(auth)/login" />;

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.header}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() => router.back()}
            hitSlop={12}
          >
            <ChevronLeft size={24} color={theme.text.primary} strokeWidth={2.2} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Settings</Text>
          <View style={{ width: 40 }} />
        </View>

        {/* Change Password */}
        <Text style={styles.sectionTitle}>Change Password</Text>
        <View style={styles.card}>
          <View style={styles.inputWrap}>
            <Lock size={18} color={theme.text.tertiary} strokeWidth={2} />
            <TextInput
              style={styles.input}
              placeholder="Current password"
              placeholderTextColor={theme.text.tertiary}
              value={currentPassword}
              onChangeText={setCurrentPassword}
              secureTextEntry
              textContentType="password"
            />
          </View>
          <View style={styles.inputWrap}>
            <Lock size={18} color={theme.text.tertiary} strokeWidth={2} />
            <TextInput
              style={styles.input}
              placeholder="New password (min 6 characters)"
              placeholderTextColor={theme.text.tertiary}
              value={newPassword}
              onChangeText={setNewPassword}
              secureTextEntry={!showNew}
              textContentType="newPassword"
            />
            <TouchableOpacity onPress={() => setShowNew(!showNew)} hitSlop={8}>
              {showNew ? (
                <EyeOff size={18} color={theme.text.tertiary} strokeWidth={2} />
              ) : (
                <Eye size={18} color={theme.text.tertiary} strokeWidth={2} />
              )}
            </TouchableOpacity>
          </View>
          <View style={styles.inputWrap}>
            <Lock size={18} color={theme.text.tertiary} strokeWidth={2} />
            <TextInput
              style={styles.input}
              placeholder="Confirm new password"
              placeholderTextColor={theme.text.tertiary}
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry={!showNew}
              textContentType="newPassword"
            />
          </View>
          {pwError && <Text style={styles.error}>{pwError}</Text>}
          {pwSuccess && <Text style={styles.success}>Password updated successfully.</Text>}
          <TouchableOpacity
            style={[styles.primaryButton, changing && styles.btnDisabled]}
            onPress={handleChangePassword}
            disabled={changing}
            activeOpacity={0.85}
          >
            {changing ? (
              <ActivityIndicator size="small" color={theme.text.onAccent} />
            ) : (
              <>
                <Check size={18} color={theme.text.onAccent} strokeWidth={2.4} />
                <Text style={styles.primaryButtonText}>Update Password</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* Reset Password via Email */}
        <Text style={styles.sectionTitle}>Reset Password</Text>
        <View style={styles.card}>
          <Text style={styles.resetHint}>
            Send a password reset link to your email address
            {session?.user?.email ? ` (${session.user.email})` : ''}.
          </Text>
          {resetSent && <Text style={styles.success}>Reset email sent. Check your inbox.</Text>}
          {resetError && <Text style={styles.error}>{resetError}</Text>}
          <TouchableOpacity
            style={[styles.secondaryActionButton, resetSending && styles.btnDisabled]}
            onPress={handleSendResetEmail}
            disabled={resetSending}
            activeOpacity={0.85}
          >
            {resetSending ? (
              <ActivityIndicator size="small" color={theme.accent.primaryBright} />
            ) : (
              <>
                <Mail size={18} color={theme.accent.primaryBright} strokeWidth={2} />
                <Text style={styles.secondaryActionButtonText}>Send reset email</Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* App Information */}
        <Text style={styles.sectionTitle}>App Information</Text>
        <View style={styles.card}>
          <View style={styles.infoRow}>
            <Info size={18} color={theme.accent.primaryBright} strokeWidth={2} />
            <View style={styles.infoTextWrap}>
              <View style={styles.infoLine}>
                <Text style={styles.infoLabel}>App Name</Text>
                <Text style={styles.infoValue}>Izzy</Text>
              </View>
              <View style={styles.infoLine}>
                <Text style={styles.infoLabel}>Version</Text>
                <Text style={styles.infoValue}>0.1</Text>
              </View>
              <View style={styles.infoLine}>
                <Text style={styles.infoLabel}>Created by</Text>
                <Text style={styles.infoValue}>Noyon Ahmed Tasin</Text>
              </View>
              <View style={styles.infoLine}>
                <Text style={styles.infoLabel}>App Created</Text>
                <Text style={styles.infoValue}>30 December 2026</Text>
              </View>
            </View>
          </View>
        </View>

        {/* Account Actions */}
        <Text style={styles.sectionTitle}>Account</Text>
        <View style={styles.card}>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={handleSignOut}
            activeOpacity={0.7}
          >
            <LogOut size={20} color={theme.text.primary} strokeWidth={2} />
            <Text style={styles.actionText}>Logout</Text>
          </TouchableOpacity>
          <View style={styles.divider} />
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => {
              setDeleteStep('warning');
              setDeleteConfirmText('');
              setDeleteError(null);
              setShowDeleteModal(true);
            }}
            activeOpacity={0.7}
          >
            <Trash2 size={20} color={theme.error.text} strokeWidth={2} />
            <Text style={[styles.actionText, { color: theme.error.text }]}>Delete Account</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* Delete Account Confirmation Modal */}
      {showDeleteModal && (
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            {deleteStep === 'warning' ? (
              <>
                <View style={styles.modalIconWrap}>
                  <Trash2 size={28} color={theme.error.text} strokeWidth={2.2} />
                </View>
                <Text style={styles.modalTitle}>Delete your account?</Text>
                <Text style={styles.modalBody}>
                  This will permanently remove your profile, all your messages, and every
                  conversation. This action cannot be undone.
                </Text>
                <TouchableOpacity
                  style={[styles.dangerButton, deleting && styles.btnDisabled]}
                  onPress={() => setDeleteStep('confirm')}
                  activeOpacity={0.85}
                >
                  <Text style={styles.dangerButtonText}>Continue</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalCancel}
                  onPress={() => setShowDeleteModal(false)}
                  disabled={deleting}
                  activeOpacity={0.7}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
              </>
            ) : (
              <>
                <View style={styles.modalIconWrap}>
                  <Lock size={28} color={theme.error.text} strokeWidth={2.2} />
                </View>
                <Text style={styles.modalTitle}>Are you absolutely sure?</Text>
                <Text style={styles.modalBody}>
                  Type DELETE below to confirm. This is your final warning.
                </Text>
                <TextInput
                  style={styles.confirmInput}
                  placeholder="Type DELETE"
                  placeholderTextColor={theme.text.tertiary}
                  value={deleteConfirmText}
                  onChangeText={setDeleteConfirmText}
                  autoCapitalize="characters"
                  autoCorrect={false}
                />
                {deleteError && <Text style={styles.error}>{deleteError}</Text>}
                <TouchableOpacity
                  style={[
                    styles.dangerButton,
                    (deleteConfirmText !== 'DELETE' || deleting) && styles.btnDisabled,
                  ]}
                  onPress={handleDeleteAccount}
                  disabled={deleteConfirmText !== 'DELETE' || deleting}
                  activeOpacity={0.85}
                >
                  {deleting ? (
                    <ActivityIndicator size="small" color={theme.text.onAccent} />
                  ) : (
                    <Text style={styles.dangerButtonText}>Delete My Account Forever</Text>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalCancel}
                  onPress={() => setShowDeleteModal(false)}
                  disabled={deleting}
                  activeOpacity={0.7}
                >
                  <Text style={styles.modalCancelText}>Cancel</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg.deepest,
  },
  scroll: {
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 56,
    paddingBottom: 24,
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
    fontSize: 24,
    color: theme.text.primary,
  },
  sectionTitle: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
    color: theme.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 10,
    marginBottom: 12,
  },
  card: {
    backgroundColor: theme.bg.panel,
    borderRadius: 16,
    padding: 18,
    marginBottom: 22,
    borderWidth: 1,
    borderColor: theme.border.subtle,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.bg.input,
    borderWidth: 1,
    borderColor: theme.border.subtle,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    marginBottom: 12,
  },
  input: {
    flex: 1,
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.primary,
    marginLeft: 10,
    padding: 0,
  },
  error: {
    fontFamily: 'Inter-Regular',
    fontSize: 13,
    color: theme.error.text,
    marginBottom: 10,
  },
  success: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
    color: theme.success,
    marginBottom: 10,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accent.primaryDim,
    height: 50,
    borderRadius: 12,
    marginTop: 6,
  },
  primaryButtonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
    color: theme.text.onAccent,
    marginLeft: 8,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  infoRow: {
    flexDirection: 'row',
  },
  infoTextWrap: {
    flex: 1,
    marginLeft: 12,
  },
  infoLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: theme.border.subtle,
  },
  infoLabel: {
    fontFamily: 'Inter-Medium',
    fontSize: 14,
    color: theme.text.secondary,
  },
  infoValue: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.text.primary,
  },
  resetHint: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.text.secondary,
    lineHeight: 21,
    marginBottom: 14,
  },
  secondaryActionButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.bg.input,
    borderWidth: 1,
    borderColor: theme.border.mid,
    height: 50,
    borderRadius: 12,
  },
  secondaryActionButtonText: {
    fontFamily: 'Inter-Medium',
    fontSize: 15,
    color: theme.accent.primaryBright,
    marginLeft: 10,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
  },
  actionText: {
    fontFamily: 'Inter-Medium',
    fontSize: 15,
    color: theme.text.primary,
    marginLeft: 14,
  },
  divider: {
    height: 1,
    backgroundColor: theme.border.subtle,
  },
  modalOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(6, 4, 12, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  modalCard: {
    backgroundColor: theme.bg.dark,
    borderRadius: 20,
    padding: 26,
    borderWidth: 1,
    borderColor: theme.border.mid,
    width: '100%',
  },
  modalIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 20,
    backgroundColor: theme.error.bg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  modalTitle: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 19,
    color: theme.text.primary,
    marginBottom: 10,
  },
  modalBody: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.text.secondary,
    lineHeight: 22,
    marginBottom: 20,
  },
  confirmInput: {
    backgroundColor: theme.bg.input,
    borderWidth: 1,
    borderColor: theme.error.border,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
    color: theme.text.primary,
    marginBottom: 12,
    letterSpacing: 2,
  },
  dangerButton: {
    backgroundColor: '#B8385A',
    height: 50,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerButtonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
    color: theme.text.onAccent,
  },
  modalCancel: {
    alignItems: 'center',
    marginTop: 14,
  },
  modalCancelText: {
    fontFamily: 'Inter-Medium',
    fontSize: 14,
    color: theme.text.secondary,
  },
});

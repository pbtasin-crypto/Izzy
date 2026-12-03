import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
} from 'react-native';
import { Link, router, Redirect } from 'expo-router';
import { Mail, Lock, User, ArrowRight, MessageCircle } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';

export default function SignupScreen() {
  const { session } = useAuth();
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session) {
    return <Redirect href="/(tabs)/chats" />;
  }

  const handleSignup = async () => {
    setError(null);
    if (!email.trim() || !password) {
      setError('Please fill in your email and password.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);

    const { data, error: signUpError } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });

    if (signUpError) {
      setLoading(false);
      const msg = signUpError.message.toLowerCase();
      if (msg.includes('already') || msg.includes('registered')) {
        setError('An account with this email already exists. Try signing in.');
      } else {
        setError(signUpError.message);
      }
      return;
    }

    // Update profile with display name if provided
    const userId = data.user?.id;
    if (userId && fullName.trim()) {
      await supabase
        .from('profiles')
        .update({ full_name: fullName.trim(), updated_at: new Date().toISOString() })
        .eq('id', userId);
    }

    setLoading(false);
    router.replace('/(tabs)/chats');
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brand}>
          <View style={styles.logoWrap}>
            <MessageCircle size={34} color={theme.text.onAccent} strokeWidth={2.4} />
          </View>
          <Text style={styles.brandName}>IZZY</Text>
          <Text style={styles.tagline}>Real-time conversations, reimagined.</Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.title}>Create your account</Text>
          <Text style={styles.subtitle}>Join IZZY and start chatting instantly.</Text>

          <View style={styles.inputWrap}>
            <User size={20} color={theme.text.tertiary} strokeWidth={2} />
            <TextInput
              style={styles.input}
              placeholder="Full name (optional)"
              placeholderTextColor={theme.text.tertiary}
              value={fullName}
              onChangeText={setFullName}
              autoCapitalize="words"
              textContentType="name"
              returnKeyType="next"
            />
          </View>

          <View style={styles.inputWrap}>
            <Mail size={20} color={theme.text.tertiary} strokeWidth={2} />
            <TextInput
              style={styles.input}
              placeholder="Email address"
              placeholderTextColor={theme.text.tertiary}
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              textContentType="emailAddress"
              returnKeyType="next"
            />
          </View>

          <View style={styles.inputWrap}>
            <Lock size={20} color={theme.text.tertiary} strokeWidth={2} />
            <TextInput
              style={styles.input}
              placeholder="Password (min 6 characters)"
              placeholderTextColor={theme.text.tertiary}
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={handleSignup}
            />
          </View>

          {error && <Text style={styles.error}>{error}</Text>}

          <TouchableOpacity
            style={[styles.button, loading && styles.buttonDisabled]}
            onPress={handleSignup}
            disabled={loading}
            activeOpacity={0.85}
          >
            <Text style={styles.buttonText}>{loading ? 'Creating account…' : 'Create account'}</Text>
            <ArrowRight size={20} color={theme.text.onAccent} strokeWidth={2.2} />
          </TouchableOpacity>

          <View style={styles.footer}>
            <Text style={styles.footerText}>Already have an account? </Text>
            <Link href="/(auth)/login" asChild>
              <TouchableOpacity hitSlop={8}>
                <Text style={styles.link}>Sign in</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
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
    paddingHorizontal: 28,
    paddingTop: 80,
    paddingBottom: 40,
  },
  brand: {
    alignItems: 'center',
    marginBottom: 44,
  },
  logoWrap: {
    width: 72,
    height: 72,
    borderRadius: 22,
    backgroundColor: theme.accent.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
    shadowColor: theme.accent.glow,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.45,
    shadowRadius: 24,
    elevation: 12,
  },
  brandName: {
    fontFamily: 'Inter-Bold',
    fontSize: 34,
    color: theme.text.primary,
    letterSpacing: 4,
  },
  tagline: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.text.secondary,
    marginTop: 8,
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
    marginBottom: 28,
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
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accent.primaryDim,
    height: 56,
    borderRadius: 14,
    marginTop: 6,
    shadowColor: theme.accent.glow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 18,
    elevation: 8,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 17,
    color: theme.text.onAccent,
    marginRight: 8,
  },
  footer: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 28,
  },
  footerText: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.secondary,
  },
  link: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
    color: theme.accent.primaryBright,
  },
});

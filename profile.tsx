import React, { useState, useCallback, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { router } from 'expo-router';
import { Camera, LogOut, Check, ChevronLeft, Edit3, Settings as SettingsIcon } from 'lucide-react-native';
import { supabase } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/Avatar';
import { displayProfileName } from '@/lib/chat';
import * as ImagePicker from 'expo-image-picker';

export default function ProfileScreen() {
  const { profile, session, refreshProfile, setOnline } = useAuth();
  const [editing, setEditing] = useState(false);
  const [fullName, setFullName] = useState('');
  const [bio, setBio] = useState('');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  useEffect(() => {
    if (profile) {
      setFullName(profile.full_name || '');
      setBio(profile.bio || '');
    }
  }, [profile]);

  const handleSave = useCallback(async () => {
    setError(null);
    setSaving(true);
    const { error: updateError } = await supabase
      .from('profiles')
      .update({
        full_name: fullName.trim() || null,
        bio: bio.trim() || null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', profile?.id || '');
    setSaving(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    await refreshProfile();
    setEditing(false);
    setSuccess(true);
    setTimeout(() => setSuccess(false), 2000);
  }, [fullName, bio, profile?.id, refreshProfile]);

  const pickAvatar = useCallback(async () => {
    if (!profile) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (result.canceled || !result.assets || result.assets.length === 0) return;

    const asset = result.assets[0];
    setUploading(true);
    setError(null);

    try {
      const ext = asset.uri.split('.').pop()?.toLowerCase() || 'jpg';
      const path = `avatars/${profile.id}.${ext}`;
      const fileResp = await fetch(asset.uri);
      const blob = await fileResp.blob();
      const { error: upErr } = await supabase.storage
        .from('chat-media')
        .upload(path, blob, { upsert: true, contentType: `image/${ext === 'jpg' ? 'jpeg' : ext}` });
      if (upErr) {
        setError(upErr.message);
        setUploading(false);
        return;
      }
      const { data: pub } = supabase.storage.from('chat-media').getPublicUrl(path);
      const publicUrl = pub.publicUrl;
      const { error: profErr } = await supabase
        .from('profiles')
        .update({ avatar_url: publicUrl, updated_at: new Date().toISOString() })
        .eq('id', profile.id);
      if (profErr) {
        setError(profErr.message);
      } else {
        await refreshProfile();
      }
    } catch (e) {
      setError('Could not upload image.');
    } finally {
      setUploading(false);
    }
  }, [profile, refreshProfile]);

  const handleSignOut = useCallback(async () => {
    await setOnline(false);
    await supabase.auth.signOut();
    router.replace('/(auth)/login');
  }, [setOnline]);

  if (!profile) {
    return (
      <View style={styles.centerWrap}>
        <ActivityIndicator size="large" color={theme.accent.primary} />
      </View>
    );
  }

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
          {editing ? (
            <TouchableOpacity
              style={styles.headerBtn}
              onPress={() => {
                setEditing(false);
                setFullName(profile.full_name || '');
                setBio(profile.bio || '');
                setError(null);
              }}
              hitSlop={12}
            >
              <ChevronLeft size={22} color={theme.text.secondary} strokeWidth={2} />
              <Text style={styles.headerBtnText}>Cancel</Text>
            </TouchableOpacity>
          ) : (
            <View style={{ width: 70 }} />
          )}
          <Text style={styles.headerTitle}>Profile</Text>
          <View style={styles.headerActions}>
            {editing ? (
              <TouchableOpacity
                style={styles.headerBtnRight}
                onPress={handleSave}
                disabled={saving}
                hitSlop={12}
              >
                {saving ? (
                  <ActivityIndicator size="small" color={theme.accent.primaryBright} />
                ) : (
                  <Check size={20} color={theme.accent.primaryBright} strokeWidth={2.4} />
                )}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.headerBtnRight}
                onPress={() => setEditing(true)}
                hitSlop={12}
              >
                <Edit3 size={20} color={theme.accent.primaryBright} strokeWidth={2} />
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.headerBtnRight}
              onPress={() => router.push('/settings')}
              hitSlop={12}
            >
              <SettingsIcon size={22} color={theme.accent.primaryBright} strokeWidth={2} />
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.avatarSection}>
          <View style={styles.avatarWrap}>
            <Avatar
              url={profile.avatar_url}
              name={displayProfileName(profile)}
              size={112}
            />
            <TouchableOpacity
              style={styles.cameraBtn}
              onPress={pickAvatar}
              disabled={uploading}
              activeOpacity={0.8}
            >
              {uploading ? (
                <ActivityIndicator size="small" color={theme.text.onAccent} />
              ) : (
                <Camera size={18} color={theme.text.onAccent} strokeWidth={2.2} />
              )}
            </TouchableOpacity>
          </View>
          <Text style={styles.displayName}>{displayProfileName(profile)}</Text>
          <Text style={styles.username}>@{profile.username}</Text>
          <View style={[styles.statusPill, profile.is_online ? styles.statusOn : styles.statusOff]}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: profile.is_online ? theme.status.online : theme.status.offline },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: profile.is_online ? theme.status.online : theme.text.tertiary },
              ]}
            >
              {profile.is_online ? 'Online' : 'Offline'}
            </Text>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Full name</Text>
          {editing ? (
            <TextInput
              style={styles.input}
              value={fullName}
              onChangeText={setFullName}
              placeholder="Add your name"
              placeholderTextColor={theme.text.tertiary}
              maxLength={60}
            />
          ) : (
            <Text style={styles.value}>{profile.full_name || 'Not set'}</Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Bio</Text>
          {editing ? (
            <TextInput
              style={[styles.input, styles.bioInput]}
              value={bio}
              onChangeText={setBio}
              placeholder="Tell people about yourself"
              placeholderTextColor={theme.text.tertiary}
              maxLength={160}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          ) : (
            <Text style={[styles.value, !profile.bio && styles.valueEmpty]}>
              {profile.bio || 'No bio yet'}
            </Text>
          )}
        </View>

        <View style={styles.section}>
          <Text style={styles.label}>Email</Text>
          <Text style={styles.value}>{session?.user?.email}</Text>
        </View>

        {error && <Text style={styles.error}>{error}</Text>}
        {success && <Text style={styles.success}>Profile updated.</Text>}

        <TouchableOpacity
          style={styles.signOutButton}
          onPress={handleSignOut}
          activeOpacity={0.85}
        >
          <LogOut size={20} color={theme.error.text} strokeWidth={2.2} />
          <Text style={styles.signOutText}>Sign out</Text>
        </TouchableOpacity>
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
  headerTitle: {
    fontFamily: 'Inter-Bold',
    fontSize: 24,
    color: theme.text.primary,
  },
  headerBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 40,
    paddingHorizontal: 4,
    width: 70,
  },
  headerBtnRight: {
    justifyContent: 'flex-end',
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
  },
  headerBtnText: {
    fontFamily: 'Inter-Medium',
    fontSize: 15,
    color: theme.text.secondary,
    marginLeft: 4,
  },
  headerBtnTextAccent: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
    color: theme.accent.primaryBright,
    marginLeft: 4,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 36,
  },
  avatarWrap: {
    position: 'relative',
    marginBottom: 18,
  },
  cameraBtn: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: theme.accent.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: theme.bg.deepest,
  },
  displayName: {
    fontFamily: 'Inter-Bold',
    fontSize: 24,
    color: theme.text.primary,
    marginBottom: 4,
  },
  username: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.tertiary,
    marginBottom: 14,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    height: 30,
    borderRadius: 15,
  },
  statusOn: {
    backgroundColor: 'rgba(61, 214, 140, 0.12)',
  },
  statusOff: {
    backgroundColor: theme.bg.panel,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 8,
  },
  statusText: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
  },
  section: {
    backgroundColor: theme.bg.panel,
    borderRadius: 16,
    paddingHorizontal: 18,
    paddingVertical: 16,
    marginBottom: 14,
    borderWidth: 1,
    borderColor: theme.border.subtle,
  },
  label: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
    color: theme.text.tertiary,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  value: {
    fontFamily: 'Inter-Regular',
    fontSize: 16,
    color: theme.text.primary,
    lineHeight: 22,
  },
  valueEmpty: {
    color: theme.text.tertiary,
  },
  input: {
    fontFamily: 'Inter-Regular',
    fontSize: 16,
    color: theme.text.primary,
    padding: 0,
    minHeight: 24,
  },
  bioInput: {
    minHeight: 72,
  },
  error: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.error.text,
    textAlign: 'center',
    marginVertical: 8,
  },
  success: {
    fontFamily: 'Inter-Medium',
    fontSize: 14,
    color: theme.success,
    textAlign: 'center',
    marginVertical: 8,
  },
  signOutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    height: 54,
    borderRadius: 14,
    backgroundColor: theme.error.bg,
    borderWidth: 1,
    borderColor: theme.error.border,
    marginTop: 18,
  },
  signOutText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 16,
    color: theme.error.text,
    marginLeft: 8,
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.bg.deepest,
  },
});

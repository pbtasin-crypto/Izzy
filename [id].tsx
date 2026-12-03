import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { useLocalSearchParams, router } from 'expo-router';
import { ChevronLeft, MessageCircle, UserPlus, Clock, Check } from 'lucide-react-native';
import { supabase, type Profile, type FriendshipStatus } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/Avatar';
import {
  sendFriendRequest,
  acceptFriendRequest,
  getOrCreateConversation,
  displayProfileName,
} from '@/lib/chat';

export default function ProfileViewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const userId = Array.isArray(id) ? id[0] : id;
  const { profile } = useAuth();
  const meId = profile?.id;

  const [user, setUser] = useState<Profile | null>(null);
  const [friendship, setFriendship] = useState<FriendshipStatus>('none');
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadUser = useCallback(async () => {
    if (!userId || !meId || userId === meId) return;
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    if (data) setUser(data as Profile);
    const status = await supabase.rpc('get_friendship_status', { p_other_user_id: userId });
    if (status.data) setFriendship(status.data as FriendshipStatus);
    setLoading(false);
  }, [userId, meId]);

  useEffect(() => {
    loadUser();
  }, [loadUser]);

  const handleSendRequest = useCallback(async () => {
    if (!user) return;
    setActionLoading(true);
    setError(null);
    const result = await sendFriendRequest(user.id);
    setActionLoading(false);
    if (result.success) {
      setFriendship('pending_sent');
    } else {
      setError(result.error || 'Could not send friend request.');
    }
  }, [user]);

  const handleAcceptRequest = useCallback(async () => {
    setActionLoading(true);
    setError(null);
    // We need the friend row id — look it up
    const { data: meProfile } = await supabase.auth.getUser();
    const myId = meProfile.user?.id;
    if (!myId || !user) return;
    const { data: row } = await supabase
      .from('friends')
      .select('id')
      .eq('requester_id', user.id)
      .eq('addressee_id', myId)
      .eq('status', 'pending')
      .maybeSingle();
    if (!row) {
      setActionLoading(false);
      setError('Friend request not found.');
      return;
    }
    const result = await acceptFriendRequest(row.id);
    if (result.error) {
      setActionLoading(false);
      setError(result.error);
      return;
    }
    setFriendship('accepted');
    setActionLoading(false);
  }, [user]);

  const handleOpenChat = useCallback(async () => {
    if (!user) return;
    setActionLoading(true);
    setError(null);
    const result = await getOrCreateConversation(user.id);
    setActionLoading(false);
    if (result.conversationId) {
      router.push(`/chat/${result.conversationId}`);
    } else {
      setError(result.error || 'Could not open conversation. Please try again.');
    }
  }, [user]);

  if (loading) {
    return (
      <View style={styles.centerWrap}>
        <ActivityIndicator size="large" color={theme.accent.primary} />
      </View>
    );
  }

  if (!user) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
            <ChevronLeft size={24} color={theme.text.primary} strokeWidth={2.2} />
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Profile</Text>
          <View style={{ width: 40 }} />
        </View>
        <View style={styles.centerWrap}>
          <Text style={styles.emptyText}>User not found.</Text>
        </View>
      </View>
    );
  }

  const isFriend = friendship === 'accepted';
  const isPendingSent = friendship === 'pending_sent';
  const isPendingReceived = friendship === 'pending_received';

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()} hitSlop={12}>
          <ChevronLeft size={24} color={theme.text.primary} strokeWidth={2.2} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Profile</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.body}>
        <View style={styles.avatarSection}>
          <Avatar
            url={user.avatar_url}
            name={displayProfileName(user)}
            size={112}
            online={user.is_online}
          />
          <Text style={styles.displayName}>{displayProfileName(user)}</Text>
          <Text style={styles.username}>@{user.username}</Text>
          <View style={[styles.statusPill, user.is_online ? styles.statusOn : styles.statusOff]}>
            <View
              style={[
                styles.statusDot,
                { backgroundColor: user.is_online ? theme.status.online : theme.status.offline },
              ]}
            />
            <Text
              style={[
                styles.statusText,
                { color: user.is_online ? theme.status.online : theme.text.tertiary },
              ]}
            >
              {user.is_online ? 'Online' : 'Offline'}
            </Text>
          </View>
        </View>

        {user.bio && (
          <View style={styles.section}>
            <Text style={styles.label}>Bio</Text>
            <Text style={styles.value}>{user.bio}</Text>
          </View>
        )}

        {error && <Text style={styles.error}>{error}</Text>}

        {isFriend ? (
          <TouchableOpacity
            style={[styles.primaryButton, actionLoading && styles.btnDisabled]}
            onPress={handleOpenChat}
            disabled={actionLoading}
            activeOpacity={0.85}
          >
            {actionLoading ? (
              <ActivityIndicator size="small" color={theme.text.onAccent} />
            ) : (
              <>
                <MessageCircle size={20} color={theme.text.onAccent} strokeWidth={2.2} />
                <Text style={styles.primaryButtonText}>Message</Text>
              </>
            )}
          </TouchableOpacity>
        ) : isPendingSent ? (
          <View style={[styles.secondaryButton, styles.btnDisabled]}>
            <Clock size={18} color={theme.text.tertiary} strokeWidth={2} />
            <Text style={styles.secondaryButtonText}>Friend request sent</Text>
          </View>
        ) : isPendingReceived ? (
          <TouchableOpacity
            style={[styles.primaryButton, actionLoading && styles.btnDisabled]}
            onPress={handleAcceptRequest}
            disabled={actionLoading}
            activeOpacity={0.85}
          >
            {actionLoading ? (
              <ActivityIndicator size="small" color={theme.text.onAccent} />
            ) : (
              <>
                <Check size={20} color={theme.text.onAccent} strokeWidth={2.4} />
                <Text style={styles.primaryButtonText}>Accept friend request</Text>
              </>
            )}
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={[styles.primaryButton, actionLoading && styles.btnDisabled]}
            onPress={handleSendRequest}
            disabled={actionLoading}
            activeOpacity={0.85}
          >
            {actionLoading ? (
              <ActivityIndicator size="small" color={theme.text.onAccent} />
            ) : (
              <>
                <UserPlus size={20} color={theme.text.onAccent} strokeWidth={2.2} />
                <Text style={styles.primaryButtonText}>Add friend</Text>
              </>
            )}
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg.deepest,
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.bg.deepest,
  },
  emptyText: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.secondary,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 16,
    backgroundColor: theme.bg.deep,
    borderBottomWidth: 1,
    borderBottomColor: theme.border.subtle,
  },
  backBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  headerTitle: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 17,
    color: theme.text.primary,
  },
  body: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 30,
  },
  avatarSection: {
    alignItems: 'center',
    marginBottom: 30,
  },
  displayName: {
    fontFamily: 'Inter-Bold',
    fontSize: 24,
    color: theme.text.primary,
    marginTop: 18,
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
  error: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.error.text,
    textAlign: 'center',
    marginBottom: 12,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.accent.primaryDim,
    height: 54,
    borderRadius: 14,
    shadowColor: theme.accent.glow,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 18,
    elevation: 8,
  },
  primaryButtonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 16,
    color: theme.text.onAccent,
    marginLeft: 10,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: theme.bg.panel,
    height: 54,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border.subtle,
  },
  secondaryButtonText: {
    fontFamily: 'Inter-Medium',
    fontSize: 15,
    color: theme.text.tertiary,
    marginLeft: 10,
  },
  btnDisabled: {
    opacity: 0.6,
  },
});

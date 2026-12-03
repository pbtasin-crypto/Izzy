import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
  SectionList,
} from 'react-native';
import { router } from 'expo-router';
import { UserCheck, Check, X, UserPlus, Users, MessageCircle, UserX } from 'lucide-react-native';
import { supabase, type Profile, type Friend } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/Avatar';
import { displayProfileName, acceptFriendRequest, declineFriendRequest, removeFriend, cancelFriendRequest, getOrCreateConversation } from '@/lib/chat';

type FriendWithProfile = Friend & { otherProfile: Profile };

export default function FriendsScreen() {
  const { profile } = useAuth();
  const meId = profile?.id;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [incoming, setIncoming] = useState<FriendWithProfile[]>([]);
  const [sent, setSent] = useState<FriendWithProfile[]>([]);
  const [accepted, setAccepted] = useState<FriendWithProfile[]>([]);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const loadFriends = useCallback(async () => {
    if (!meId) return;
    const { data, error } = await supabase
      .from('friends')
      .select('*')
      .or(`requester_id.eq.${meId},addressee_id.eq.${meId}`);

    if (error || !data) {
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const allFriends = data as Friend[];
    const otherUserIds = Array.from(
      new Set(
        allFriends.map((f) => (f.requester_id === meId ? f.addressee_id : f.requester_id))
      )
    );

    let profilesMap = new Map<string, Profile>();
    if (otherUserIds.length > 0) {
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('*')
        .in('id', otherUserIds);
      (profilesData as Profile[] || []).forEach((p) => profilesMap.set(p.id, p));
    }

    const withProfiles = allFriends
      .map((f) => {
        const otherId = f.requester_id === meId ? f.addressee_id : f.requester_id;
        const otherProfile = profilesMap.get(otherId);
        if (!otherProfile) return null;
        return { ...f, otherProfile };
      })
      .filter((x): x is FriendWithProfile => x !== null);

    setIncoming(withProfiles.filter((f) => f.status === 'pending' && f.addressee_id === meId));
    setSent(withProfiles.filter((f) => f.status === 'pending' && f.requester_id === meId));
    setAccepted(withProfiles.filter((f) => f.status === 'accepted'));
    setLoading(false);
    setRefreshing(false);
  }, [meId]);

  useEffect(() => {
    loadFriends();
  }, [loadFriends]);

  // Real-time: listen for changes on friends table
  useEffect(() => {
    if (!meId) return;
    const channel = supabase
      .channel('friends_changes')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'friends' },
        () => loadFriends()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [meId, loadFriends]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadFriends();
  }, [loadFriends]);

  const handleAccept = useCallback(async (friendRowId: string) => {
    setActionLoading(friendRowId);
    await acceptFriendRequest(friendRowId);
    setActionLoading(null);
    loadFriends();
  }, [loadFriends]);

  const handleDecline = useCallback(async (friendRowId: string) => {
    setActionLoading(friendRowId);
    await declineFriendRequest(friendRowId);
    setActionLoading(null);
    loadFriends();
  }, [loadFriends]);

  const handleCancel = useCallback(async (friendRowId: string) => {
    setActionLoading(friendRowId);
    await cancelFriendRequest(friendRowId);
    setActionLoading(null);
    loadFriends();
  }, [loadFriends]);

  const handleRemoveFriend = useCallback(async (friendRowId: string) => {
    setActionLoading(friendRowId);
    await removeFriend(friendRowId);
    setActionLoading(null);
    loadFriends();
  }, [loadFriends]);

  const renderIncomingItem = useCallback(
    ({ item }: { item: FriendWithProfile }) => (
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.rowLeft}
          onPress={() => router.push(`/profile-view/${item.otherProfile.id}`)}
          activeOpacity={0.7}
        >
          <Avatar
            url={item.otherProfile.avatar_url}
            name={displayProfileName(item.otherProfile)}
            size={50}
            online={item.otherProfile.is_online}
          />
          <View style={styles.rowInfo}>
            <Text style={styles.rowName} numberOfLines={1}>
              {displayProfileName(item.otherProfile)}
            </Text>
            <Text style={styles.rowSubtext} numberOfLines={1}>
              Wants to be your friend
            </Text>
          </View>
        </TouchableOpacity>
        <View style={styles.rowActions}>
          <TouchableOpacity
            style={[styles.acceptBtn, actionLoading === item.id && styles.btnBusy]}
            onPress={() => handleAccept(item.id)}
            disabled={actionLoading === item.id}
            activeOpacity={0.8}
          >
            {actionLoading === item.id ? (
              <ActivityIndicator size="small" color={theme.text.onAccent} />
            ) : (
              <Check size={18} color={theme.text.onAccent} strokeWidth={2.4} />
            )}
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.rejectBtn, actionLoading === item.id && styles.btnBusy]}
            onPress={() => handleDecline(item.id)}
            disabled={actionLoading === item.id}
            activeOpacity={0.8}
          >
            <X size={18} color={theme.text.secondary} strokeWidth={2.4} />
          </TouchableOpacity>
        </View>
      </View>
    ),
    [actionLoading, handleAccept, handleDecline]
  );

  const renderSentItem = useCallback(
    ({ item }: { item: FriendWithProfile }) => (
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.rowLeft}
          onPress={() => router.push(`/profile-view/${item.otherProfile.id}`)}
          activeOpacity={0.7}
        >
          <Avatar
            url={item.otherProfile.avatar_url}
            name={displayProfileName(item.otherProfile)}
            size={50}
          />
          <View style={styles.rowInfo}>
            <Text style={styles.rowName} numberOfLines={1}>
              {displayProfileName(item.otherProfile)}
            </Text>
            <Text style={styles.rowSubtext} numberOfLines={1}>
              Request sent - pending
            </Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.rejectBtn, actionLoading === item.id && styles.btnBusy]}
          onPress={() => handleCancel(item.id)}
          disabled={actionLoading === item.id}
          activeOpacity={0.8}
        >
          {actionLoading === item.id ? (
            <ActivityIndicator size="small" color={theme.text.secondary} />
          ) : (
            <Text style={styles.cancelText}>Cancel</Text>
          )}
        </TouchableOpacity>
      </View>
    ),
    [actionLoading, handleCancel]
  );

  const renderFriendItem = useCallback(
    ({ item }: { item: FriendWithProfile }) => (
      <View style={styles.row}>
        <TouchableOpacity
          style={styles.rowLeft}
          onPress={() => router.push(`/profile-view/${item.otherProfile.id}`)}
          activeOpacity={0.7}
        >
          <Avatar
            url={item.otherProfile.avatar_url}
            name={displayProfileName(item.otherProfile)}
            size={50}
            online={item.otherProfile.is_online}
          />
          <View style={styles.rowInfo}>
            <Text style={styles.rowName} numberOfLines={1}>
              {displayProfileName(item.otherProfile)}
            </Text>
            <Text style={styles.rowSubtext} numberOfLines={1}>
              {item.otherProfile.is_online ? 'Online' : 'Offline'}
            </Text>
          </View>
        </TouchableOpacity>
        <View style={styles.rowActions}>
          <TouchableOpacity
            style={styles.messageBtn}
            onPress={() => {
              (async () => {
                const result = await getOrCreateConversation(item.otherProfile.id);
                if (result.conversationId) {
                  router.push(`/chat/${result.conversationId}`);
                }
              })();
            }}
            activeOpacity={0.8}
          >
            <MessageCircle size={18} color={theme.text.onAccent} strokeWidth={2.2} />
          </TouchableOpacity>
        </View>
      </View>
    ),
    [meId]
  );

  type FriendSection = { title: string; data: FriendWithProfile[]; type: 'incoming' | 'sent' | 'accepted' };
  const sections: FriendSection[] = ([
    { title: 'Friend Requests', data: incoming, type: 'incoming' },
    { title: 'Sent Requests', data: sent, type: 'sent' },
    { title: 'Friends', data: accepted, type: 'accepted' },
  ] as FriendSection[]).filter((s) => s.data.length > 0);

  const renderSectionItem = useCallback(
    ({ item, section }: { item: FriendWithProfile; section: FriendSection }) => {
      if (section.type === 'incoming') return renderIncomingItem({ item });
      if (section.type === 'sent') return renderSentItem({ item });
      return renderFriendItem({ item });
    },
    [renderIncomingItem, renderSentItem, renderFriendItem]
  );

  if (loading) {
    return (
      <View style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Friends</Text>
        </View>
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.accent.primary} />
        </View>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Friends</Text>
      </View>

      {sections.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyIcon}>
            <Users size={40} color={theme.text.tertiary} strokeWidth={1.6} />
          </View>
          <Text style={styles.emptyTitle}>No friends yet</Text>
          <Text style={styles.emptySubtitle}>
            Use the Search tab to find people and send friend requests.
          </Text>
          <TouchableOpacity
            style={styles.emptyButton}
            onPress={() => router.push('/(tabs)/search')}
            activeOpacity={0.85}
          >
            <UserPlus size={18} color={theme.text.onAccent} strokeWidth={2} />
            <Text style={styles.emptyButtonText}>Find people</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderSectionItem}
          renderSectionHeader={({ section: { title } }) => (
            <Text style={styles.sectionHeader}>{title}</Text>
          )}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent.primary} />}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
          stickySectionHeadersEnabled={false}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.bg.deepest,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 60,
    paddingBottom: 18,
    backgroundColor: theme.bg.deep,
    borderBottomWidth: 1,
    borderBottomColor: theme.border.subtle,
  },
  headerTitle: {
    fontFamily: 'Inter-Bold',
    fontSize: 30,
    color: theme.text.primary,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  sectionHeader: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 14,
    color: theme.text.tertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    paddingHorizontal: 12,
    paddingTop: 20,
    paddingBottom: 8,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rowInfo: {
    flex: 1,
    marginLeft: 14,
  },
  rowName: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 16,
    color: theme.text.primary,
    marginBottom: 2,
  },
  rowSubtext: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.text.tertiary,
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  acceptBtn: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.accent.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rejectBtn: {
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.bg.panel,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: theme.border.subtle,
  },
  messageBtn: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.accent.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    fontFamily: 'Inter-Medium',
    fontSize: 14,
    color: theme.text.secondary,
  },
  btnBusy: {
    opacity: 0.6,
  },
  separator: {
    height: 1,
    backgroundColor: theme.border.subtle,
    marginLeft: 76,
    marginVertical: 2,
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  emptyIcon: {
    width: 84,
    height: 84,
    borderRadius: 28,
    backgroundColor: theme.bg.panel,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 20,
    color: theme.text.primary,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.secondary,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 22,
  },
  emptyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.accent.primaryDim,
    paddingHorizontal: 22,
    height: 48,
    borderRadius: 14,
  },
  emptyButtonText: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 15,
    color: theme.text.onAccent,
    marginLeft: 8,
  },
});

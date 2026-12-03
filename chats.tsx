import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  ActivityIndicator,
} from 'react-native';
import { router } from 'expo-router';
import { MessageCircle, Search, CircleSlash } from 'lucide-react-native';
import { supabase, type Profile, type Conversation } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/Avatar';
import { formatRelativeTime, displayProfileName } from '@/lib/chat';

type ChatRow = {
  conversation: Conversation;
  otherUser: Profile;
  lastMessage: {
    content: string | null;
    image_url: string | null;
    created_at: string;
    sender_id: string;
  } | null;
};

export default function ChatsScreen() {
  const { profile } = useAuth();
  const [chats, setChats] = useState<ChatRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const meId = profile?.id;

  const loadChats = useCallback(async () => {
    if (!meId) return;
    const { data: parts, error } = await supabase
      .from('conversation_participants')
      .select('conversation_id')
      .eq('user_id', meId);

    if (error || !parts || parts.length === 0) {
      setChats([]);
      setLoading(false);
      setRefreshing(false);
      return;
    }

    const convIds = parts.map((p) => p.conversation_id);

    // Fetch all participants for these conversations
    const { data: allParts } = await supabase
      .from('conversation_participants')
      .select('conversation_id, user_id')
      .in('conversation_id', convIds);

    // Fetch profiles for the other participants
    const otherUserIds = Array.from(
      new Set((allParts || []).map((p) => p.user_id).filter((uid) => uid !== meId))
    );

    let otherProfiles: Profile[] = [];
    if (otherUserIds.length > 0) {
      const { data: profilesData } = await supabase
        .from('profiles')
        .select('*')
        .in('id', otherUserIds);
      otherProfiles = (profilesData as Profile[]) || [];
    }

    // Fetch last messages per conversation
    const rows: ChatRow[] = [];

    // Group participants by conversation
    const partsByConv = new Map<string, string[]>();
    for (const p of allParts || []) {
      const arr = partsByConv.get(p.conversation_id) || [];
      arr.push(p.user_id);
      partsByConv.set(p.conversation_id, arr);
    }

    for (const convId of convIds) {
      const uids = partsByConv.get(convId) || [];
      const otherUid = uids.find((u) => u !== meId);
      if (!otherUid) continue;
      const otherUser = otherProfiles.find((p) => p.id === otherUid);
      if (!otherUser) continue;

      const { data: lastMsg } = await supabase
        .from('messages')
        .select('content, image_url, created_at, sender_id')
        .eq('conversation_id', convId)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      rows.push({
        conversation: { id: convId, created_by: null, created_at: '' },
        otherUser,
        lastMessage: lastMsg
          ? {
              content: lastMsg.content,
              image_url: lastMsg.image_url,
              created_at: lastMsg.created_at,
              sender_id: lastMsg.sender_id,
            }
          : null,
      });
    }

    // Sort by last message time (most recent first), empty chats last
    rows.sort((a, b) => {
      const at = a.lastMessage?.created_at || '';
      const bt = b.lastMessage?.created_at || '';
      return bt.localeCompare(at);
    });

    setChats(rows);
    setLoading(false);
    setRefreshing(false);
  }, [meId]);

  useEffect(() => {
    loadChats();
  }, [loadChats]);

  // Real-time: listen for new messages across conversations the user is in
  useEffect(() => {
    if (!meId) return;
    const channel = supabase
      .channel('chats_list_changes')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages' },
        () => {
          loadChats();
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'conversation_participants' },
        () => {
          loadChats();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [meId, loadChats]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadChats();
  }, [loadChats]);

  const renderItem = useCallback(
    ({ item }: { item: ChatRow }) => {
      const lastText = item.lastMessage
        ? item.lastMessage.image_url
          ? 'Photo'
          : item.lastMessage.content || ''
        : 'No messages yet';
      const prefix =
        item.lastMessage && item.lastMessage.sender_id === meId ? 'You: ' : '';
      return (
        <TouchableOpacity
          style={styles.chatRow}
          onPress={() => router.push(`/chat/${item.conversation.id}`)}
          activeOpacity={0.7}
        >
          <Avatar
            url={item.otherUser.avatar_url}
            name={displayProfileName(item.otherUser)}
            size={56}
            online={item.otherUser.is_online}
          />
          <View style={styles.chatInfo}>
            <View style={styles.chatTop}>
              <Text style={styles.chatName} numberOfLines={1}>
                {displayProfileName(item.otherUser)}
              </Text>
              {item.lastMessage && (
                <Text style={styles.chatTime}>{formatRelativeTime(item.lastMessage.created_at)}</Text>
              )}
            </View>
            <Text style={styles.chatPreview} numberOfLines={1}>
              {prefix}{lastText}
            </Text>
          </View>
        </TouchableOpacity>
      );
    },
    [meId]
  );

  const emptyState = useMemo(
    () => (
      <View style={styles.empty}>
        <View style={styles.emptyIcon}>
          <CircleSlash size={40} color={theme.text.tertiary} strokeWidth={1.6} />
        </View>
        <Text style={styles.emptyTitle}>No conversations yet</Text>
        <Text style={styles.emptySubtitle}>
          Use the Search tab to find people and start chatting.
        </Text>
        <TouchableOpacity
          style={styles.emptyButton}
          onPress={() => router.push('/(tabs)/search')}
          activeOpacity={0.85}
        >
          <Search size={18} color={theme.text.onAccent} strokeWidth={2} />
          <Text style={styles.emptyButtonText}>Find people</Text>
        </TouchableOpacity>
      </View>
    ),
    []
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Chats</Text>
        <TouchableOpacity
          style={styles.headerSearch}
          onPress={() => router.push('/(tabs)/search')}
          hitSlop={12}
        >
          <Search size={22} color={theme.text.secondary} strokeWidth={2} />
        </TouchableOpacity>
      </View>

      {loading ? (
        <View style={styles.loadingWrap}>
          <ActivityIndicator size="large" color={theme.accent.primary} />
        </View>
      ) : chats.length === 0 ? (
        emptyState
      ) : (
        <FlatList
          data={chats}
          keyExtractor={(item) => item.conversation.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={theme.accent.primary} />}
          ItemSeparatorComponent={() => <View style={styles.separator} />}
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
    justifyContent: 'space-between',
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
  headerSearch: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: theme.bg.panel,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: theme.border.subtle,
  },
  list: {
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  chatRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 16,
  },
  chatInfo: {
    flex: 1,
    marginLeft: 14,
  },
  chatTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  chatName: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 17,
    color: theme.text.primary,
    flex: 1,
    marginRight: 8,
  },
  chatTime: {
    fontFamily: 'Inter-Regular',
    fontSize: 13,
    color: theme.text.tertiary,
  },
  chatPreview: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.text.secondary,
  },
  separator: {
    height: 1,
    backgroundColor: theme.border.subtle,
    marginLeft: 82,
    marginVertical: 2,
  },
  loadingWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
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

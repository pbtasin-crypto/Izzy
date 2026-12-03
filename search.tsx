import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
  Keyboard,
} from 'react-native';
import { router } from 'expo-router';
import { Search as SearchIcon, X, UserPlus, Check, Clock, MessageCircle } from 'lucide-react-native';
import { supabase, type Profile, type FriendshipStatus } from '@/lib/supabase';
import { theme } from '@/lib/theme';
import { useAuth } from '@/context/AuthContext';
import { Avatar } from '@/components/Avatar';
import {
  sendFriendRequest,
  getFriendshipStatus,
  displayProfileName,
} from '@/lib/chat';

type SearchResult = Profile & { friendship: FriendshipStatus };

export default function SearchScreen() {
  const { profile } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const meId = profile?.id;

  const fetchFriendships = useCallback(
    async (users: Profile[]): Promise<SearchResult[]> => {
      if (users.length === 0) return [];
      const enriched: SearchResult[] = [];
      for (const u of users) {
        const status = await getFriendshipStatus(u.id);
        enriched.push({ ...u, friendship: status });
      }
      return enriched;
    },
    []
  );

  const runSearch = useCallback(
    async (q: string) => {
      const trimmed = q.trim();
      if (!trimmed) {
        setResults([]);
        setSearched(false);
        return;
      }
      setLoading(true);
      setSearched(true);
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .or(`username.ilike.%${trimmed}%,full_name.ilike.%${trimmed}%`)
        .neq('id', meId || '')
        .limit(25);
      setLoading(false);
      if (error) {
        setResults([]);
        return;
      }
      const profiles = (data as Profile[]) || [];
      const enriched = await fetchFriendships(profiles);
      setResults(enriched);
    },
    [meId, fetchFriendships]
  );

  const handleChange = useCallback(
    (text: string) => {
      setQuery(text);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      if (text.trim().length === 0) {
        setResults([]);
        setSearched(false);
        return;
      }
      debounceRef.current = setTimeout(() => runSearch(text), 300);
    },
    [runSearch]
  );

  const handleSendRequest = useCallback(
    async (user: Profile) => {
      setActionLoading(user.id);
      const result = await sendFriendRequest(user.id);
      setActionLoading(null);
      if (result.success) {
        setResults((prev) =>
          prev.map((r) => (r.id === user.id ? { ...r, friendship: 'pending_sent' } : r))
        );
      }
    },
    []
  );

  const handleViewProfile = useCallback((user: Profile) => {
    Keyboard.dismiss();
    router.push(`/profile-view/${user.id}`);
  }, []);

  const renderItem = useCallback(
    ({ item }: { item: SearchResult }) => {
      const isFriend = item.friendship === 'accepted';
      const isPendingSent = item.friendship === 'pending_sent';
      const isPendingReceived = item.friendship === 'pending_received';

      return (
        <View style={styles.row}>
          <TouchableOpacity
            style={styles.rowLeft}
            onPress={() => handleViewProfile(item)}
            activeOpacity={0.7}
          >
            <Avatar
              url={item.avatar_url}
              name={displayProfileName(item)}
              size={50}
              online={item.is_online}
            />
            <View style={styles.rowInfo}>
              <Text style={styles.rowName} numberOfLines={1}>
                {displayProfileName(item)}
              </Text>
              <Text style={styles.rowUsername} numberOfLines={1}>
                @{item.username}
              </Text>
            </View>
          </TouchableOpacity>

          {isFriend ? (
            <TouchableOpacity
              style={styles.messageBtn}
              onPress={() => handleViewProfile(item)}
              activeOpacity={0.8}
            >
              <MessageCircle size={18} color={theme.text.onAccent} strokeWidth={2.2} />
            </TouchableOpacity>
          ) : isPendingSent ? (
            <View style={styles.pendingBtn}>
              <Clock size={16} color={theme.text.tertiary} strokeWidth={2} />
              <Text style={styles.pendingText}>Pending</Text>
            </View>
          ) : isPendingReceived ? (
            <View style={styles.pendingBtn}>
              <Text style={styles.pendingText}>Wants to connect</Text>
            </View>
          ) : (
            <TouchableOpacity
              style={[styles.addButton, actionLoading === item.id && styles.btnBusy]}
              onPress={() => handleSendRequest(item)}
              disabled={actionLoading === item.id}
              activeOpacity={0.8}
            >
              {actionLoading === item.id ? (
                <ActivityIndicator size="small" color={theme.text.onAccent} />
              ) : (
                <UserPlus size={18} color={theme.text.onAccent} strokeWidth={2.2} />
              )}
            </TouchableOpacity>
          )}
        </View>
      );
    },
    [actionLoading, handleSendRequest, handleViewProfile]
  );

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Search</Text>
      </View>

      <View style={styles.searchWrap}>
        <SearchIcon size={20} color={theme.text.tertiary} strokeWidth={2} />
        <TextInput
          style={styles.input}
          placeholder="Search by name or username"
          placeholderTextColor={theme.text.tertiary}
          value={query}
          onChangeText={handleChange}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => runSearch(query)}
        />
        {query.length > 0 && (
          <TouchableOpacity
            onPress={() => {
              setQuery('');
              setResults([]);
              setSearched(false);
            }}
            hitSlop={8}
          >
            <X size={18} color={theme.text.tertiary} strokeWidth={2} />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator size="large" color={theme.accent.primary} />
        </View>
      ) : results.length > 0 ? (
        <FlatList
          data={results}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={styles.separator} />}
        />
      ) : searched ? (
        <View style={styles.centerWrap}>
          <Text style={styles.emptyTitle}>No users found</Text>
          <Text style={styles.emptySubtitle}>Try a different name or username.</Text>
        </View>
      ) : (
        <View style={styles.centerWrap}>
          <View style={styles.emptyIcon}>
            <SearchIcon size={36} color={theme.text.tertiary} strokeWidth={1.6} />
          </View>
          <Text style={styles.emptyTitle}>Find people to connect with</Text>
          <Text style={styles.emptySubtitle}>
            Search by name or username to send a friend request.
          </Text>
        </View>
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
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 16,
    paddingHorizontal: 16,
    height: 52,
    backgroundColor: theme.bg.input,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: theme.border.subtle,
  },
  input: {
    flex: 1,
    fontFamily: 'Inter-Regular',
    fontSize: 16,
    color: theme.text.primary,
    marginLeft: 12,
    padding: 0,
  },
  list: {
    paddingHorizontal: 16,
    paddingBottom: 20,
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
  rowUsername: {
    fontFamily: 'Inter-Regular',
    fontSize: 14,
    color: theme.text.tertiary,
  },
  addButton: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.accent.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  messageBtn: {
    width: 42,
    height: 42,
    borderRadius: 13,
    backgroundColor: theme.accent.primaryDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pendingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 42,
    paddingHorizontal: 14,
    borderRadius: 13,
    backgroundColor: theme.bg.panel,
    borderWidth: 1,
    borderColor: theme.border.subtle,
  },
  pendingText: {
    fontFamily: 'Inter-Medium',
    fontSize: 13,
    color: theme.text.tertiary,
    marginLeft: 6,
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
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 26,
    backgroundColor: theme.bg.panel,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  emptyTitle: {
    fontFamily: 'Inter-SemiBold',
    fontSize: 19,
    color: theme.text.primary,
    marginBottom: 8,
  },
  emptySubtitle: {
    fontFamily: 'Inter-Regular',
    fontSize: 15,
    color: theme.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
  },
});

import { supabase } from '@/lib/supabase';
import type { Profile, FriendshipStatus } from '@/lib/supabase';

/**
 * Send a friend request from the current user to another user.
 * Prevents duplicates via the unique constraint on (requester_id, addressee_id).
 * Returns true on success, false on failure or duplicate.
 */
export async function sendFriendRequest(otherUserId: string): Promise<{ success: boolean; error?: string }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const meId = user?.id;
  if (!meId || meId === otherUserId) return { success: false, error: 'Invalid request.' };

  const { error } = await supabase.from('friends').insert({
    requester_id: meId,
    addressee_id: otherUserId,
    status: 'pending',
  });

  if (error) {
    if (error.code === '23505') {
      return { success: false, error: 'A friend request already exists between you and this user.' };
    }
    return { success: false, error: error.message };
  }
  return { success: true };
}

/**
 * Accept a friend request. Calls the SECURITY DEFINER function that
 * atomically sets status to accepted and creates a conversation.
 * Returns the conversation id on success.
 */
export async function acceptFriendRequest(friendRowId: string): Promise<{ conversationId?: string; error?: string }> {
  const { data, error } = await supabase.rpc('accept_friend_request', { p_friend_row_id: friendRowId });
  if (error) {
    return { error: error.message };
  }
  return { conversationId: data as string };
}

/**
 * Decline (reject) a friend request by setting status to 'declined'.
 */
export async function declineFriendRequest(friendRowId: string): Promise<{ success: boolean; error?: string }> {
  const { error } = await supabase
    .from('friends')
    .update({ status: 'declined', updated_at: new Date().toISOString() })
    .eq('id', friendRowId);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

/**
 * Cancel a sent friend request (delete the row).
 */
export async function cancelFriendRequest(friendRowId: string): Promise<{ success: boolean; error?: string }> {
  const { error } = await supabase.from('friends').delete().eq('id', friendRowId);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

/**
 * Remove an accepted friend (delete the row).
 */
export async function removeFriend(friendRowId: string): Promise<{ success: boolean; error?: string }> {
  const { error } = await supabase.from('friends').delete().eq('id', friendRowId);
  if (error) return { success: false, error: error.message };
  return { success: true };
}

/**
 * Get the friendship status between the current user and another user.
 */
export async function getFriendshipStatus(otherUserId: string): Promise<FriendshipStatus> {
  const { data, error } = await supabase.rpc('get_friendship_status', { p_other_user_id: otherUserId });
  if (error || !data) return 'none';
  return data as FriendshipStatus;
}

/**
 * Find an existing 1:1 conversation between the current user and another user,
 * or create a new one. Uses the get_or_create_conversation database function,
 * which verifies friendship and handles lookup/creation atomically server-side.
 */
export async function getOrCreateConversation(
  otherUserId: string
): Promise<{ conversationId?: string; error?: string }> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const meId = user?.id;
  if (!meId) return { error: 'You need to sign in first.' };
  if (meId === otherUserId) return { error: 'You cannot message yourself.' };

  const { data, error } = await supabase.rpc('get_or_create_conversation', {
    p_other_user_id: otherUserId,
  });

  if (error) {
    const msg = error.message.includes('accepted friends')
      ? 'You can only message accepted friends.'
      : error.message.includes('Not authenticated')
        ? 'Your session has expired. Please sign in again.'
        : 'Could not open conversation. Please try again.';
    return { error: msg };
  }
  if (!data) return { error: 'Could not open conversation. Please try again.' };
  return { conversationId: data as string };
}

/**
 * Returns the "other" participant profile for a conversation, relative to the current user.
 */
export function otherParticipant(profiles: Profile[], meId: string): Profile | undefined {
  return profiles.find((p) => p.id !== meId);
}

export function formatTime(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

export function formatRelativeTime(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const diffMs = now.getTime() - d.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d`;
  return d.toLocaleDateString([], { month: 'short', day: 'numeric' });
}

export function formatDaySeparator(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const that = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const diffDay = Math.round((today.getTime() - that.getTime()) / 86400000);
  if (diffDay === 0) return 'Today';
  if (diffDay === 1) return 'Yesterday';
  if (diffDay < 7) return d.toLocaleDateString([], { weekday: 'long' });
  return d.toLocaleDateString([], { month: 'long', day: 'numeric', year: 'numeric' });
}

export function displayProfileName(p: { full_name: string | null; username: string }): string {
  return p.full_name?.trim() || p.username;
}

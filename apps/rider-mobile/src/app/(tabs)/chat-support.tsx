/**
 * (tabs)/chat-support.tsx — R-023 Chat with Support.
 *
 * A ticket-backed conversation with support. Lists the rider's tickets; opening
 * one shows the message thread as chat bubbles (admin = blue/left, rider =
 * gray/right) with an input + quick-reply chips. Quick replies create a ticket
 * when none is open, or post a reply to the open ticket.
 *
 * Endpoints (relative to /api/v1):
 *   GET  /support/tickets            — my tickets
 *   GET  /support/tickets/:id        — ticket + messages (asc)
 *   POST /support/tickets            — create { subject, description, category, priority }
 *   POST /support/tickets/:id/reply  — reply { content }
 */

import { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { apiRequest } from '../../lib/api-client';

// ---------------------------------------------------------------------------
// Backend shapes
// ---------------------------------------------------------------------------

interface TicketMessage {
  id: string;
  senderRole: 'user' | 'admin';
  content: string;
  createdAt: string;
}

interface Ticket {
  id: string;
  subject: string;
  description: string;
  category: string;
  priority: string;
  status: string;
  createdAt: string;
  messages?: TicketMessage[];
}

type Category = 'TRIP_ISSUE' | 'PAYMENT' | 'ACCOUNT' | 'VEHICLE' | 'OTHER';

const QUICK_REPLIES: { label: string; category: Category; urgent: boolean }[] = [
  { label: 'Need urgent help', category: 'OTHER', urgent: true },
  { label: 'Billing question', category: 'PAYMENT', urgent: false },
  { label: "Trip didn't start", category: 'TRIP_ISSUE', urgent: false },
];

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function statusColor(status: string): string {
  if (status === 'resolved' || status === 'closed') return '#0E9F7B';
  if (status === 'in_progress') return '#FB2576';
  return '#FFB020';
}

// ---------------------------------------------------------------------------
// Screen
// ---------------------------------------------------------------------------

export default function ChatSupportScreen() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [active, setActive] = useState<Ticket | null>(null);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadTickets = useCallback(async () => {
    setLoadingList(true);
    const res = await apiRequest<{ tickets: Ticket[] }>('/support/tickets');
    if (res.ok) setTickets(res.data.tickets ?? []);
    setLoadingList(false);
  }, []);

  useEffect(() => {
    void loadTickets();
  }, [loadTickets]);

  const openTicket = useCallback(async (id: string) => {
    setLoadingThread(true);
    setError(null);
    const res = await apiRequest<{ ticket: Ticket }>(`/support/tickets/${id}`);
    if (res.ok) setActive(res.data.ticket);
    else setError(res.error ?? 'Could not open conversation');
    setLoadingThread(false);
  }, []);

  const sendReply = useCallback(
    async (ticketId: string, content: string) => {
      setSending(true);
      setError(null);
      const res = await apiRequest<{ message: TicketMessage }>(`/support/tickets/${ticketId}/reply`, {
        method: 'POST',
        body: { content },
      });
      if (res.ok) {
        setActive((prev) =>
          prev ? { ...prev, messages: [...(prev.messages ?? []), res.data.message] } : prev,
        );
        setDraft('');
      } else {
        setError(res.error ?? 'Failed to send message');
      }
      setSending(false);
    },
    [],
  );

  const createTicket = useCallback(
    async (
      subject: string,
      description: string,
      category: Category,
      priority: 'medium' | 'urgent',
      firstMessage?: string,
    ) => {
      setSending(true);
      setError(null);
      const res = await apiRequest<{ ticket: Ticket }>('/support/tickets', {
        method: 'POST',
        body: { subject, description, category, priority },
      });
      if (res.ok) {
        const id = res.data.ticket.id;
        // Post the rider's opening message so the conversation isn't empty.
        if (firstMessage !== undefined && firstMessage.trim().length > 0) {
          await apiRequest(`/support/tickets/${id}/reply`, {
            method: 'POST',
            body: { content: firstMessage },
          });
        }
        await loadTickets();
        await openTicket(id);
      } else {
        setError(res.error ?? 'Failed to start conversation');
      }
      setSending(false);
    },
    [loadTickets, openTicket],
  );

  const onQuickReply = (qr: (typeof QUICK_REPLIES)[number]) => {
    if (active) {
      void sendReply(active.id, qr.label);
    } else {
      void createTicket(qr.label, `${qr.label} — please assist.`, qr.category, qr.urgent ? 'urgent' : 'medium', qr.label);
    }
  };

  const onSend = () => {
    const content = draft.trim();
    if (content.length === 0) return;
    if (active) {
      void sendReply(active.id, content);
    } else {
      const subject = content.length > 60 ? `${content.slice(0, 60)}…` : content;
      void createTicket(subject, content, 'OTHER', 'medium', content);
    }
  };

  // -------------------------------------------------------------------------
  // Conversation view
  // -------------------------------------------------------------------------
  if (active !== null) {
    const messages = active.messages ?? [];
    return (
      <KeyboardAvoidingView
        className="flex-1 bg-surface-background"
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View className="flex-row items-center px-lg pt-14 pb-md border-b border-border bg-surface-card">
          <TouchableOpacity onPress={() => setActive(null)} style={{ marginRight: 12 }}>
            <Ionicons name="arrow-back" size={22} color="#17121C" />
          </TouchableOpacity>
          <View className="flex-1">
            <Text className="text-heading3 text-text-primary" numberOfLines={1}>
              {active.subject}
            </Text>
            <Text className="text-caption text-text-tertiary mt-xs">Support · {active.status.replace(/_/g, ' ')}</Text>
          </View>
        </View>

        {/* Thread */}
        <ScrollView
          className="flex-1"
          contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 }}
        >
          {loadingThread ? (
            <View className="items-center py-xl">
              <ActivityIndicator size="large" color="#FB2576" />
            </View>
          ) : (
            messages.map((m) => {
              const isAdmin = m.senderRole === 'admin';
              return (
                <View
                  key={m.id}
                  className={`mb-sm ${isAdmin ? 'items-start' : 'items-end'}`}
                >
                  <View
                    className={`rounded-xl px-md py-sm max-w-[80%] ${
                      isAdmin ? 'bg-brand-primary' : 'bg-surface-input'
                    }`}
                  >
                    <Text className={`text-body ${isAdmin ? 'text-text-inverse' : 'text-text-primary'}`}>
                      {m.content}
                    </Text>
                  </View>
                  <Text className="text-caption text-text-tertiary mt-xs">{fmtTime(m.createdAt)}</Text>
                </View>
              );
            })
          )}
          {error !== null && (
            <Text className="text-bodySmall text-brand-danger text-center mt-sm">{error}</Text>
          )}
        </ScrollView>

        {/* Composer + quick replies */}
        <View className="px-lg pt-sm pb-lg border-t border-border bg-surface-card">
          <View className="flex-row items-center bg-surface-input rounded-full pl-md pr-xs py-xs mb-sm">
            <TextInput
              className="flex-1 text-body text-text-primary"
              placeholder="Type a message"
              placeholderTextColor="#8C8294"
              value={draft}
              onChangeText={setDraft}
              multiline
            />
            <TouchableOpacity style={{ paddingHorizontal: 8 }} onPress={() => setError('Attachments are not supported yet (text only)')}>
              <Ionicons name="attach-outline" size={22} color="#8C8294" />
            </TouchableOpacity>
            <TouchableOpacity
              className="w-9 h-9 rounded-full items-center justify-center bg-brand-primary"
              onPress={onSend}
              disabled={sending}
            >
              {sending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Ionicons name="send" size={16} color="#FFFFFF" />
              )}
            </TouchableOpacity>
          </View>
          <View className="flex-row flex-wrap">
            {QUICK_REPLIES.map((qr) => (
              <TouchableOpacity
                key={qr.label}
                className={`px-md py-sm rounded-full mr-sm mb-sm ${
                  qr.urgent ? 'bg-brand-primary' : 'bg-surface-elevated border border-border'
                }`}
                onPress={() => onQuickReply(qr)}
                disabled={sending}
              >
                <Text className={`text-bodySmall ${qr.urgent ? 'text-text-inverse' : 'text-text-secondary'}`}>
                  {qr.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </KeyboardAvoidingView>
    );
  }

  // -------------------------------------------------------------------------
  // Ticket list view
  // -------------------------------------------------------------------------
  return (
    <View className="flex-1 bg-surface-background px-lg pt-14">
      <Text className="text-heading2 text-text-primary mb-xs">Chat with Support</Text>
      <Text className="text-caption text-text-tertiary mb-md">
        Start a conversation or pick up an existing one.
      </Text>

      {error !== null && (
        <Text className="text-bodySmall text-brand-danger text-center mb-md">{error}</Text>
      )}

      {loadingList ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#FB2576" />
        </View>
      ) : tickets.length === 0 ? (
        <View className="flex-1 items-center justify-center px-lg">
          <Ionicons name="chatbubbles-outline" size={48} color="#8C8294" />
          <Text className="text-body text-text-tertiary mt-md text-center">
            No conversations yet{'\n'}Use a quick reply below to start one
          </Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={{ paddingBottom: 120 }}>
          {tickets.map((t) => (
            <TouchableOpacity
              key={t.id}
              className="bg-surface-card rounded-lg p-md mb-sm border border-border"
              activeOpacity={0.8}
              onPress={() => void openTicket(t.id)}
            >
              <View className="flex-row items-center justify-between mb-xs">
                <Text className="text-body text-text-primary flex-1 pr-sm" numberOfLines={1}>
                  {t.subject}
                </Text>
                <View className="rounded-full px-sm py-xs" style={{ backgroundColor: `${statusColor(t.status)}1A` }}>
                  <Text className="text-caption" style={{ color: statusColor(t.status) }}>
                    {t.status.replace(/_/g, ' ')}
                  </Text>
                </View>
              </View>
              <Text className="text-caption text-text-tertiary">{fmtTime(t.createdAt)}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      )}

      {/* Quick replies to start a conversation */}
      <View className="flex-row flex-wrap py-md">
        {QUICK_REPLIES.map((qr) => (
          <TouchableOpacity
            key={qr.label}
            className={`px-md py-sm rounded-full mr-sm mb-sm ${
              qr.urgent ? 'bg-brand-primary' : 'bg-surface-elevated border border-border'
            }`}
            onPress={() => onQuickReply(qr)}
            disabled={sending}
          >
            <Text className={`text-bodySmall ${qr.urgent ? 'text-text-inverse' : 'text-text-secondary'}`}>
              {qr.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );
}

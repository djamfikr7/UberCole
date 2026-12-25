/**
 * (tabs)/trip-chat.tsx — In-trip Chat + Voice Call + AI Assist + SOS (Rider).
 *
 * Single hub for rider↔driver communication during a trip (P02/P06):
 *  - Messages: GET/POST /messages/conversation/:tripId (4s polling; the
 *    socket bridge is a V1 enhancement).
 *  - Voice calls: POST /calls → answer/end state machine, polled via
 *    GET /calls/history (matched by tripId).
 *  - AI assistance: POST /chat/assist — trip summary, conflict detection and
 *    localized suggested replies; taps insert the suggestion into the input.
 *  - SOS: POST /sos with the trip coordinates (backend notifies dispatcher).
 *
 * Fully localized (AR/EN/FR) via @ubercole/shared i18n.
 */

import { useCallback, useEffect, useRef, useState } from 'react';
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
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { io, type Socket } from 'socket.io-client';
import { useI18n } from '@ubercole/shared';
import { apiRequest, getValidAccessToken } from '../../lib/api-client';
import { getCurrentPositionAsync } from '../../lib/use-current-location';
import { useTripStore } from '../../store/trip-store';
import { startVoiceRecording, stopVoiceRecordingAndUpload } from '../../lib/voice-recorder';

// ─── Backend shapes ──────────────────────────────────────────
interface ChatMessage {
  id: string;
  senderId: string;
  content: string;
  type: string;
  createdAt: string;
}

interface CallRecord {
  id: string;
  tripId: string | null;
  status: string;
  startedAt: string;
  endedAt?: string | null;
  durationSec?: number | null;
  direction?: string;
}

interface AssistResult {
  summary: { status: string; route: string; fareEstimate: number; messageCount: number };
  conflictDetected: boolean;
  conflictKeywords: string[];
  guidance: string;
  suggestions: Record<string, string[]>;
  escalation: { recommended: string; message: string } | null;
}

type CallPhase = 'IDLE' | 'RINGING' | 'ACTIVE' | 'ENDED';

const POLL_MS = 4000;
const CALL_POLL_MS = 2500;
const SOCKET_URL = process.env.EXPO_PUBLIC_SOCKET_URL || 'http://localhost:3002';

export default function TripChatScreen() {
  const { tripId: paramTripId } = useLocalSearchParams<{ tripId?: string }>();
  const router = useRouter();
  const currentTrip = useTripStore((s) => s.currentTrip);
  const { t, locale, formatCurrency, formatTime } = useI18n();

  const tripId = paramTripId ?? currentTrip?.tripId ?? null;
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [counterpart, setCounterpart] = useState<{ userId: string; fullName: string; phone?: string | null } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Voice call state
  const [call, setCall] = useState<CallRecord | null>(null);
  const [callPhase, setCallPhase] = useState<CallPhase>('IDLE');
  const [callBusy, setCallBusy] = useState(false);

  // Mic capture (r4) — voice note during an active call
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);

  // AI assist panel
  const [assistOpen, setAssistOpen] = useState(false);
  const [assist, setAssist] = useState<AssistResult | null>(null);
  const [assistBusy, setAssistBusy] = useState(false);

  const scrollRef = useRef<ScrollView>(null);

  // ── Load trip + counterpart ────────────────────────────────
  useEffect(() => {
    if (!tripId) {
      setLoading(false);
      setError('No active trip');
      return;
    }
    let cancelled = false;
    (async () => {
      const res = await apiRequest<{ trip: { rider: { id: string; fullName: string; phone?: string | null }; driver?: { user?: { id: string; fullName: string; phone?: string | null } } | null } }>(`/trips/${tripId}`);
      if (cancelled) return;
      if (res.ok && res.data.trip) {
        const trip = res.data.trip;
        // The caller is whichever party we are; trip.rider.id is a userId,
        // trip.driver.user.id is the driver's userId.
        const riderUserId = trip.rider?.id;
        const driverUserId = trip.driver?.user?.id ?? null;
        // We can't know "who am I" from this response alone — resolve via /auth/me later.
        // Heuristic: pick the counterpart using the unread/profile trick is not
        // possible; instead we store both and choose at call time.
        setCounterpart(
          driverUserId
            ? { userId: driverUserId, fullName: trip.driver?.user?.fullName ?? '', phone: trip.driver?.user?.phone ?? null }
            : null,
        );
        setMyUserId(riderUserId);
      } else {
        setError(res.error ?? 'Failed to load trip');
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  // Resolve the rider's own userId from /auth/me so the rider can call the driver.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await apiRequest<{ user: { id: string } }>('/auth/me');
      if (!cancelled && res.ok && res.data.user?.id) setMyUserId(res.data.user.id);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // ── Load messages (poll) ───────────────────────────────────
  const loadMessages = useCallback(async () => {
    if (!tripId) return;
    try {
      const res = await apiRequest<{ messages: ChatMessage[] }>(`/messages/conversation/${tripId}`);
      if (res.ok && Array.isArray(res.data.messages)) {
        setMessages(res.data.messages);
        setError(null);
      } else if (!res.ok && res.status !== 404) {
        setError(res.error ?? 'Failed to load messages');
      }
    } catch {
      // Transient offline error — next poll retries.
    }
  }, [tripId]);

  useEffect(() => {
    void loadMessages();
    const timer = setInterval(() => void loadMessages(), POLL_MS);
    return () => clearInterval(timer);
  }, [loadMessages]);

  // G6: realtime bridge — join the trip room, ingest socket messages instantly
  // (polling above stays as the offline/fallback sync path)
  useEffect(() => {
    if (!tripId) return;
    let socket: Socket | null = null;
    let cancelled = false;
    (async () => {
      socket = io(SOCKET_URL, {
        transports: ['websocket'],
        // Refresh the JWT on every (re)connect; a static token expires after 15m.
        auth: (cb) => {
          void getValidAccessToken().then((t) => cb({ token: t }));
        },
      });
      socket.on('connect', () => socket?.emit('trip:join', tripId));
      socket.on('reconnect', () => socket?.emit('trip:join', tripId));
      socket.on('message:new', (msg: ChatMessage) => {
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
      });
    })();
    return () => {
      cancelled = true;
      socket?.disconnect();
    };
  }, [tripId]);

  // ── Call state (poll while active) ─────────────────────────
  const loadCall = useCallback(async () => {
    if (!tripId) return;
    const res = await apiRequest<{ calls: CallRecord[] }>('/calls/history');
    if (!res.ok) return;
    const mine = res.data.calls?.find((c) => c.tripId === tripId) ?? null;
    setCall(mine);
    if (!mine) {
      setCallPhase('IDLE');
      return;
    }
    if (mine.status === 'RINGING') setCallPhase('RINGING');
    else if (mine.status === 'ACTIVE') setCallPhase('ACTIVE');
    else setCallPhase('ENDED');
  }, [tripId]);

  useEffect(() => {
    void loadCall();
    const timer = setInterval(() => void loadCall(), CALL_POLL_MS);
    return () => clearInterval(timer);
  }, [loadCall]);

  // ── Actions ────────────────────────────────────────────────
  const sendMessage = async () => {
    const content = draft.trim();
    if (!content || !tripId || sending) return;
    setSending(true);
    try {
      const res = await apiRequest(`/messages/conversation/${tripId}/send`, {
        method: 'POST',
        body: { content, type: 'text' },
      });
      if (res.ok) {
        setDraft('');
        void loadMessages();
      } else {
        setError(res.error ?? 'Failed to send');
      }
    } catch {
      setError('Failed to send. Check your connection.');
    } finally {
      setSending(false);
    }
  };

  const initiateCall = async () => {
    if (!tripId || !counterpart || callBusy) return;
    setCallBusy(true);
    try {
      const res = await apiRequest<{ call: CallRecord }>('/calls', {
        method: 'POST',
        body: { tripId, calleeId: counterpart.userId },
      });
      if (res.ok) {
        setCall(res.data.call);
        setCallPhase('RINGING');
        setError(null);
      } else {
        setError(res.error ?? 'Call failed');
      }
    } catch {
      setError('Call failed. Check your connection.');
    } finally {
      setCallBusy(false);
    }
  };

  const answerCall = async () => {
    if (!call || callBusy) return;
    setCallBusy(true);
    try {
      const res = await apiRequest<{ call: CallRecord }>(`/calls/${call.id}/answer`, { method: 'POST' });
      if (res.ok) {
        setCall(res.data.call);
        setCallPhase('ACTIVE');
      } else {
        setError(res.error ?? 'Could not answer the call');
      }
    } catch {
      setError('Could not answer the call. Check your connection.');
    } finally {
      setCallBusy(false);
    }
  };

  const toggleRecording = async () => {
    if (!call || callPhase !== 'ACTIVE') return;
    setVoiceMsg(null);
    if (!recordingVoice) {
      const started = await startVoiceRecording();
      if (started) setRecordingVoice(true);
      else setVoiceMsg('Mic unavailable');
    } else {
      setRecordingVoice(false);
      const res = await stopVoiceRecordingAndUpload(call.id);
      setVoiceMsg(res.ok ? t('call.saved') : res.error ?? 'Upload failed');
      if (res.ok) void loadCall(); // refresh hasRecording badge
    }
  };

  const endCall = async () => {
    if (!call || callBusy) return;
    setCallBusy(true);
    try {
      const res = await apiRequest<{ call: CallRecord }>(`/calls/${call.id}/end`, { method: 'POST' });
      if (res.ok) {
        setCall(res.data.call);
        setCallPhase('ENDED');
      } else {
        setError(res.error ?? 'Could not end the call');
      }
    } catch {
      setError('Could not end the call. Check your connection.');
    } finally {
      setCallBusy(false);
    }
  };

  const runAssist = async () => {
    if (!tripId || assistBusy) return;
    setAssistBusy(true);
    const recent = messages.slice(-20).map((m) => ({
      role: m.senderId === myUserId ? 'rider' : 'driver',
      text: m.content,
    }));
    try {
      const res = await apiRequest<AssistResult>('/chat/assist', {
        method: 'POST',
        body: { tripId, messages: recent },
      });
      if (res.ok) {
        setAssist(res.data);
        setAssistOpen(true);
      } else {
        setError(res.error ?? 'AI assist unavailable');
      }
    } catch {
      setError('AI assist unavailable. Check your connection.');
    } finally {
      setAssistBusy(false);
    }
  };

  const triggerSos = async () => {
    if (!tripId) return;
    // F10: report the rider's live GPS fix — never the pickup pin, never a
    // fabricated coordinate. Without a real fix the SOS is refused with a
    // visible error so the rider can dial emergency services directly.
    const fix = await getCurrentPositionAsync();
    const lat = fix?.latitude;
    const lng = fix?.longitude;
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      setError('Position indisponible — impossible d\'envoyer le SOS sans votre position.');
      return;
    }
    try {
      const res = await apiRequest('/sos', {
        method: 'POST',
        body: { lat, lng, type: 'SOS', tripId, note: 'SOS from rider chat' },
      });
      if (res.ok) {
        setError(null);
        router.push('/(tabs)/safety');
      } else {
        setError(res.error ?? 'SOS failed');
      }
    } catch {
      setError('SOS failed. Check your connection and dial emergency services.');
    }
  };

  const suggestions = assist?.suggestions[locale] ?? assist?.suggestions.en ?? [];

  return (
    <KeyboardAvoidingView
      className="flex-1 bg-surface-background"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={{ paddingTop: 52 }}
    >
      {/* Header */}
      <View className="flex-row items-center px-md py-sm border-b border-border bg-surface-card">
        <TouchableOpacity onPress={() => router.back()} className="mr-sm p-xs">
          <Ionicons name="arrow-back" size={22} color="#17121C" />
        </TouchableOpacity>
        <View className="flex-1">
          <Text className="text-heading3 text-text-primary">{t('chat.title')}</Text>
          <Text className="text-caption text-text-tertiary">
            {counterpart?.fullName ?? t('trip.tracking')} · {formatTime(new Date().toISOString())}
          </Text>
        </View>
        <TouchableOpacity onPress={runAssist} className="p-sm" disabled={assistBusy}>
          <Ionicons name="sparkles-outline" size={22} color="#770653" />
        </TouchableOpacity>
        <TouchableOpacity onPress={triggerSos} className="p-sm">
          <Ionicons name="warning-outline" size={22} color="#FF5A6E" />
        </TouchableOpacity>
      </View>

      {/* Error banner */}
      {error !== null && (
        <View className="bg-brand-danger/10 px-md py-sm">
          <Text className="text-caption text-brand-danger">{error}</Text>
        </View>
      )}

      {/* Call panel */}
      {callPhase !== 'IDLE' && call && (
        <View className="flex-row items-center px-md py-sm bg-brand-primary/10 border-b border-border">
          <Ionicons
            name={callPhase === 'ACTIVE' ? 'call' : callPhase === 'RINGING' ? 'call-outline' : 'call'}
            size={18}
            color={callPhase === 'ENDED' ? '#64748B' : '#FB2576'}
          />
          <Text className="flex-1 text-bodySmall text-text-primary ml-sm">
            {callPhase === 'RINGING' && t('call.ringing')}
            {callPhase === 'ACTIVE' && `${t('call.active')} · ${call.durationSec ?? 0}s`}
            {callPhase === 'ENDED' && `${t('call.ended')} · ${call.durationSec ?? 0}s`}
          </Text>
          {callPhase === 'RINGING' && (
            <>
              <TouchableOpacity onPress={answerCall} className="bg-status-success rounded-full px-md py-xs mr-sm" disabled={callBusy}>
                <Text className="text-button text-text-inverse text-xs">{t('call.answer')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={endCall} className="bg-brand-danger rounded-full px-md py-xs" disabled={callBusy}>
                <Text className="text-button text-text-inverse text-xs">{t('call.end')}</Text>
              </TouchableOpacity>
            </>
          )}
          {callPhase === 'ACTIVE' && (
            <>
              <TouchableOpacity
                onPress={toggleRecording}
                className={`rounded-full px-md py-xs mr-sm ${recordingVoice ? 'bg-status-danger' : 'bg-surface-input'}`}
                disabled={callBusy}
              >
                <View className="flex-row items-center">
                  {recordingVoice && <View className="w-2 h-2 rounded-full bg-brand-danger mr-xs" />}
                  <Ionicons name={recordingVoice ? 'stop' : 'mic-outline'} size={14} color={recordingVoice ? '#FF5A6E' : '#FB2576'} />
                  <Text className={`text-button text-xs ml-xs ${recordingVoice ? 'text-brand-danger' : 'text-text-primary'}`}>
                    {recordingVoice ? t('call.recording') : t('call.record')}
                  </Text>
                </View>
              </TouchableOpacity>
              <TouchableOpacity onPress={endCall} className="bg-brand-danger rounded-full px-md py-xs" disabled={callBusy}>
                <Text className="text-button text-text-inverse text-xs">{t('call.end')}</Text>
              </TouchableOpacity>
            </>
          )}
        </View>
      )}

      {voiceMsg && callPhase !== 'IDLE' && (
        <Text className="text-bodySmall text-text-secondary text-center px-md py-xs bg-surface-card border-b border-border">
          {voiceMsg}
        </Text>
      )}

      {/* AI assist panel */}
      {assistOpen && assist && (
        <View className="mx-md mt-sm bg-violet-50 rounded-xl border border-violet-200 p-md">
          <View className="flex-row items-center justify-between">
            <Text className="text-bodySmall font-semibold text-violet-700">{t('chat.assist.summary')} (rule-based beta)</Text>
            <TouchableOpacity onPress={() => setAssistOpen(false)}>
              <Ionicons name="close" size={16} color="#7C3AED" />
            </TouchableOpacity>
          </View>
          <Text className="text-caption text-text-secondary mt-xs">
            {assist.summary.route} · {formatCurrency(Number(assist.summary.fareEstimate))}
          </Text>
          {assist.conflictDetected && (
            <Text className="text-caption text-brand-danger mt-xs">
              {t('chat.assist.conflict')}: {assist.conflictKeywords.join(', ')} — {t('chat.assist.guidance')}
            </Text>
          )}
          {suggestions.length > 0 && (
            <View className="mt-sm">
              {suggestions.map((s) => (
                <TouchableOpacity
                  key={s}
                  className="bg-white rounded-lg border border-violet-200 px-sm py-xs mb-xs"
                  onPress={() => setDraft(s)}
                >
                  <Text className="text-caption text-text-primary">{s}</Text>
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>
      )}

      {/* Messages */}
      <ScrollView
        ref={scrollRef}
        className="flex-1 px-md"
        onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
      >
        {loading ? (
          <ActivityIndicator className="mt-xl" color="#FB2576" />
        ) : messages.length === 0 ? (
          <Text className="text-bodySmall text-text-tertiary text-center mt-xl">{t('chat.empty')}</Text>
        ) : (
          messages.map((m) => {
            const mine = m.senderId === myUserId;
            return (
              <View key={m.id} className={`my-xs max-w-[80%] ${mine ? 'self-end items-end' : 'self-start items-start'}`}>
                <View className={`rounded-2xl px-md py-sm ${mine ? 'bg-brand-primary' : 'bg-surface-card border border-border'}`}>
                  <Text className={`text-body ${mine ? 'text-text-inverse' : 'text-text-primary'}`}>{m.content}</Text>
                </View>
                <Text className="text-caption text-text-tertiary mt-xs">{formatTime(m.createdAt)}</Text>
              </View>
            );
          })
        )}
      </ScrollView>

      {/* Input bar */}
      <View className="flex-row items-center px-md py-sm border-t border-border bg-surface-card">
        <TouchableOpacity onPress={initiateCall} className="mr-sm" disabled={!counterpart || callBusy}>
          <View className="w-10 h-10 rounded-full items-center justify-center bg-brand-secondary">
            <Ionicons name="call" size={18} color="#FFFFFF" />
          </View>
        </TouchableOpacity>
        <TextInput
          className="flex-1 bg-surface-input rounded-full px-md py-sm text-body text-text-primary"
          placeholder={t('chat.message')}
          placeholderTextColor="#8C8294"
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={() => void sendMessage()}
        />
        <TouchableOpacity onPress={() => void sendMessage()} className="ml-sm" disabled={sending || draft.trim().length === 0}>
          <View className="w-10 h-10 rounded-full items-center justify-center bg-brand-primary">
            <Ionicons name="send" size={18} color="#FFFFFF" />
          </View>
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

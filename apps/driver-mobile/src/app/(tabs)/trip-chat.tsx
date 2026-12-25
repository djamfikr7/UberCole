/**
 * (tabs)/trip-chat.tsx — In-trip Chat + Voice Call + AI Assist + SOS (Driver).
 *
 * Driver mirror of the rider trip-chat hub (P02/P06):
 *  - Messages: GET/POST /messages/conversation/:tripId (4s polling).
 *  - Voice calls: POST /calls → answer/end state machine via /calls/history.
 *  - AI assistance: POST /chat/assist (trip summary, conflict detection,
 *    localized suggested replies).
 *  - SOS: POST /sos with live GPS coordinates (never pickup coordinates).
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
import * as Location from 'expo-location';
import { useI18n } from '@ubercole/shared';
import { api, getValidAccessToken } from '../../lib/api-client';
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

export default function DriverTripChatScreen() {
  const { tripId: paramTripId } = useLocalSearchParams<{ tripId?: string }>();
  const router = useRouter();
  const { t, locale, formatCurrency, formatTime } = useI18n();

  const tripId = paramTripId ?? null;
  const [myUserId, setMyUserId] = useState<string | null>(null);
  const [rider, setRider] = useState<{ userId: string; fullName: string } | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [call, setCall] = useState<CallRecord | null>(null);
  const [callPhase, setCallPhase] = useState<CallPhase>('IDLE');
  const [callBusy, setCallBusy] = useState(false);

  // Mic capture (r4) — voice note during an active call
  const [recordingVoice, setRecordingVoice] = useState(false);
  const [voiceMsg, setVoiceMsg] = useState<string | null>(null);

  const [assistOpen, setAssistOpen] = useState(false);
  const [assist, setAssist] = useState<AssistResult | null>(null);
  const [assistBusy, setAssistBusy] = useState(false);

  const scrollRef = useRef<ScrollView>(null);

  // ── Own identity + trip counterpart ────────────────────────
  useEffect(() => {
    if (!tripId) {
      setLoading(false);
      setError('No active trip');
      return;
    }
    let cancelled = false;
    (async () => {
      const [me, tripRes] = await Promise.all([
        api.get<{ user?: { id: string } }>('/api/v1/auth/me').catch(() => ({ user: null } as never)),
        api.get<{ trip: { rider?: { id?: string; fullName?: string } | null; pickupLat?: number; pickupLng?: number } }>(
          `/api/v1/trips/${tripId}`,
        ).catch(() => null),
      ]);
      if (cancelled) return;
      const myId = (me as { user?: { id: string } })?.user?.id ?? null;
      setMyUserId(myId);
      const trip = tripRes?.trip ?? null;
      if (trip && trip.rider?.id) {
        setRider({ userId: trip.rider.id, fullName: trip.rider.fullName ?? 'Rider' });
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, [tripId]);

  // ── Messages (poll) ────────────────────────────────────────
  const loadMessages = useCallback(async () => {
    if (!tripId) return;
    try {
      const res = await api.get<{ messages: ChatMessage[] }>(`/api/v1/messages/conversation/${tripId}`);
      if (Array.isArray(res.messages)) {
        setMessages(res.messages);
        setError(null);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load messages');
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
      try {
        const token = await getValidAccessToken();
        if (!token || cancelled) return;
        socket = io(SOCKET_URL, {
          transports: ['websocket'],
          auth: (cb: (data: { token: string }) => void) => {
            void getValidAccessToken()
              .then((fresh) => cb({ token: fresh }))
              .catch(() => cb({ token: '' }));
          },
        });
        socket.on('connect', () => socket?.emit('trip:join', tripId));
        socket.on('message:new', (msg: ChatMessage) => {
          setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg]));
        });
        socket.on('connect_error', () => undefined);
      } catch {
        /* chat socket unavailable — polling remains the fallback */
      }
    })();
    return () => {
      cancelled = true;
      socket?.disconnect();
    };
  }, [tripId]);

  // ── Call state (poll while active) ─────────────────────────
  const loadCall = useCallback(async () => {
    if (!tripId) return;
    try {
      const res = await api.get<{ calls: CallRecord[] }>('/api/v1/calls/history');
      const mine = res.calls?.find((c) => c.tripId === tripId) ?? null;
      setCall(mine);
      if (!mine) setCallPhase('IDLE');
      else if (mine.status === 'RINGING') setCallPhase('RINGING');
      else if (mine.status === 'ACTIVE') setCallPhase('ACTIVE');
      else setCallPhase('ENDED');
    } catch {
      /* keep previous state */
    }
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
      await api.post(`/api/v1/messages/conversation/${tripId}/send`, { content, type: 'text' });
      setDraft('');
      void loadMessages();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send');
    } finally {
      setSending(false);
    }
  };

  const initiateCall = async () => {
    if (!tripId || !rider || callBusy) return;
    setCallBusy(true);
    try {
      const res = await api.post<{ call: CallRecord }>('/api/v1/calls', { tripId, calleeId: rider.userId });
      setCall(res.call);
      setCallPhase('RINGING');
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Call failed');
    } finally {
      setCallBusy(false);
    }
  };

  const answerCall = async () => {
    if (!call || callBusy) return;
    setCallBusy(true);
    try {
      const res = await api.post<{ call: CallRecord }>(`/api/v1/calls/${call.id}/answer`, {});
      setCall(res.call);
      setCallPhase('ACTIVE');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Answer failed');
    } finally {
      setCallBusy(false);
    }
  };

  const toggleRecording = async () => {
    if (!call || callPhase !== 'ACTIVE') return;
    setVoiceMsg(null);
    try {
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
    } catch (e) {
      setRecordingVoice(false);
      setVoiceMsg(e instanceof Error ? e.message : 'Mic unavailable');
    }
  };

  const endCall = async () => {
    if (!call || callBusy) return;
    setCallBusy(true);
    try {
      const res = await api.post<{ call: CallRecord }>(`/api/v1/calls/${call.id}/end`, {});
      setCall(res.call);
      setCallPhase('ENDED');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'End call failed');
    } finally {
      setCallBusy(false);
    }
  };

  const runAssist = async () => {
    if (!tripId || assistBusy) return;
    setAssistBusy(true);
    const recent = messages.slice(-20).map((m) => ({
      role: m.senderId === myUserId ? 'driver' : 'rider',
      text: m.content,
    }));
    try {
      const res = await api.post<AssistResult>('/api/v1/chat/assist', { tripId, messages: recent });
      setAssist(res);
      setAssistOpen(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'AI assist unavailable');
    } finally {
      setAssistBusy(false);
    }
  };

  const triggerSos = async () => {
    if (!tripId) return;
    try {
      const perm = await Location.getForegroundPermissionsAsync().catch(() => null);
      if (perm?.status !== 'granted') {
        setError('Position indisponible — activez le GPS pour envoyer le SOS.');
        return;
      }
      const pos =
        (await Location.getLastKnownPositionAsync().catch(() => null)) ??
        (await Promise.race([
          Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }),
          new Promise<null>((resolve) => setTimeout(() => resolve(null), 4000)),
        ]).catch(() => null));
      // F10: SOS must use live GPS, never the trip's pickup coordinates.
      const lat = pos?.coords.latitude;
      const lng = pos?.coords.longitude;
      if (lat == null || lng == null || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        setError('Position indisponible — impossible d\'envoyer le SOS sans votre position.');
        return;
      }
      await api.post('/api/v1/sos', { lat, lng, type: 'SOS', tripId, note: 'SOS from driver chat' });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'SOS failed');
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
            {rider?.fullName ?? t('chat.call.rider')} · {formatTime(new Date().toISOString())}
          </Text>
        </View>
        <TouchableOpacity onPress={runAssist} className="p-sm" disabled={assistBusy}>
          <Ionicons name="sparkles-outline" size={22} color="#770653" />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => void triggerSos()} className="p-sm">
          <Ionicons name="warning-outline" size={22} color="#FF5A6E" />
        </TouchableOpacity>
      </View>

      {error !== null && (
        <View className="bg-brand-danger/10 px-md py-sm">
          <Text className="text-caption text-brand-danger">{error}</Text>
        </View>
      )}

      {/* Call panel */}
      {callPhase !== 'IDLE' && call && (
        <View className="flex-row items-center px-md py-sm bg-brand-primary/10 border-b border-border">
          <Ionicons name="call" size={18} color={callPhase === 'ENDED' ? '#64748B' : '#FB2576'} />
          <Text className="flex-1 text-bodySmall text-text-primary ml-sm">
            {callPhase === 'RINGING' && t('call.ringing')}
            {callPhase === 'ACTIVE' && `${t('call.active')} · ${call.durationSec ?? 0}s`}
            {callPhase === 'ENDED' && `${t('call.ended')} · ${call.durationSec ?? 0}s`}
          </Text>
          {callPhase === 'RINGING' && (
            <>
              <TouchableOpacity onPress={() => void answerCall()} className="bg-status-success rounded-full px-md py-xs mr-sm" disabled={callBusy}>
                <Text className="text-button text-text-inverse text-xs">{t('call.answer')}</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => void endCall()} className="bg-brand-danger rounded-full px-md py-xs" disabled={callBusy}>
                <Text className="text-button text-text-inverse text-xs">{t('call.end')}</Text>
              </TouchableOpacity>
            </>
          )}
          {callPhase === 'ACTIVE' && (
            <>
              <TouchableOpacity
                onPress={() => void toggleRecording()}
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
              <TouchableOpacity onPress={() => void endCall()} className="bg-brand-danger rounded-full px-md py-xs" disabled={callBusy}>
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
            <Text className="text-bodySmall font-semibold text-violet-700">{t('chat.assist.summary')}</Text>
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
                <View className={`rounded-2xl px-md py-sm ${mine ? 'bg-brand-secondary' : 'bg-surface-card border border-border'}`}>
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
        <TouchableOpacity onPress={() => void initiateCall()} className="mr-sm" disabled={!rider || callBusy}>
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

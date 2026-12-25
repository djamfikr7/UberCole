/**
 * voice-recorder.ts — Mic capture for in-app call voice notes.
 *
 * Web: navigator.mediaDevices + MediaRecorder → webm blob.
 * Native: expo-av Audio.Recording → m4a file URI.
 * Both upload to POST /calls/:id/recording (multipart field `audio`).
 * Never throws — permission/API failures return { ok: false }.
 */

import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// expo-av is loaded lazily: the driver build excludes its native module
// (AVManager crashed at startup on a Honor device), so importing it eagerly
// would throw. Voice notes simply report unavailable there.

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001';

type RecorderState = 'idle' | 'recording' | 'stopping';
let state: RecorderState = 'idle';

// Web (MediaRecorder)
let webRecorder: MediaRecorder | null = null; // MediaRecorder
let webStream: MediaStream | null = null; // MediaStream
let webChunks: Blob[] = [];

// Native (expo-av) — typed loosely, loaded on demand.
let nativeRecording: { stopAndUnloadAsync: () => Promise<{ uri?: string | null }> } | null = null;

function isWebSupported(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    typeof window.navigator?.mediaDevices?.getUserMedia === 'function' &&
    typeof MediaRecorder === 'function'
  );
}

/** Start capturing audio. Returns false when permission denied / unsupported. */
export async function startVoiceRecording(): Promise<boolean> {
  if (state !== 'idle') return false;
  try {
    if (isWebSupported()) {
      const stream = await window.navigator.mediaDevices.getUserMedia({ audio: true });
      webStream = stream;
      webChunks = [];
      webRecorder = new MediaRecorder(stream);
      const recorder = webRecorder;
      recorder.ondataavailable = (e: { data: Blob }) => {
        if (e.data.size > 0) webChunks.push(e.data);
      };
      recorder.start();
      state = 'recording';
      return true;
    }
    if (Platform.OS !== 'web') {
      const { Audio } = require('expo-av') as typeof import('expo-av');
      const perm = await Audio.requestPermissionsAsync();
      if (!perm.granted) return false;
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
      const { recording } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
      nativeRecording = recording;
      state = 'recording';
      return true;
    }
    return false;
  } catch {
    state = 'idle';
    return false;
  }
}

export function isVoiceRecording(): boolean {
  return state === 'recording';
}

async function webStop(): Promise<Blob | null> {
  const recorder = webRecorder;
  if (!recorder) return null;
  state = 'stopping';
  const blob: Blob = await new Promise((resolve) => {
    recorder.onstop = () => {
      const out = new Blob(webChunks, { type: recorder.mimeType || 'audio/webm' });
      webStream?.getTracks()?.forEach((t: { stop: () => void }) => t.stop());
      webStream = null;
      webRecorder = null;
      webChunks = [];
      resolve(out);
    };
    recorder.stop();
  });
  state = 'idle';
  return blob.size > 0 ? blob : null;
}

async function nativeStop(): Promise<{ uri: string; type: string; name: string } | null> {
  const recording = nativeRecording;
  if (!recording) return null;
  state = 'stopping';
  try {
    const result = await recording.stopAndUnloadAsync();
    nativeRecording = null;
    state = 'idle';
    if (!result.uri) return null;
    return { uri: result.uri, type: 'audio/m4a', name: 'recording.m4a' };
  } catch {
    nativeRecording = null;
    state = 'idle';
    return null;
  }
}

async function upload(callId: string, file: Blob | { uri: string; type: string; name: string }): Promise<{ ok: boolean; filename?: string; error?: string }> {
  try {
    // Token from storage — try both app keys (this lib is shared verbatim)
    const candidates = ['ubercole_access_token', 'driver_access_token'];
    let token: string | null = null;
    if (typeof window !== 'undefined' && window.localStorage) {
      for (const k of candidates) {
        const v = localStorage.getItem(k);
        if (v) { token = v; break; }
      }
    } else {
      for (const k of candidates) {
        const v = await SecureStore.getItemAsync(k);
        if (v) { token = v; break; }
      }
    }
    const form = new FormData();
    form.append('audio', file as Blob);
    const res = await fetch(`${API_URL}/api/v1/calls/${callId}/recording`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: form,
    });
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}` };
    const json = (await res.json().catch(() => ({}))) as { recording?: string };
    return json.recording ? { ok: true, filename: json.recording } : { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'upload failed' };
  }
}

/** Stop capture and upload the clip to the call. Returns the recorded filename on success. */
export async function stopVoiceRecordingAndUpload(callId: string): Promise<{ ok: boolean; filename?: string; error?: string }> {
  if (state !== 'recording') return { ok: false, error: 'NOT_RECORDING' };
  try {
    if (isWebSupported()) {
      const blob = await webStop();
      return blob ? upload(callId, blob) : { ok: false, error: 'EMPTY_RECORDING' };
    }
    if (Platform.OS !== 'web') {
      const file = await nativeStop();
      return file ? upload(callId, file) : { ok: false, error: 'EMPTY_RECORDING' };
    }
    state = 'idle';
    return { ok: false, error: 'UNSUPPORTED' };
  } catch (err) {
    state = 'idle';
    return { ok: false, error: err instanceof Error ? err.message : 'stop failed' };
  }
}

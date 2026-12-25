/**
 * OnboardingFlow.tsx — First-launch onboarding (template R4).
 *
 * A self-contained, route-free onboarding experience rendered by the root
 * layout until complete. Two internal steps:
 *   1. Carousel — three feature slides with page indicators + Next/Skip.
 *   2. Permissions — location & notification rationale with Allow / Not now.
 *
 * Rendering onboarding from the root layout (instead of as a route group)
 * sidesteps expo-router nested-stack navigation entirely: completing the flow
 * simply flips state, and the layout swaps this component for the normal app
 * (<Slot />), which then routes to home or login via index.tsx.
 */

import { useState } from 'react';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import { View, Text, TouchableOpacity, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { markOnboarded } from '../../lib/onboarding';

// ---------------------------------------------------------------------------
// Step 1 — Carousel
// ---------------------------------------------------------------------------

interface Slide {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
}

const SLIDES: [Slide, Slide, Slide] = [
  {
    icon: 'car-sport',
    title: 'Request a ride in seconds',
    subtitle:
      'Set your destination, pick your ride, and get matched with a nearby driver instantly.',
  },
  {
    icon: 'map',
    title: 'Track your trip in real time',
    subtitle:
      'Follow your driver on the map, see live ETAs, and share trip details with loved ones.',
  },
  {
    icon: 'wallet',
    title: 'Pay easily, save more',
    subtitle:
      'Pay with your wallet, apply promo codes, and enjoy transparent fares on every trip.',
  },
];

function Carousel({ onNext, onSkip }: { onNext: () => void; onSkip: () => void }) {
  const [page, setPage] = useState(0);
  const isLast = page === SLIDES.length - 1;
  const slide = SLIDES[page] ?? SLIDES[0];

  return (
    <View className="flex-1 bg-surface-background">
      {/* Skip */}
      {!isLast && (
        <View className="items-end px-2xl pt-3xl">
          <TouchableOpacity onPress={onSkip} activeOpacity={0.7}>
            <Text className="text-bodySmall text-text-tertiary font-semibold">Skip</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Slide content */}
      <View className="flex-1 items-center justify-center px-3xl">
        <View className="w-40 h-40 rounded-full bg-brand-primary/10 items-center justify-center mb-3xl">
          <View className="w-28 h-28 rounded-full bg-brand-primary items-center justify-center">
            <Ionicons name={slide.icon} size={56} color="#FFFFFF" />
          </View>
        </View>
        <Text className="text-heading1 text-text-primary text-center mb-md">{slide.title}</Text>
        <Text className="text-body text-text-secondary text-center leading-6">
          {slide.subtitle}
        </Text>
      </View>

      {/* Page indicators */}
      <View className="flex-row items-center justify-center mb-2xl">
        {SLIDES.map((_, i) => (
          <View
            key={i}
            className={`h-2 rounded-full mx-xs ${
              i === page ? 'w-6 bg-brand-primary' : 'w-2 bg-border'
            }`}
          />
        ))}
      </View>

      {/* Action */}
      <View className="px-2xl pb-3xl">
        <TouchableOpacity
          className="rounded-md py-md items-center bg-brand-primary"
          onPress={() => (isLast ? onNext() : setPage(page + 1))}
          activeOpacity={0.8}
        >
          <Text className="text-button text-text-inverse">
            {isLast ? 'Get Started' : 'Next'}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Step 2 — Permissions
// ---------------------------------------------------------------------------

/** Decorative map preview — stylized streets with a rider pin. */
function MapThumbnail() {
  return (
    <View className="h-44 rounded-xl bg-map-bg overflow-hidden relative shadow-map">
      <View className="absolute top-0 bottom-0 left-1/4 w-1.5 bg-white/70" />
      <View className="absolute top-0 bottom-0 left-2/3 w-2 bg-white/80" />
      <View className="absolute left-0 right-0 top-1/3 h-1.5 bg-white/70" />
      <View className="absolute left-0 right-0 top-3/4 h-2 bg-white/80" />
      <View className="absolute left-1/4 top-1/3 w-24 h-1.5 bg-map-route/60 rounded-full" />
      <View className="absolute inset-0 items-center justify-center">
        <View className="w-12 h-12 rounded-full bg-surface-card items-center justify-center shadow-md">
          <Ionicons name="location" size={28} color="#FB2576" />
        </View>
      </View>
    </View>
  );
}

interface PermissionRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  tint: string;
  title: string;
  body: string;
}

function PermissionRow({ icon, tint, title, body }: PermissionRowProps) {
  return (
    <View className="flex-row items-start mb-xl">
      <View
        className="w-11 h-11 rounded-full items-center justify-center mr-lg"
        style={{ backgroundColor: `${tint}1A` }}
      >
        <Ionicons name={icon} size={22} color={tint} />
      </View>
      <View className="flex-1">
        <Text className="text-heading3 text-text-primary mb-xs">{title}</Text>
        <Text className="text-bodySmall text-text-secondary">{body}</Text>
      </View>
    </View>
  );
}

function Permissions({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false);

  // Bounded wait: a dismissed OS dialog leaves the promise pending forever,
  // which used to freeze the button on a spinner.
  const bounded = async <T,>(p: Promise<T>, ms: number): Promise<T | null> => {
    try {
      return await Promise.race([p, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);
    } catch {
      return null;
    }
  };

  const handleAllow = async () => {
    setBusy(true);
    // Best-effort requests — never block onboarding on a permission error.
    await bounded(Location.requestForegroundPermissionsAsync(), 15000);
    await bounded(Notifications.requestPermissionsAsync(), 15000);
    setBusy(false);
    onDone();
  };

  return (
    <View className="flex-1 bg-surface-background px-2xl pt-3xl pb-2xl">
      <View className="flex-1">
        <Text className="text-heading1 text-text-primary mb-sm">Turn on location</Text>
        <Text className="text-bodySmall text-text-secondary mb-xl">
          UberCole uses your location to find nearby drivers and pick you up accurately.
        </Text>

        <MapThumbnail />

        <View className="mt-2xl">
          <PermissionRow
            icon="navigate"
            tint="#FB2576"
            title="Location access"
            body="We need your location to find nearby drivers and set your pickup point."
          />
          <PermissionRow
            icon="notifications"
            tint="#FFB020"
            title="Push notifications"
            body="We'll send ride updates — driver arrivals, trip status, and receipts."
          />
        </View>
      </View>

      <View>
        <TouchableOpacity
          className={`rounded-md py-md items-center mb-md ${
            busy ? 'bg-brand-primaryDark' : 'bg-brand-primary'
          }`}
          onPress={handleAllow}
          disabled={busy}
          activeOpacity={0.8}
        >
          {busy ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text className="text-button text-text-inverse">Allow</Text>
          )}
        </TouchableOpacity>
        <TouchableOpacity
          className="rounded-md py-md items-center border border-border bg-surface-card"
          onPress={onDone}
          disabled={busy}
          activeOpacity={0.7}
        >
          <Text className="text-button text-text-secondary">Not now</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Orchestrator
// ---------------------------------------------------------------------------

export default function OnboardingFlow({ onComplete }: { onComplete: () => void }) {
  const [step, setStep] = useState<'carousel' | 'permissions'>('carousel');

  const finish = async () => {
    await markOnboarded();
    onComplete();
  };

  if (step === 'carousel') {
    return <Carousel onNext={() => setStep('permissions')} onSkip={finish} />;
  }
  return <Permissions onDone={finish} />;
}

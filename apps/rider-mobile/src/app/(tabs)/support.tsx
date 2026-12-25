/**
 * (tabs)/support.tsx — R-022 Help Center.
 *
 * Searchable help topics grouped by category (Trip Issues / Payment Help /
 * Safety / Account), each with a sample FAQ. "Contact support" hands off to
 * the Chat with Support screen (ticket-based conversation).
 */

import { useMemo, useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';

interface Faq {
  q: string;
  a: string;
}

interface Category {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  color: string;
  faqs: Faq[];
}

const CATEGORIES: Category[] = [
  {
    id: 'TRIP_ISSUE',
    label: 'Trip Issues',
    icon: 'car-outline',
    color: '#FB2576',
    faqs: [
      { q: 'Why was my fare adjusted?', a: 'Fares can change due to route deviations, tolls, wait time, or surge pricing in effect at booking. The final fare is shown on your trip summary.' },
      { q: 'How do I cancel a trip?', a: 'You can cancel for free within 3 minutes of requesting. After that, a small fee may apply.' },
    ],
  },
  {
    id: 'PAYMENT',
    label: 'Payment Help',
    icon: 'card-outline',
    color: '#FF5A6E',
    faqs: [
      { q: 'How do payments work?', a: 'UberCole is cash-based. Pay your driver directly at the end of the trip, or top up your wallet and pay from your balance.' },
      { q: 'How do I dispute a charge?', a: 'Open Chat with Support, describe the charge, and link the trip. Our team reviews disputes and can issue a refund.' },
    ],
  },
  {
    id: 'SAFETY',
    label: 'Safety Resources',
    icon: 'shield-checkmark-outline',
    color: '#0E9F7B',
    faqs: [
      { q: 'How do I share my trip?', a: 'Open the Safety Toolkit during a trip and tap "Share trip" to send your live trip link to someone you trust.' },
      { q: 'What if I feel unsafe?', a: 'Tap the SOS button in the Safety Toolkit to call emergency services, or use "Emergency call" to reach your driver.' },
    ],
  },
  {
    id: 'SAFETY_ANNOUNCEMENTS',
    label: 'Safety Announcements',
    icon: 'megaphone-outline',
    color: '#FB2576',
    faqs: [
      { q: 'How is my safety protected?', a: 'Every trip is GPS-tracked, drivers are verified, and you can share your trip and reach emergency services at any time.' },
    ],
  },
  {
    id: 'ACCOUNT',
    label: 'Account Management',
    icon: 'person-circle-outline',
    color: '#FFB020',
    faqs: [
      { q: 'How do I update my profile?', a: 'Open Settings and tap "Edit profile" to change your name, phone, or avatar.' },
      { q: 'How do promotions work?', a: 'Enter a promo code under Promotions, then apply it to a trip when you book.' },
    ],
  },
];

export default function SupportScreen() {
  const { t } = useI18n();
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length === 0) return CATEGORIES;
    return CATEGORIES.map((c) => ({
      ...c,
      faqs: c.faqs.filter(
        (f) => f.q.toLowerCase().includes(q) || f.a.toLowerCase().includes(q),
      ),
    })).filter((c) => c.label.toLowerCase().includes(q) || c.faqs.length > 0);
  }, [query]);

  return (
    <ScrollView
      className="flex-1 bg-surface-background"
      contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 56, paddingBottom: 120 }}
    >
      <Text className="text-heading2 text-text-primary mb-md">{t('support.title')}</Text>

      {/* Search */}
      <View className="flex-row items-center bg-surface-input rounded-md px-md py-sm mb-lg">
        <Ionicons name="search-outline" size={18} color="#8C8294" style={{ marginRight: 8 }} />
        <TextInput
          className="flex-1 text-body text-text-primary"
          placeholder="Search help topics"
          placeholderTextColor="#8C8294"
          value={query}
          onChangeText={setQuery}
        />
      </View>

      {/* Categories + FAQs */}
      {filtered.map((c) => (
        <View key={c.id} className="mb-md">
          <View className="flex-row items-center mb-sm">
            <View
              className="w-9 h-9 rounded-full items-center justify-center mr-sm"
              style={{ backgroundColor: `${c.color}1A` }}
            >
              <Ionicons name={c.icon} size={18} color={c.color} />
            </View>
            <Text className="text-heading3 text-text-primary">{c.label}</Text>
          </View>

          {c.faqs.map((f) => {
            const key = `${c.id}:${f.q}`;
            const open = expanded === key;
            return (
              <TouchableOpacity
                key={key}
                className="bg-surface-card rounded-lg p-md mb-xs border border-border"
                activeOpacity={0.8}
                onPress={() => setExpanded(open ? null : key)}
              >
                <View className="flex-row items-center justify-between">
                  <Text className="text-body text-text-primary flex-1 pr-sm">{f.q}</Text>
                  <Ionicons name={open ? 'chevron-up' : 'chevron-forward'} size={16} color="#8C8294" />
                </View>
                {open && <Text className="text-bodySmall text-text-secondary mt-sm">{f.a}</Text>}
              </TouchableOpacity>
            );
          })}
        </View>
      ))}

      {filtered.length === 0 && (
        <View className="items-center py-xl">
          <Ionicons name="search-outline" size={40} color="#8C8294" />
          <Text className="text-body text-text-tertiary mt-md">No topics match "{query}"</Text>
        </View>
      )}

      {/* Contact support */}
      <TouchableOpacity
        className="bg-brand-primary rounded-lg py-md items-center mt-md"
        activeOpacity={0.85}
        onPress={() => router.push('/(tabs)/chat-support')}
      >
        <Text className="text-button text-text-inverse">{t('support.contact')}</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

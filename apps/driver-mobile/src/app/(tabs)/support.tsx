/**
 * (tabs)/support.tsx — Driver Help & Support
 *
 * Quick-help FAQs, a support-ticket composer, and the driver's existing
 * tickets. Matches the backend support schema.
 *
 * Endpoints:
 *   POST /api/v1/support/tickets { subject, description, category, priority }
 *   GET  /api/v1/support/tickets
 */

import { useCallback, useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, ActivityIndicator } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '@ubercole/shared';
import { api } from '../../lib/api-client';

type TicketCategory = 'TRIP_ISSUE' | 'PAYMENT' | 'ACCOUNT' | 'VEHICLE' | 'OTHER';

const CATEGORIES: { id: TicketCategory; label: string }[] = [
  { id: 'TRIP_ISSUE', label: 'Trip' },
  { id: 'PAYMENT', label: 'Payment' },
  { id: 'ACCOUNT', label: 'Account' },
  { id: 'VEHICLE', label: 'Vehicle' },
  { id: 'OTHER', label: 'Other' },
];

const FAQS = ['How do payouts work?', 'Updating vehicle info', 'Trip fare disputes', 'Account verification'];

interface Ticket {
  id: string;
  subject: string;
  status: string;
  createdAt: string;
}

function statusTone(status: string): string {
  if (status === 'open') return 'text-status-info';
  if (status === 'in_progress') return 'text-status-warning';
  return 'text-status-success'; // resolved / closed
}

export default function SupportScreen() {
  const { t } = useI18n();
  const [category, setCategory] = useState<TicketCategory>('TRIP_ISSUE');
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [tickets, setTickets] = useState<Ticket[]>([]);

  const loadTickets = useCallback(async () => {
    try {
      const res = await api.get<{ tickets: Ticket[] }>('/api/v1/support/tickets');
      setTickets(res.tickets ?? []);
    } catch {
      /* silent */
    }
  }, []);

  useFocusEffect(useCallback(() => { void loadTickets(); }, [loadTickets]));

  const submit = async () => {
    if (subject.trim().length < 5 || description.trim().length < 10) {
      setError('Subject (5+ chars) and a detailed message (10+ chars) are required');
      return;
    }
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await api.post('/api/v1/support/tickets', {
        subject: subject.trim(),
        description: description.trim(),
        category,
        priority: 'medium',
      });
      setNotice('Ticket submitted — our team will respond within 24 hours');
      setSubject('');
      setDescription('');
      await loadTickets();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to submit ticket');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-surface-background" contentContainerStyle={{ padding: 16, paddingTop: 56, paddingBottom: 40 }}>
      <Text className="text-heading1 text-text-primary mb-lg">Help &amp; Support</Text>

      {/* {t('driver.quickHelp')} */}
      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        <Text className="text-heading3 text-text-primary mb-md">{t('driver.quickHelp')}</Text>
        {FAQS.map((faq, i) => (
          <View key={faq} className={`flex-row items-center py-sm ${i < FAQS.length - 1 ? 'border-b border-border' : ''}`}>
            <Ionicons name="help-circle-outline" size={16} color="#0E9F7B" />
            <Text className="text-bodySmall text-brand-secondary ml-sm">{faq}</Text>
          </View>
        ))}
      </View>

      {/* Ticket form */}
      <View className="bg-surface-card rounded-xl p-lg mb-lg border border-border">
        <Text className="text-heading3 text-text-primary mb-md">{t('driver.createTicket')}</Text>

        <Text className="text-caption text-text-secondary mb-xs">{t('driver.ticketCategory')}</Text>
        <View className="flex-row flex-wrap mb-md">
          {CATEGORIES.map((c) => (
            <TouchableOpacity
              key={c.id}
              onPress={() => setCategory(c.id)}
              className={`px-md py-sm rounded-full mr-sm mb-sm border ${category === c.id ? 'bg-brand-secondary border-brand-secondary' : 'bg-surface-input border-border'}`}
            >
              <Text className={`text-caption ${category === c.id ? 'text-text-inverse' : 'text-text-secondary'}`}>{c.label}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text className="text-caption text-text-secondary mb-xs">{t('driver.subject')}</Text>
        <TextInput
          className="bg-surface-input rounded-lg px-md py-md text-body text-text-primary mb-md"
          placeholder="Brief description"
          placeholderTextColor="#8C8294"
          value={subject}
          onChangeText={setSubject}
        />

        <Text className="text-caption text-text-secondary mb-xs">Message</Text>
        <TextInput
          className="bg-surface-input rounded-lg px-md py-md text-body text-text-primary mb-md"
          placeholder="Describe your issue…"
          placeholderTextColor="#8C8294"
          value={description}
          onChangeText={setDescription}
          multiline
          numberOfLines={4}
          textAlignVertical="top"
          style={{ minHeight: 96 }}
        />

        {error !== null && <Text className="text-bodySmall text-status-error mb-md">{error}</Text>}
        {notice !== null && <Text className="text-bodySmall text-status-success mb-md">{notice}</Text>}

        <TouchableOpacity className="bg-brand-secondary rounded-lg py-md items-center" onPress={submit} disabled={submitting}>
          {submitting ? <ActivityIndicator color="#fff" /> : <Text className="text-button text-text-inverse">{t('driver.submitTicket')}</Text>}
        </TouchableOpacity>
      </View>

      {/* Existing tickets */}
      {tickets.length > 0 && (
        <View>
          <Text className="text-heading3 text-text-primary mb-md">{t('driver.yourTickets')}</Text>
          {tickets.map((t) => (
            <View key={t.id} className="bg-surface-card rounded-lg p-md mb-sm border border-border flex-row items-center justify-between">
              <View className="flex-1">
                <Text className="text-bodySmall text-text-primary" numberOfLines={1}>
                  {t.subject}
                </Text>
                <Text className="text-caption text-text-tertiary">{new Date(t.createdAt).toLocaleDateString()}</Text>
              </View>
              <Text className={`text-caption ${statusTone(t.status)}`}>{t.status.replace(/_/g, ' ')}</Text>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

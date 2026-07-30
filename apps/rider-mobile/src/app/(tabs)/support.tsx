/**
 * (tabs)/support.tsx — R-022 Support / Help
 * 
 * Topic categories, FAQ accordion, contact CTA → create ticket.
 */

import { useState } from 'react';
import { View, Text, TouchableOpacity, ScrollView, TextInput, Alert } from 'react-native';
import { apiRequest } from '../../lib/api-client';

const CATEGORIES = [
  { id: 'TRIP_ISSUE', label: 'Trip Issue', icon: '🚗' },
  { id: 'PAYMENT', label: 'Payment', icon: '💳' },
  { id: 'ACCOUNT', label: 'Account', icon: '👤' },
  { id: 'OTHER', label: 'Other', icon: '📋' },
];

const FAQS = [
  { q: 'How do I cancel a trip?', a: 'You can cancel for free within 3 minutes of requesting. After that, a small fee may apply.' },
  { q: 'How do payments work?', a: 'UberCole uses cash-on-delivery. Pay your driver directly at the end of the trip, or use your wallet balance.' },
  { q: 'How do I rate my driver?', a: 'After each trip, you\'ll be prompted to rate your driver 1-5 stars and optionally leave a tip.' },
];

export default function SupportScreen() {
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null);
  const [showTicketForm, setShowTicketForm] = useState(false);
  const [subject, setSubject] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('OTHER');
  const [submitting, setSubmitting] = useState(false);

  const submitTicket = async () => {
    if (!subject.trim() || !description.trim()) {
      Alert.alert('Error', 'Please fill in all fields');
      return;
    }
    setSubmitting(true);
    try {
      await apiRequest('/support/tickets', { method: 'POST', body: JSON.stringify({ subject, description, category, priority: 'medium' }) });
      Alert.alert('Success', 'Your ticket has been submitted. We\'ll get back to you soon.');
      setShowTicketForm(false);
      setSubject(''); setDescription('');
    } catch {
      Alert.alert('Error', 'Failed to submit ticket. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView className="flex-1 bg-surface-background px-lg pt-14">
      <Text className="text-heading2 text-text-primary mb-md">Help & Support</Text>

      {/* Categories */}
      <View className="flex-row flex-wrap gap-sm mb-lg">
        {CATEGORIES.map(c => (
          <TouchableOpacity
            key={c.id}
            className={`flex-row items-center px-md py-sm rounded-full ${category === c.id ? 'bg-brand-primary' : 'bg-surface-elevated border border-border'}`}
            onPress={() => setCategory(c.id)}
          >
            <Text className="mr-xs">{c.icon}</Text>
            <Text className={`text-bodySmall ${category === c.id ? 'text-text-inverse' : 'text-text-secondary'}`}>{c.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* FAQ */}
      <Text className="text-heading3 text-text-primary mb-sm">FAQ</Text>
      {FAQS.map((faq, i) => (
        <TouchableOpacity
          key={i}
          className="bg-surface-card rounded-lg p-md mb-xs border border-border"
          onPress={() => setExpandedFaq(expandedFaq === i ? null : i)}
        >
          <Text className="text-body text-text-primary font-medium">{faq.q}</Text>
          {expandedFaq === i && (
            <Text className="text-bodySmall text-text-secondary mt-sm">{faq.a}</Text>
          )}
        </TouchableOpacity>
      ))}

      {/* Create ticket */}
      <TouchableOpacity
        className="bg-brand-primary rounded-lg py-md items-center mt-lg mb-sm"
        onPress={() => setShowTicketForm(!showTicketForm)}
      >
        <Text className="text-button text-text-inverse">
          {showTicketForm ? 'Cancel' : 'Contact Support'}
        </Text>
      </TouchableOpacity>

      {showTicketForm && (
        <View className="bg-surface-card rounded-lg p-md border border-border mt-sm mb-20">
          <TextInput
            className="bg-surface-elevated rounded-md px-md py-sm text-body text-text-primary border border-border mb-sm"
            placeholder="Subject"
            placeholderTextColor="#9CA3AF"
            value={subject}
            onChangeText={setSubject}
          />
          <TextInput
            className="bg-surface-elevated rounded-md px-md py-sm text-body text-text-primary border border-border mb-sm h-24"
            placeholder="Describe your issue..."
            placeholderTextColor="#9CA3AF"
            value={description}
            onChangeText={setDescription}
            multiline
            textAlignVertical="top"
          />
          <TouchableOpacity
            className={`rounded-md py-md items-center ${submitting ? 'bg-border' : 'bg-brand-primary'}`}
            onPress={submitTicket}
            disabled={submitting}
          >
            <Text className="text-button text-text-inverse">{submitting ? 'Submitting...' : 'Submit Ticket'}</Text>
          </TouchableOpacity>
        </View>
      )}
    </ScrollView>
  );
}

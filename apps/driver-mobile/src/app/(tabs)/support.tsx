import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Alert } from 'react-native';
import { api } from '../../lib/api-client';

const CATEGORIES = ['Payment Issue', 'Trip Problem', 'Account', 'Vehicle', 'Other'];

export default function SupportScreen() {
  const [category, setCategory] = useState('Trip Problem');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);

  const submit = async () => {
    if (!subject.trim() || !message.trim()) {
      Alert.alert('Missing info', 'Please fill in subject and message.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post('/api/v1/support/tickets', { category, subject, message });
      setSubmitted(true);
      setSubject('');
      setMessage('');
    } catch {
      Alert.alert('Error', 'Failed to submit ticket. Try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <View className="flex-1 items-center justify-center bg-gray-50 px-6">
        <Text className="text-5xl mb-4">✅</Text>
        <Text className="text-xl font-bold text-gray-900 mb-2">Ticket Submitted</Text>
        <Text className="text-gray-500 text-center mb-6">Our support team will get back to you within 24 hours.</Text>
        <TouchableOpacity onPress={() => setSubmitted(false)} className="bg-blue-600 px-6 py-3 rounded-xl">
          <Text className="text-white font-semibold">Submit Another</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView className="flex-1 bg-gray-50" contentContainerClassName="p-4 pt-14">
      <Text className="text-xl font-bold text-gray-900 mb-6">Help & Support</Text>

      {/* FAQ quick links */}
      <View className="bg-white rounded-xl p-4 mb-6">
        <Text className="font-semibold text-gray-800 mb-3">Quick Help</Text>
        {['How do payouts work?', 'Updating vehicle info', 'Trip fare disputes', 'Account verification'].map(faq => (
          <TouchableOpacity key={faq} className="py-2 border-b border-gray-50 last:border-0">
            <Text className="text-blue-600 text-sm">{faq}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Ticket form */}
      <View className="bg-white rounded-xl p-4">
        <Text className="font-semibold text-gray-800 mb-3">Create Support Ticket</Text>

        <Text className="text-sm text-gray-600 mb-1">Category</Text>
        <View className="flex-row flex-wrap mb-4">
          {CATEGORIES.map(c => (
            <TouchableOpacity
              key={c}
              onPress={() => setCategory(c)}
              className={`px-3 py-2 rounded-full mr-2 mb-2 ${category === c ? 'bg-blue-600' : 'bg-gray-100'}`}
            >
              <Text className={`text-sm ${category === c ? 'text-white' : 'text-gray-600'}`}>{c}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text className="text-sm text-gray-600 mb-1">Subject</Text>
        <TextInput
          className="border border-gray-200 rounded-xl px-4 py-3 mb-4 bg-gray-50"
          placeholder="Brief description"
          value={subject}
          onChangeText={setSubject}
        />

        <Text className="text-sm text-gray-600 mb-1">Message</Text>
        <TextInput
          className="border border-gray-200 rounded-xl px-4 py-3 mb-4 bg-gray-50 h-28"
          placeholder="Describe your issue..."
          value={message}
          onChangeText={setMessage}
          multiline
          textAlignVertical="top"
        />

        <TouchableOpacity
          onPress={submit}
          disabled={submitting}
          className={`py-4 rounded-xl items-center ${submitting ? 'bg-blue-300' : 'bg-blue-600'}`}
        >
          <Text className="text-white font-bold">{submitting ? 'Submitting...' : 'Submit Ticket'}</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

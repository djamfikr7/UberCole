import { useState } from 'react';
import { View, Text, TouchableOpacity, Switch, Alert } from 'react-native';
import { api } from '../../lib/api-client';
import { useDriverStore } from '../../store/driver-store';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SLOTS = ['Morning (6-12)', 'Afternoon (12-18)', 'Evening (18-24)', 'Night (0-6)'];

interface ScheduleSlot {
  day: string;
  slot: string;
  enabled: boolean;
}

export default function ScheduleScreen() {
  const { status, setStatus } = useDriverStore();
  const [schedule, setSchedule] = useState<ScheduleSlot[]>(
    DAYS.flatMap(day => SLOTS.map(slot => ({ day, slot, enabled: true })))
  );
  const [autoAccept, setAutoAccept] = useState(false);
  const [maxDistance, setMaxDistance] = useState(5);

  const toggleSlot = (day: string, slot: string) => {
    setSchedule(prev => prev.map(s =>
      s.day === day && s.slot === slot ? { ...s, enabled: !s.enabled } : s
    ));
  };

  const saveSchedule = async () => {
    try {
      const activeSlots = schedule.filter(s => s.enabled).map(({ day, slot }) => ({ day, slot }));
      await api.post('/api/v1/driver/schedule', { slots: activeSlots, autoAccept, maxDistanceKm: maxDistance });
      Alert.alert('Saved', 'Your availability schedule has been updated.');
    } catch {
      Alert.alert('Error', 'Failed to save schedule.');
    }
  };

  const isOnline = status === 'ONLINE';

  return (
    <View className="flex-1 bg-gray-50 pt-14">
      <View className="px-4 pb-3">
        <Text className="text-xl font-bold text-gray-900 mb-4">Schedule & Availability</Text>

        {/* Online/Offline toggle */}
        <View className="bg-white rounded-xl p-4 mb-4 flex-row items-center justify-between">
          <View>
            <Text className="font-semibold text-gray-800">Driver Status</Text>
            <Text className="text-sm text-gray-500">{isOnline ? 'Receiving ride requests' : 'Not receiving requests'}</Text>
          </View>
          <TouchableOpacity
            onPress={() => setStatus(isOnline ? 'OFFLINE' : 'ONLINE')}
            className={`px-5 py-3 rounded-xl ${isOnline ? 'bg-red-500' : 'bg-green-500'}`}
          >
            <Text className="text-white font-bold">{isOnline ? 'Go Offline' : 'Go Online'}</Text>
          </TouchableOpacity>
        </View>

        {/* Preferences */}
        <View className="bg-white rounded-xl p-4 mb-4">
          <View className="flex-row items-center justify-between mb-4">
            <View>
              <Text className="font-semibold text-gray-800">Auto-accept rides</Text>
              <Text className="text-xs text-gray-500">Automatically accept nearby requests</Text>
            </View>
            <Switch value={autoAccept} onValueChange={setAutoAccept} trackColor={{ true: '#2563eb' }} />
          </View>
          <View className="flex-row items-center justify-between">
            <Text className="font-semibold text-gray-800">Max pickup distance</Text>
            <View className="flex-row items-center">
              {[3, 5, 10, 15].map(d => (
                <TouchableOpacity
                  key={d}
                  onPress={() => setMaxDistance(d)}
                  className={`px-3 py-1.5 rounded-lg ml-2 ${maxDistance === d ? 'bg-blue-600' : 'bg-gray-100'}`}
                >
                  <Text className={`text-sm ${maxDistance === d ? 'text-white' : 'text-gray-600'}`}>{d}km</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </View>

      {/* Weekly schedule grid */}
      <View className="flex-1 px-4">
        <View className="bg-white rounded-xl p-4">
          <Text className="font-semibold text-gray-800 mb-3">Weekly Schedule</Text>
          <View className="flex-row mb-2">
            <View className="w-16" />
            {DAYS.map(d => (
              <Text key={d} className="flex-1 text-center text-xs text-gray-500 font-medium">{d}</Text>
            ))}
          </View>
          {SLOTS.map(slot => (
            <View key={slot} className="flex-row items-center mb-1.5">
              <Text className="w-16 text-xs text-gray-500">{slot.split(' ')[0]}</Text>
              {DAYS.map(day => {
                const s = schedule.find(x => x.day === day && x.slot === slot);
                return (
                  <TouchableOpacity
                    key={`${day}-${slot}`}
                    onPress={() => toggleSlot(day, slot)}
                    className={`flex-1 h-8 mx-0.5 rounded-md items-center justify-center ${s?.enabled ? 'bg-blue-500' : 'bg-gray-100'}`}
                  >
                    <Text className={`text-xs ${s?.enabled ? 'text-white' : 'text-gray-400'}`}>{s?.enabled ? '✓' : '–'}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          ))}
        </View>

        <TouchableOpacity onPress={saveSchedule} className="bg-blue-600 py-4 rounded-xl items-center mt-4 mb-8">
          <Text className="text-white font-bold">Save Schedule</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

import { View, Text, StyleSheet } from 'react-native';

export default function EarningsTab() {
  return (
    <View style={s.container}>
      <Text style={s.title}>Earnings</Text>
      <Text style={s.note}>Earnings dashboard will populate from /drivers/me/earnings</Text>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, padding: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: '#f7fafc' },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 12 },
  note: { color: '#64748b', textAlign: 'center' },
});

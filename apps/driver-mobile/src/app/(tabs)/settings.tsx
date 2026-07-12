import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useAuth } from '../../lib/auth';
import { useRouter } from 'expo-router';

export default function DriverSettings() {
  const router = useRouter();
  const { user, logout } = useAuth();

  async function handleLogout() {
    await logout();
    router.replace('/(auth)/login');
  }

  return (
    <View style={s.container}>
      <Text style={s.title}>Settings</Text>
      {user && <Text style={s.userInfo}>Signed in as {user.fullName || user.email}</Text>}
      <TouchableOpacity style={s.logoutBtn} onPress={handleLogout}>
        <Text style={s.logoutText}>Sign out</Text>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, padding: 16, backgroundColor: '#f7fafc' },
  title: { fontSize: 24, fontWeight: '700', marginBottom: 12 },
  userInfo: { color: '#475569', marginBottom: 24 },
  logoutBtn: { height: 48, backgroundColor: '#ef4444', borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  logoutText: { color: '#fff', fontWeight: '600' },
});

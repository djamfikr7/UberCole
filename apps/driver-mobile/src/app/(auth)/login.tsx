import { useState } from 'react';
import { View, Text, TextInput, TouchableOpacity, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import { useAuth } from '../../lib/auth';

export default function LoginScreen() {
  const router = useRouter();
  const { login, isAuthenticating, error } = useAuth();
  // Pre-fill with seeded demo credentials (see apps/backend/prisma/seed.ts).
  const [email, setEmail] = useState(
    process.env.EXPO_PUBLIC_DEMO_IDENTIFIER || 'driver@ubercole.test'
  );
  const [password, setPassword] = useState(
    process.env.EXPO_PUBLIC_DEMO_PASSWORD || 'driver12345'
  );

  async function handleSubmit() {
    try {
      await login(email, password);
      router.replace('/(tabs)/dashboard');
    } catch { /* error rendered */ }
  }

  return (
    <View style={s.container}>
      <Text style={s.title}>UberCole Driver</Text>
      <Text style={s.subtitle}>Sign in to start earning</Text>

      <TextInput style={s.input} placeholder="Email" value={email} onChangeText={setEmail} autoCapitalize="none" />
      <TextInput style={s.input} placeholder="Password" secureTextEntry value={password} onChangeText={setPassword} />

      {error && <Text style={s.error}>{error}</Text>}

      <TouchableOpacity style={s.button} onPress={handleSubmit} disabled={isAuthenticating}>
        <Text style={s.buttonText}>{isAuthenticating ? 'Signing in…' : 'Sign in'}</Text>
      </TouchableOpacity>
    </View>
  );
}

const s = StyleSheet.create({
  container: { flex: 1, padding: 32, justifyContent: 'center', backgroundColor: '#f7fafc' },
  title: { fontSize: 28, fontWeight: '700', marginBottom: 4 },
  subtitle: { fontSize: 14, color: '#475569', marginBottom: 24 },
  input: { height: 48, backgroundColor: '#fff', borderRadius: 8, paddingHorizontal: 12, marginBottom: 12, borderWidth: 1, borderColor: '#e2e8f0' },
  button: { height: 48, backgroundColor: '#0ea5e9', borderRadius: 8, justifyContent: 'center', alignItems: 'center', marginTop: 12 },
  buttonText: { color: '#fff', fontWeight: '600', fontSize: 16 },
  error: { color: '#ef4444', fontSize: 13, marginVertical: 8 },
});

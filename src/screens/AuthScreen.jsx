import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  Alert, ScrollView, KeyboardAvoidingView, Platform,
} from 'react-native';
import { useAuth } from '../context/AuthContext';

export default function AuthScreen() {
  const [isLogin, setIsLogin]       = useState(true);
  const [name, setName]             = useState('');
  const [email, setEmail]           = useState('');
  const [password, setPassword]     = useState('');
  const [phone, setPhone]           = useState('');
  const [loading, setLoading]       = useState(false);
  const { signIn, signUp }          = useAuth();

  const handleSubmit = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Erreur', 'Email et mot de passe sont requis');
      return;
    }
    if (!isLogin && !name.trim()) {
      Alert.alert('Erreur', 'Le nom est requis');
      return;
    }
    setLoading(true);
    try {
      if (isLogin) {
        await signIn(email.trim(), password);
      } else {
        await signUp(name.trim(), email.trim(), password, 'driver', phone.trim());
      }
    } catch (e) {
      const msg = e.code === 'auth/wrong-password'      ? 'Mot de passe incorrect'
                : e.code === 'auth/user-not-found'      ? 'Aucun compte avec cet email'
                : e.code === 'auth/email-already-in-use'? 'Email déjà utilisé'
                : e.code === 'auth/weak-password'       ? 'Mot de passe trop faible (6 caractères min)'
                : e.message;
      Alert.alert('Erreur', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Text style={styles.logo}>🚗</Text>
        <Text style={styles.appName}>Yango Driver</Text>
        <Text style={styles.subtitle}>Espace chauffeur — Gérez vos courses</Text>

        <View style={styles.card}>
          <Text style={styles.title}>{isLogin ? 'Connexion Chauffeur' : 'Devenir Chauffeur'}</Text>

          {!isLogin && (
            <TextInput
              style={styles.input}
              placeholder="Nom complet"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
            />
          )}

          <TextInput
            style={styles.input}
            placeholder="Email"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
          />

          <TextInput
            style={styles.input}
            placeholder="Mot de passe"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
          />

          {!isLogin && (
            <TextInput
              style={styles.input}
              placeholder="Téléphone"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
            />
          )}

          <TouchableOpacity
            style={[styles.btn, loading && styles.btnDisabled]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <Text style={styles.btnText}>
              {loading ? 'Chargement...' : isLogin ? 'Se connecter' : "S'inscrire comme chauffeur"}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity onPress={() => setIsLogin(!isLogin)} style={styles.switchBtn}>
            <Text style={styles.switchText}>
              {isLogin
                ? "Pas encore de compte ? S'inscrire"
                : 'Déjà un compte ? Se connecter'}
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#1A1A2E' },
  content:   { flexGrow: 1, padding: 24, paddingTop: 80, paddingBottom: 40 },
  logo:      { fontSize: 56, textAlign: 'center' },
  appName:   { fontSize: 32, fontWeight: 'bold', textAlign: 'center', color: '#FF6B00', marginTop: 4 },
  subtitle:  { fontSize: 14, textAlign: 'center', color: 'rgba(255,255,255,0.6)', marginBottom: 32 },

  card:  { backgroundColor: '#fff', borderRadius: 20, padding: 24, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, elevation: 6 },
  title: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 20, textAlign: 'center' },

  input: {
    borderWidth: 1, borderColor: '#E0E0E0', borderRadius: 10,
    padding: 14, marginBottom: 12, fontSize: 15, color: '#333', backgroundColor: '#FAFAFA',
  },

  btn:         { backgroundColor: '#FF6B00', padding: 16, borderRadius: 12, alignItems: 'center', marginTop: 4 },
  btnDisabled: { opacity: 0.6 },
  btnText:     { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  switchBtn:  { marginTop: 16, alignItems: 'center' },
  switchText: { color: '#FF6B00', fontSize: 14 },
});

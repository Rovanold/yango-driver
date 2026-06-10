import React, { useState, useRef, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ScrollView, KeyboardAvoidingView, Platform,
  ActivityIndicator, Animated,
} from 'react-native';
import { useAuth } from '../context/AuthContext';

const ERROR_MESSAGES = {
  'auth/wrong-password':        'Mot de passe incorrect',
  'auth/invalid-credential':    'Email ou mot de passe incorrect',
  'auth/user-not-found':        'Aucun compte avec cet email',
  'auth/email-already-in-use':  'Cet email est déjà utilisé',
  'auth/weak-password':         'Mot de passe trop court (6 caractères min)',
  'auth/invalid-email':         'Adresse email invalide',
  'auth/network-request-failed':'Pas de connexion internet',
  'auth/too-many-requests':     'Trop de tentatives, réessayez plus tard',
  'network_slow':               'Connexion lente — vérifiez votre réseau et réessayez',
};

export default function AuthScreen() {
  const [isLogin, setIsLogin]       = useState(true);
  const [name, setName]             = useState('');
  const [email, setEmail]           = useState('');
  const [password, setPassword]     = useState('');
  const [phone, setPhone]           = useState('');
  const [vehicleInfo, setVehicleInfo] = useState('');
  const [vehiclePlate, setVehiclePlate] = useState('');
  const [loading, setLoading]       = useState(false);
  const [statusMsg, setStatusMsg]   = useState('');
  const [error, setError]           = useState(null);
  const { signIn, signUp }          = useAuth();

  // Pulse du bouton pendant le chargement
  const pulse = useRef(new Animated.Value(1)).current;
  const anim  = useRef(null);

  useEffect(() => {
    if (loading) {
      anim.current = Animated.loop(
        Animated.sequence([
          Animated.timing(pulse, { toValue: 0.96, duration: 500, useNativeDriver: true }),
          Animated.timing(pulse, { toValue: 1,    duration: 500, useNativeDriver: true }),
        ])
      );
      anim.current.start();
    } else {
      anim.current?.stop();
      pulse.setValue(1);
    }
  }, [loading]);

  const handleSubmit = async () => {
    setError(null);
    if (!email.trim() || !password.trim()) {
      setError('Email et mot de passe sont requis');
      return;
    }
    if (!isLogin && !name.trim()) {
      setError('Le nom complet est requis');
      return;
    }
    if (!isLogin && !vehicleInfo.trim()) {
      setError('La marque et le modèle du véhicule sont requis');
      return;
    }
    if (!isLogin && !vehiclePlate.trim()) {
      setError("La plaque d'immatriculation est requise");
      return;
    }

    setLoading(true);
    setStatusMsg(isLogin ? 'Connexion en cours...' : 'Création du compte...');

    try {
      if (isLogin) {
        await signIn(email.trim(), password);
      } else {
        await signUp(name.trim(), email.trim(), password, 'driver', phone.trim(), vehicleInfo.trim(), vehiclePlate.trim().toUpperCase());
      }
      // La navigation se fait automatiquement via le changement de `user` dans AuthContext
    } catch (e) {
      setError(ERROR_MESSAGES[e.code] ?? ERROR_MESSAGES[e.message] ?? e.message ?? 'Une erreur est survenue');
    } finally {
      setLoading(false);
      setStatusMsg('');
    }
  };

  const switchMode = () => {
    if (loading) return;
    setIsLogin(v => !v);
    setError(null);
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={styles.container}
    >
      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        <Text style={styles.logo}>🚗</Text>
        <Text style={styles.appName}>Yango Driver</Text>
        <Text style={styles.subtitle}>Espace chauffeur — Gérez vos courses</Text>

        <View style={styles.card}>
          <Text style={styles.title}>
            {isLogin ? 'Connexion Chauffeur' : 'Devenir Chauffeur'}
          </Text>

          {!isLogin && (
            <TextInput
              style={styles.input}
              placeholder="Nom complet"
              placeholderTextColor="#AAA"
              value={name}
              onChangeText={setName}
              autoCapitalize="words"
              editable={!loading}
            />
          )}

          <TextInput
            style={styles.input}
            placeholder="Email"
            placeholderTextColor="#AAA"
            value={email}
            onChangeText={setEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            editable={!loading}
          />

          <TextInput
            style={styles.input}
            placeholder="Mot de passe"
            placeholderTextColor="#AAA"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            editable={!loading}
          />

          {!isLogin && (
            <TextInput
              style={styles.input}
              placeholder="Téléphone"
              placeholderTextColor="#AAA"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              editable={!loading}
            />
          )}

          {!isLogin && (
            <TextInput
              style={styles.input}
              placeholder="Marque et modèle du véhicule (ex: Toyota Corolla)"
              placeholderTextColor="#AAA"
              value={vehicleInfo}
              onChangeText={setVehicleInfo}
              autoCapitalize="words"
              editable={!loading}
            />
          )}

          {!isLogin && (
            <TextInput
              style={styles.input}
              placeholder="Plaque d'immatriculation (ex: LT-1234-A)"
              placeholderTextColor="#AAA"
              value={vehiclePlate}
              onChangeText={setVehiclePlate}
              autoCapitalize="characters"
              editable={!loading}
            />
          )}

          {/* Message d'erreur inline */}
          {error && (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>⚠️  {error}</Text>
            </View>
          )}

          {/* Bouton avec animation pulse + spinner */}
          <Animated.View style={{ transform: [{ scale: pulse }] }}>
            <TouchableOpacity
              style={[styles.btn, loading && styles.btnLoading]}
              onPress={handleSubmit}
              disabled={loading}
              activeOpacity={0.85}
            >
              {loading ? (
                <View style={styles.btnRow}>
                  <ActivityIndicator color="#fff" size="small" style={styles.spinner} />
                  <Text style={styles.btnText}>{statusMsg}</Text>
                </View>
              ) : (
                <Text style={styles.btnText}>
                  {isLogin ? 'Se connecter' : "S'inscrire comme chauffeur"}
                </Text>
              )}
            </TouchableOpacity>
          </Animated.View>

          <TouchableOpacity
            onPress={switchMode}
            style={[styles.switchBtn, loading && styles.switchDisabled]}
            disabled={loading}
          >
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

  logo:     { fontSize: 56, textAlign: 'center' },
  appName:  { fontSize: 32, fontWeight: 'bold', textAlign: 'center', color: '#FF6B00', marginTop: 4 },
  subtitle: { fontSize: 14, textAlign: 'center', color: 'rgba(255,255,255,0.6)', marginBottom: 32 },

  card: {
    backgroundColor: '#fff', borderRadius: 20, padding: 24,
    shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, elevation: 6,
  },
  title: { fontSize: 22, fontWeight: 'bold', color: '#333', marginBottom: 20, textAlign: 'center' },

  input: {
    borderWidth: 1, borderColor: '#E0E0E0', borderRadius: 10,
    padding: 14, marginBottom: 12, fontSize: 15, color: '#333', backgroundColor: '#FAFAFA',
  },

  errorBox: {
    backgroundColor: '#FFF0F0', borderRadius: 8, padding: 10,
    marginBottom: 12, borderLeftWidth: 3, borderLeftColor: '#E53935',
  },
  errorText: { color: '#C62828', fontSize: 13 },

  btn: {
    backgroundColor: '#FF6B00', padding: 16, borderRadius: 12,
    alignItems: 'center', marginTop: 4,
  },
  btnLoading: { backgroundColor: '#E05500' },
  btnRow:     { flexDirection: 'row', alignItems: 'center' },
  spinner:    { marginRight: 10 },
  btnText:    { color: '#fff', fontSize: 16, fontWeight: 'bold' },

  switchBtn:      { marginTop: 16, alignItems: 'center' },
  switchDisabled: { opacity: 0.4 },
  switchText:     { color: '#FF6B00', fontSize: 14 },
});

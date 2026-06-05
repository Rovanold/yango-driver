import React, { useEffect, useRef } from 'react';
import { View, Text, StyleSheet, StatusBar, Animated, Easing } from 'react-native';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider, useAuth } from './src/context/AuthContext';
import AuthScreen    from './src/screens/AuthScreen';
import DriverScreen  from './src/screens/DriverScreen';
import EzechielScreen from './src/screens/EzechielScreen';
import FirstAidScreen from './src/screens/FirstAidScreen';
import { setupNotifications } from './src/services/notifications';

const Stack = createNativeStackNavigator();
const Tab   = createBottomTabNavigator();

// ─── Animation de chargement ──────────────────────────────────────────────────
function LoadingScreen() {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.3, duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1,   duration: 700, easing: Easing.inOut(Easing.ease), useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);

  return (
    <View style={styles.loader}>
      <Animated.Text style={[styles.loaderIcon, { transform: [{ scale: pulse }] }]}>🚗</Animated.Text>
      <Text style={styles.loaderTitle}>Yango Driver</Text>
      <Text style={styles.loaderSub}>Connexion en cours...</Text>
    </View>
  );
}

// ─── Onglets principaux ───────────────────────────────────────────────────────
function MainTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarActiveTintColor: '#FF6B00',
        tabBarInactiveTintColor: '#666',
        tabBarLabelStyle: styles.tabLabel,
      }}
    >
      <Tab.Screen
        name="Course"
        component={DriverScreen}
        options={{
          tabBarIcon: ({ color, focused }) => (
            <Text style={{ fontSize: focused ? 26 : 22 }}>🚗</Text>
          ),
          tabBarLabel: 'Course',
        }}
      />
      <Tab.Screen
        name="Ezechiel"
        component={EzechielScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 26 : 22 }}>🏥</Text>
          ),
          tabBarLabel: 'Urgences',
        }}
      />
      <Tab.Screen
        name="Secours"
        component={FirstAidScreen}
        options={{
          tabBarIcon: ({ focused }) => (
            <Text style={{ fontSize: focused ? 26 : 22 }}>🩺</Text>
          ),
          tabBarLabel: 'Secours',
        }}
      />
    </Tab.Navigator>
  );
}

// ─── Navigateur racine ────────────────────────────────────────────────────────
function AppNavigator() {
  const { user, loading } = useAuth();

  useEffect(() => {
    setupNotifications().catch(() => {});
  }, []);

  if (loading) return <LoadingScreen />;

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'fade' }}>
        {!user ? (
          <Stack.Screen name="Auth" component={AuthScreen} />
        ) : (
          <Stack.Screen name="Main" component={MainTabs} />
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <StatusBar backgroundColor="#1A1A2E" barStyle="light-content" />
      <AuthProvider>
        <AppNavigator />
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loader: {
    flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#1A1A2E', gap: 12,
  },
  loaderIcon:  { fontSize: 64 },
  loaderTitle: { fontSize: 28, fontWeight: 'bold', color: '#FF6B00' },
  loaderSub:   { fontSize: 14, color: '#888' },

  tabBar: {
    backgroundColor: '#1A1A2E',
    borderTopColor: '#2A2A3E',
    borderTopWidth: 1,
    height: 64,
    paddingBottom: 8,
    paddingTop: 6,
  },
  tabLabel: { fontSize: 11, fontWeight: '600' },
});

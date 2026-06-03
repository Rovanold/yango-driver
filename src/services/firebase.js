import { initializeApp, getApps, getApp } from 'firebase/app';
import { initializeAuth, getAuth, getReactNativePersistence } from 'firebase/auth';
import { initializeFirestore, getFirestore } from 'firebase/firestore';
import AsyncStorage from '@react-native-async-storage/async-storage';

const firebaseConfig = {
  apiKey: "AIzaSyATwNbkv9kEPRp7EPMacz_Y-4-od8HuDLo",
  authDomain: "yango-mobile.firebaseapp.com",
  projectId: "yango-mobile",
  storageBucket: "yango-mobile.firebasestorage.app",
  messagingSenderId: "241327066740",
  appId: "1:241327066740:web:e12e8e807d85c928c8cb21"
};

const isNew = getApps().length === 0;
const app = isNew ? initializeApp(firebaseConfig) : getApp();

export const auth = isNew
  ? initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) })
  : getAuth(app);

// experimentalForceLongPolling évite les problèmes WebSocket/gRPC dans React Native
export const db = isNew
  ? initializeFirestore(app, { experimentalForceLongPolling: true })
  : getFirestore(app);

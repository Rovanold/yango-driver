import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Linking, SafeAreaView,
} from 'react-native';

const SECTIONS = [
  {
    id: 'rcp',
    icon: '❤️',
    title: 'Réanimation cardio-pulmonaire (RCP)',
    color: '#E53935',
    steps: [
      'Vérifiez que la personne est consciente : secouez-la doucement, appelez-la.',
      'Si inconsciente : appelez le 15 (SAMU) ou le 18 (pompiers) IMMÉDIATEMENT.',
      'Allongez la victime sur le dos sur une surface dure.',
      'Inclinez la tête en arrière, soulevez le menton pour dégager les voies aériennes.',
      '30 compressions thoraciques : mains croisées au centre du sternum, enfoncez 5–6 cm au rythme de 100/min.',
      '2 insufflations bouche-à-bouche après les 30 compressions.',
      'Répétez jusqu\'à l\'arrivée des secours ou que la victime respire.',
    ],
  },
  {
    id: 'etouffement',
    icon: '🫁',
    title: 'Étouffement / Obstruction',
    color: '#FF6B00',
    steps: [
      'Demandez : "Vous étouffez ?"',
      'Si la personne peut tousser : encouragez-la à tousser fort.',
      'Si elle ne peut plus parler ni tousser : 5 tapes vigoureuses dans le dos (entre les omoplates).',
      'Manœuvre de Heimlich : mettez-vous derrière, entourez sa taille, poing sous le sternum, 5 poussées sèches vers le haut.',
      'Alternez tapes et Heimlich jusqu\'à dégagement ou perte de conscience.',
      'Si elle perd conscience : commencez la RCP et appelez le 15.',
    ],
  },
  {
    id: 'brulures',
    icon: '🔥',
    title: 'Brûlures',
    color: '#F57C00',
    steps: [
      'Refroidissez immédiatement sous eau froide (15–20°C) pendant 15 min minimum.',
      'Ne percez PAS les cloques.',
      'Ne mettez PAS de beurre, dentifrice ou crème.',
      'Retirez bijoux/vêtements autour de la brûlure (sauf s\'ils collent).',
      'Couvrez avec un linge propre non pelucheux ou film alimentaire.',
      'Appelez le 15 si la brûlure est étendue (> paume de main), profonde ou au visage.',
    ],
  },
  {
    id: 'hemorragie',
    icon: '🩸',
    title: 'Hémorragie / Saignement grave',
    color: '#C62828',
    steps: [
      'Appuyez FORT sur la plaie avec un tissu propre ou vos mains.',
      'Maintenez la pression sans relâcher pendant 10 min minimum.',
      'Si la plaie est à un membre : surélevez-le au-dessus du cœur.',
      'Garrot si saignement incoercible d\'un membre : serrez 5 cm au-dessus, notez l\'heure.',
      'Ne retirez PAS un objet planté dans la plaie.',
      'Allongez la victime, couvrez-la, appelez le 15.',
    ],
  },
  {
    id: 'fracture',
    icon: '🦴',
    title: 'Fracture / Entorse',
    color: '#1565C0',
    steps: [
      'Ne bougez PAS le membre blessé.',
      'Immobilisez-le dans la position où il se trouve (attelles improvisées avec planches/carton).',
      'Appliquez de la glace enveloppée dans un tissu (20 min max).',
      'Si fracture ouverte (os visible) : couvrez sans appuyer, appelez le 15 immédiatement.',
      'Surveillez les signes de choc (pâleur, sueurs, pouls rapide).',
      'Ne donnez rien à boire/manger (risque d\'opération).',
    ],
  },
  {
    id: 'malaise',
    icon: '😵',
    title: 'Malaise / Perte de conscience',
    color: '#6A1B9A',
    steps: [
      'Appelez la personne, secouez-la doucement.',
      'Si elle ne répond pas mais respire : position latérale de sécurité (PLS) — sur le côté.',
      'Si elle ne respire pas : commencez la RCP et appelez le 15.',
      'Si consciente mais pâle/sueur : allongez-la, surélevez les jambes.',
      'Ne laissez jamais la personne seule.',
      'Appelez le 15 si le malaise dure ou si vous avez un doute.',
    ],
  },
];

export default function FirstAidScreen() {
  const [expanded, setExpanded] = useState(null);

  const toggle = (id) => setExpanded(prev => prev === id ? null : id);

  return (
    <SafeAreaView style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🩺 Premiers Secours</Text>
        <Text style={styles.headerSub}>Guides d'urgence — Yango Driver</Text>
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {/* Numéros d'urgence */}
        <View style={styles.emergencyCard}>
          <Text style={styles.emergencyTitle}>🚨 Numéros d'urgence</Text>
          <View style={styles.numbersRow}>
            {[
              { label: 'SAMU', number: '15', color: '#E53935' },
              { label: 'Pompiers', number: '18', color: '#FF6B00' },
              { label: 'Police', number: '17', color: '#1565C0' },
              { label: 'Urgences', number: '112', color: '#6A1B9A' },
            ].map(n => (
              <TouchableOpacity
                key={n.number}
                style={[styles.numberBtn, { backgroundColor: n.color }]}
                onPress={() => Linking.openURL(`tel:${n.number}`)}
              >
                <Text style={styles.numberDigit}>{n.number}</Text>
                <Text style={styles.numberLabel}>{n.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* Sections dépliables */}
        {SECTIONS.map(s => (
          <TouchableOpacity
            key={s.id}
            style={[styles.card, { borderLeftColor: s.color }]}
            onPress={() => toggle(s.id)}
            activeOpacity={0.8}
          >
            <View style={styles.cardHeader}>
              <Text style={styles.cardIcon}>{s.icon}</Text>
              <Text style={styles.cardTitle}>{s.title}</Text>
              <Text style={[styles.chevron, { color: s.color }]}>
                {expanded === s.id ? '▲' : '▼'}
              </Text>
            </View>

            {expanded === s.id && (
              <View style={styles.stepsContainer}>
                {s.steps.map((step, i) => (
                  <View key={i} style={styles.step}>
                    <View style={[styles.stepNum, { backgroundColor: s.color }]}>
                      <Text style={styles.stepNumText}>{i + 1}</Text>
                    </View>
                    <Text style={styles.stepText}>{step}</Text>
                  </View>
                ))}
              </View>
            )}
          </TouchableOpacity>
        ))}

        {/* Règle d'or */}
        <View style={styles.goldenRule}>
          <Text style={styles.goldenTitle}>⭐ Règle d'or</Text>
          <Text style={styles.goldenText}>
            Protéger · Alerter · Secourir{'\n'}
            Protégez la scène, appelez les secours, puis agissez.{'\n'}
            Ne prenez jamais de risque pour vous-même.
          </Text>
        </View>

        <View style={{ height: 20 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#111122' },

  header: {
    backgroundColor: '#1A1A2E',
    paddingHorizontal: 20, paddingTop: 16, paddingBottom: 16,
    borderBottomWidth: 1, borderBottomColor: '#2A2A3E',
  },
  headerTitle: { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  headerSub:   { color: '#888', fontSize: 12, marginTop: 2 },

  content: { padding: 16 },

  emergencyCard: {
    backgroundColor: '#1E1E2E', borderRadius: 16, padding: 16, marginBottom: 16,
    borderWidth: 1, borderColor: '#E53935',
  },
  emergencyTitle: { color: '#E53935', fontWeight: 'bold', fontSize: 15, marginBottom: 12 },
  numbersRow:    { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  numberBtn:     { flex: 1, borderRadius: 12, alignItems: 'center', paddingVertical: 10 },
  numberDigit:   { color: '#fff', fontSize: 20, fontWeight: 'bold' },
  numberLabel:   { color: 'rgba(255,255,255,0.8)', fontSize: 10, marginTop: 2 },

  card: {
    backgroundColor: '#1E1E2E', borderRadius: 14, padding: 16, marginBottom: 10,
    borderLeftWidth: 4,
  },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cardIcon:   { fontSize: 24 },
  cardTitle:  { flex: 1, color: '#E0E0E0', fontSize: 14, fontWeight: '600' },
  chevron:    { fontSize: 12, fontWeight: 'bold' },

  stepsContainer: { marginTop: 14, gap: 10 },
  step:       { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  stepNum:    { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', flexShrink: 0, marginTop: 1 },
  stepNumText:{ color: '#fff', fontSize: 12, fontWeight: 'bold' },
  stepText:   { flex: 1, color: '#ccc', fontSize: 13, lineHeight: 19 },

  goldenRule: {
    backgroundColor: '#2A2000', borderRadius: 14, padding: 16, marginTop: 6,
    borderWidth: 1, borderColor: '#FFD600',
  },
  goldenTitle: { color: '#FFD600', fontWeight: 'bold', fontSize: 15, marginBottom: 8 },
  goldenText:  { color: '#E0CC80', fontSize: 13, lineHeight: 20 },
});

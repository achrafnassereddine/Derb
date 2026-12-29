import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, ScrollView, Pressable, Animated } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import { useAppTheme } from '../src/theme';

const ONBOARDING_STORAGE_KEY = 'derb_onboarding_complete';

const OnboardingScreen = () => {
  const [completed, setCompleted] = useState(false);
  const [slide, setSlide] = useState(0);
  const theme = useAppTheme();

  const styles = StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: '#fff',
    },
    wrapper: {
      flex: 1,
      padding: 30,
    },
    scroll: {
      flexGrow: 1,
      paddingHorizontal: 20,
    },
    slideContainer: {
      padding: 40,
      justifyContent: 'center',
    },
    accentBar: {
      width: 60,
      height: 6,
      backgroundColor: theme.primary,
      marginBottom: 30,
      alignSelf: 'center',
    },
    title: {
      fontSize: 32,
      fontWeight: '800',
      color: theme.text,
      textAlign: 'center',
      marginBottom: 20,
    },
    body: {
      fontSize: 18,
      color: theme.textMuted,
      textAlign: 'center',
      lineHeight: 24,
      marginBottom: 40,
    },
    pagination: {
      flexDirection: 'row',
      justifyContent: 'center',
      marginTop: 40,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      marginRight: 8,
      backgroundColor: theme.textMuted,
    },
    activeDot: {
      width: 12,
      height: 12,
      backgroundColor: theme.primary,
    },
    dotText: {
      fontSize: 12,
      color: theme.text,
    },
    prevBtn: {
      paddingVertical: 12,
      paddingHorizontal: 20,
      backgroundColor: theme.surfaceMuted,
      borderRadius: 20,
    },
    prevBtnText: {
      color: theme.text,
      fontSize: 14,
    },
    nextBtn: {
      paddingVertical: 12,
      paddingHorizontal: 20,
      backgroundColor: theme.primary,
      borderRadius: 20,
    },
    nextBtnText: {
      color: '#fff',
      fontSize: 14,
      fontWeight: '600',
    },
  });

  // Check if onboarding was already completed
  useEffect(() => {
    (async () => {
      try {
        const stored = await SecureStore.getItemAsync(ONBOARDING_STORAGE_KEY);
        if (stored === 'true') {
          setCompleted(true);
        }
      } catch {
        // If storage unavailable, default to showing onboarding
      }
    })();
  }, []);

  // Mark onboarding as completed
  const markCompleted = async () => {
    await SecureStore.setItemAsync(ONBOARDING_STORAGE_KEY, 'true');
    setCompleted(true);
  };

  const slides = [
    {
      title: 'Bienvenue dans DERB',
      body: 'Signalez les obstacles sur votre parcours piéton et aidez les autres marcheurs de Casablanca.',
      accent: theme.primary,
    },
    {
      title: 'Comparer vos itinéraires',
      body: 'Choisissez entre le trajet le plus rapide ou le plus confortable (evitez les signalements actifs).',
      accent: theme.primary,
    },
    {
      title: 'Choisissez votre langue',
      body: 'Select French, English, or العربية (Arabic RTL). The app memorizes your choice.',
      accent: theme.primary,
    },
    {
      title: 'Confidentialite et loi 09-08',
      body: 'Your location is only used during app usage. No travel history is recorded. Moroccan CNDP Law 09-08 compliance.',
      accent: theme.primary,
    },
  ];

  if (completed) {
    // Mark completed and navigate after delay
    const markCompleted = async () => {
      await SecureStore.setItemAsync(ONBOARDING_STORAGE_KEY, 'true');
      setCompleted(true);
    };
    markCompleted();
    setTimeout(() => setCompleted(true), 1500);
    return null;
  }

  const currentSlide = slides[slide];

  return (
    <View style={styles.container}>
      <View style={styles.wrapper}>
        <ScrollView
          contentContainerStyle={styles.scroll}
        >
          <View style={styles.slideContainer}>
            <View style={styles.accentBar} />
            <Text style={styles.title}>{currentSlide.title}</Text>
            <Text style={styles.body}>{currentSlide.body}</Text>
          </View>

          <View style={styles.pagination}>
            {slides.map((_, index) => (
              <Pressable
                key={index}
                style={[styles.dot, slide === index ? styles.activeDot : null]}
                onPress={() => setSlide(index)}
              >
                <Text style={styles.dotText}>{index + 1}</Text>
              </Pressable>
            ))}
          </View>
        </ScrollView>

        <View style={{ paddingTop: 30 }}>
          <Pressable
            style={styles.prevBtn}
            onPress={() => {
              if (slide > 0) setSlide(slide - 1);
            }}
          >
            <Text style={styles.prevBtnText}>Précédent</Text>
          </Pressable>

          <Pressable
            style={styles.nextBtn}
            onPress={() => {
              if (slide < slides.length - 1) setSlide(slide + 1);
              else markCompleted();
            }}
          >
            <Text style={styles.nextBtnText}>
              {slide === slides.length - 1 ? 'Commencer' : 'Suivant'}
            </Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
};
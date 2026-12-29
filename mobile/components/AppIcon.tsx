import React from 'react';
import { type ColorValue, StyleSheet, View } from 'react-native';

export type IconName =
  | 'map'
  | 'route'
  | 'plus'
  | 'person'
  | 'location'
  | 'alert'
  | 'offline'
  | 'refresh'
  | 'check'
  | 'swap';

export function AppIcon({
  name,
  color,
  size = 22,
}: {
  name: IconName;
  color: ColorValue;
  size?: number;
}) {
  const s = size;

  if (name === 'plus') {
    return (
      <View
        style={[
          styles.centered,
          {
            width: s,
            height: s,
            borderRadius: s / 2,
            borderWidth: 2,
            borderColor: color,
          },
        ]}
      >
        <View style={{ position: 'absolute', width: s * 0.48, height: 2, backgroundColor: color, borderRadius: 1 }} />
        <View style={{ position: 'absolute', width: 2, height: s * 0.48, backgroundColor: color, borderRadius: 1 }} />
      </View>
    );
  }

  if (name === 'person') {
    return (
      <View style={[styles.centered, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.36,
            height: s * 0.36,
            borderRadius: s,
            borderWidth: 2,
            borderColor: color,
            marginBottom: 1,
          }}
        />
        <View
          style={{
            width: s * 0.68,
            height: s * 0.34,
            borderTopLeftRadius: s * 0.34,
            borderTopRightRadius: s * 0.34,
            borderWidth: 2,
            borderBottomWidth: 0,
            borderColor: color,
          }}
        />
      </View>
    );
  }

  if (name === 'location') {
    return (
      <View style={[styles.centered, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.62,
            height: s * 0.62,
            borderRadius: s,
            borderWidth: 2,
            borderColor: color,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View style={{ width: s * 0.22, height: s * 0.22, borderRadius: s, backgroundColor: color }} />
        </View>
      </View>
    );
  }

  if (name === 'offline') {
    return (
      <View
        style={[
          styles.centered,
          {
            width: s,
            height: s,
            borderRadius: s / 2,
            borderWidth: 2,
            borderColor: color,
          },
        ]}
      >
        <View
          style={{
            width: s * 0.88,
            height: 2,
            backgroundColor: color,
            borderRadius: 1,
            transform: [{ rotate: '-45deg' }],
          }}
        />
      </View>
    );
  }

  if (name === 'alert') {
    return (
      <View
        style={[
          styles.centered,
          {
            width: s,
            height: s,
            borderRadius: s / 2,
            borderWidth: 2,
            borderColor: color,
          },
        ]}
      >
        <View style={{ width: 2, height: s * 0.34, backgroundColor: color, borderRadius: 1, marginBottom: 2 }} />
        <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: color }} />
      </View>
    );
  }

  if (name === 'check') {
    return (
      <View style={[styles.centered, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.56,
            height: s * 0.3,
            borderLeftWidth: 2.2,
            borderBottomWidth: 2.2,
            borderColor: color,
            transform: [{ rotate: '-45deg' }, { translateY: -s * 0.08 }],
          }}
        />
      </View>
    );
  }

  if (name === 'refresh') {
    return (
      <View style={[styles.centered, { width: s, height: s }]}>
        <View
          style={{
            width: s * 0.72,
            height: s * 0.72,
            borderRadius: s,
            borderWidth: 2,
            borderColor: color,
            borderTopColor: 'transparent',
            transform: [{ rotate: '45deg' }],
          }}
        />
        <View
          style={{
            position: 'absolute',
            top: s * 0.14,
            right: s * 0.14,
            width: s * 0.26,
            height: s * 0.26,
            borderTopWidth: 2,
            borderRightWidth: 2,
            borderColor: color,
          }}
        />
      </View>
    );
  }

  if (name === 'swap') {
    return (
      <View style={[styles.centered, { width: s, height: s, gap: s * 0.22 }]}>
        <View style={{ width: s * 0.66, height: 2, backgroundColor: color, borderRadius: 1 }}>
          <View
            style={{
              position: 'absolute',
              right: 0,
              top: -s * 0.11,
              width: s * 0.24,
              height: s * 0.24,
              borderTopWidth: 2,
              borderRightWidth: 2,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
        <View style={{ width: s * 0.66, height: 2, backgroundColor: color, borderRadius: 1 }}>
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: -s * 0.11,
              width: s * 0.24,
              height: s * 0.24,
              borderBottomWidth: 2,
              borderLeftWidth: 2,
              borderColor: color,
              transform: [{ rotate: '45deg' }],
            }}
          />
        </View>
      </View>
    );
  }

  if (name === 'route') {
    return (
      <View style={[styles.centered, { width: s, height: s }]}>
        <View
          style={{
            position: 'absolute',
            top: 2,
            left: 2,
            width: 6,
            height: 6,
            borderRadius: 3,
            backgroundColor: color,
          }}
        />
        <View
          style={{
            width: s * 0.62,
            height: 2,
            backgroundColor: color,
            transform: [{ rotate: '45deg' }],
            borderRadius: 1,
          }}
        />
        <View
          style={{
            position: 'absolute',
            bottom: 2,
            right: 2,
            width: 6,
            height: 6,
            borderRadius: 3,
            borderWidth: 2,
            borderColor: color,
          }}
        />
      </View>
    );
  }

  return (
    <View
      style={{
        width: s * 0.86,
        height: s * 0.72,
        borderWidth: 2,
        borderColor: color,
        borderRadius: 4,
        flexDirection: 'row',
        overflow: 'hidden',
      }}
    >
      <View style={{ flex: 1, borderRightWidth: 1.5, borderColor: color }} />
      <View style={{ flex: 1, borderRightWidth: 1.5, borderColor: color }} />
      <View style={{ flex: 1 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  centered: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
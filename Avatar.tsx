import React, { useState, useCallback } from 'react';
import { Image, StyleSheet, View, Text } from 'react-native';
import { theme } from '@/lib/theme';

type AvatarProps = {
  url?: string | null;
  name: string;
  size?: number;
  online?: boolean;
};

const COLORS = [
  '#7C5CE0',
  '#5C8DE0',
  '#E06B9C',
  '#3DD68C',
  '#F4B740',
  '#E05C5C',
  '#9B7BFF',
  '#4FB8D6',
];

function colorForName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = name.charCodeAt(i) + ((hash << 5) - hash);
  }
  return COLORS[Math.abs(hash) % COLORS.length];
}

function initials(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return '?';
  const parts = trimmed.split(/\s+/);
  if (parts.length >= 2) {
    return (parts[0][0] + parts[1][0]).toUpperCase();
  }
  return trimmed.slice(0, 2).toUpperCase();
}

export function Avatar({ url, name, size = 48, online }: AvatarProps) {
  const [errored, setErrored] = useState(false);
  const showImage = url && !errored;
  const color = colorForName(name);

  const onError = useCallback(() => setErrored(true), []);

  const dotSize = Math.max(10, Math.round(size * 0.28));
  const dotPos = size - dotSize - 2;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      {showImage ? (
        <Image
          source={{ uri: url as string }}
          style={[styles.image, { width: size, height: size, borderRadius: size / 2 }]}
          onError={onError}
        />
      ) : (
        <View
          style={[
            styles.fallback,
            { width: size, height: size, borderRadius: size / 2, backgroundColor: color },
          ]}
        >
          <Text style={[styles.initials, { fontSize: size * 0.4 }]}>{initials(name)}</Text>
        </View>
      )}
      {online !== undefined && (
        <View
          style={[
            styles.dot,
            {
              width: dotSize,
              height: dotSize,
              borderRadius: dotSize / 2,
              backgroundColor: online ? theme.status.online : theme.status.offline,
              borderColor: theme.bg.deep,
              top: dotPos,
              left: dotPos,
            },
          ]}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
  },
  image: {
    backgroundColor: theme.bg.panel,
  },
  fallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  dot: {
    position: 'absolute',
    borderWidth: 2,
  },
});

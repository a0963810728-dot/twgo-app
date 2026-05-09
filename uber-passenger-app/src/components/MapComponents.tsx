import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

type MapFallbackProps = {
  children?: React.ReactNode;
  style?: any;
  [key: string]: any;
};

export default function MapView({ style }: MapFallbackProps) {
  return (
    <View style={[style, styles.fallback]}>
      <Text style={styles.title}>地圖功能僅支援手機 App</Text>
      <Text style={styles.text}>請使用 Expo Go 的 iOS / Android 版本查看定位與路線。</Text>
    </View>
  );
}

export function Marker(_props: any) {
  return null;
}

export function Polyline(_props: any) {
  return null;
}

const styles = StyleSheet.create({
  fallback: { alignItems: 'center', justifyContent: 'center', backgroundColor: '#f3f4f6', padding: 24 },
  title: { color: '#111827', fontSize: 18, fontWeight: '900', marginBottom: 8, textAlign: 'center' },
  text: { color: '#6b7280', fontSize: 14, lineHeight: 20, textAlign: 'center' },
});
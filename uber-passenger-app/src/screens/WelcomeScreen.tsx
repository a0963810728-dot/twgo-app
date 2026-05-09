import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { LinearGradient } from 'expo-linear-gradient';
import * as Location from 'expo-location';
import MapView, { Marker } from '../components/MapComponents';
import type { Region } from 'react-native-maps';
import { useAuth } from '../context/AuthContext';

const appLogo = require('../../logo.png');
const fallbackRegion: Region = {
  latitude: 25.033964,
  longitude: 121.564468,
  latitudeDelta: 0.015,
  longitudeDelta: 0.015,
};

const quickDestinations = [
  { id: 'd1', title: '台北車站', subtitle: '中正區忠孝西路一段', keyword: '台北車站' },
  { id: 'd2', title: '松山機場', subtitle: '松山區敦化北路 340-9 號', keyword: '松山機場' },
  { id: 'd3', title: '桃園機場 T1', subtitle: '大園區航站南路 9 號', keyword: '桃園機場第一航廈' },
];

type DestinationCandidate = {
  id: string;
  title: string;
  address: string;
  coordinate?: { latitude: number; longitude: number };
};

export default function WelcomeScreen({ navigation }: any) {
  const { currentUser, logout } = useAuth();
  const [searchQuery, setSearchQuery] = useState('');
  const [lastSearchQuery, setLastSearchQuery] = useState('');
  const [region, setRegion] = useState<Region>(fallbackRegion);
  const [locationDenied, setLocationDenied] = useState(false);
  const [isRouting, setIsRouting] = useState(false);
  const [destinationCandidates, setDestinationCandidates] = useState<DestinationCandidate[]>([]);

  const roleLabel = currentUser?.role === 'ADMIN' ? '管理端' : currentUser?.role === 'DRIVER' ? '司機端' : '乘客端';

  useEffect(() => {
    let mounted = true;

    const loadCurrentLocation = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (!mounted) {
          return;
        }

        if (status !== 'granted') {
          setLocationDenied(true);
          return;
        }

        const current = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        });

        if (!mounted) {
          return;
        }

        setRegion({
          latitude: current.coords.latitude,
          longitude: current.coords.longitude,
          latitudeDelta: 0.012,
          longitudeDelta: 0.012,
        });
      } catch {
        if (mounted) {
          setLocationDenied(true);
        }
      }
    };

    loadCurrentLocation();

    return () => {
      mounted = false;
    };
  }, []);

  const resolvePickupAddress = async () => {
    try {
      const { latitude, longitude } = region;
      const url = `https://nominatim.openstreetmap.org/reverse?lat=${latitude}&lon=${longitude}&format=json&addressdetails=1`;
      const response = await fetch(url, {
        headers: { 'Accept-Language': 'zh-TW,zh', 'User-Agent': 'UberPassengerApp/1.0' },
      });

      if (!response.ok) {
        return '目前位置';
      }

      const data: {
        display_name?: string;
        address?: {
          city?: string;
          county?: string;
          suburb?: string;
          neighbourhood?: string;
          road?: string;
          house_number?: string;
        };
      } = await response.json();

      if (!data.address) {
        return data.display_name?.split(',').slice(0, 3).join(',') || '目前位置';
      }

      const addr = data.address;
      return [
        addr.city ?? addr.county,
        addr.suburb ?? addr.neighbourhood,
        addr.road,
        addr.house_number,
      ].filter(Boolean).join('') || '目前位置';
    } catch {
      return '目前位置';
    }
  };

  const handleConfirmDestination = async (candidate: DestinationCandidate) => {
    setIsRouting(true);

    try {
      const pickupAddress = await resolvePickupAddress();
      const pickupCoordinate = { latitude: region.latitude, longitude: region.longitude };

      // 判斷客戶原始輸入是否含有門牌/巷弄
      const originalQuery = lastSearchQuery.trim();
      const hasStreetNumber = /[0-9０-９]+\s*[號之巷弄樓]/.test(originalQuery);
      const isNearbyCandidate = candidate.title.startsWith('附近：');
      const cleanTitle = candidate.title.replace(/^附近：/, '');

      let dropoffLabel: string;
      if (isNearbyCandidate && hasStreetNumber) {
        // 客戶輸入有門牌但選了附近地標 → 保留原始門牌地址並標注附近地標
        dropoffLabel = `${originalQuery}（近${cleanTitle}）`;
      } else if (candidate.address && candidate.address !== cleanTitle) {
        dropoffLabel = `${cleanTitle}（${candidate.address}）`;
      } else {
        dropoffLabel = candidate.address || cleanTitle;
      }

      navigation.navigate('CreateCustomerOrder', {
        prefill: {
          pickup: pickupAddress,
          dropoff: dropoffLabel,
          pickupCoordinate,
          dropoffCoordinate: candidate.coordinate,
          serviceType: '用戶叫車',
          note: `首頁快速叫車：${dropoffLabel}`,
        },
      });
      setDestinationCandidates([]);
    } catch {
      Alert.alert('定位提醒', '建立訂單失敗，請稍後再試。');
    } finally {
      setIsRouting(false);
    }
  };

  const handleQuickRide = async (keyword?: string) => {
    if (isRouting) {
      return;
    }

    const query = (keyword ?? searchQuery).trim();

    if (!query) {
      Alert.alert('提醒', '請先輸入目的地，例如：西門町。');
      return;
    }

    setLastSearchQuery(query);
    setIsRouting(true);

    try {
      type NominatimItem = {
        place_id: string;
        display_name: string;
        lat: string;
        lon: string;
        name?: string;
        address?: {
          city?: string;
          county?: string;
          suburb?: string;
          neighbourhood?: string;
          road?: string;
          house_number?: string;
        };
      };

      const fetchNominatim = async (q: string, extraParams = ''): Promise<NominatimItem[]> => {
        const url = `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=5&addressdetails=1&namedetails=1${extraParams}`;
        const res = await fetch(url, {
          headers: { 'Accept-Language': 'zh-TW,zh', 'User-Agent': 'UberPassengerApp/1.0' },
        });
        if (!res.ok) return [];
        return res.json();
      };

      // 嘗試從輸入中拆出「路名」部分（去掉門牌號數字）
      const streetMatch = query.match(/^(.*?路|.*?街|.*?巷|.*?弄|.*?大道|.*?boulevard)/);
      const streetOnly = streetMatch ? streetMatch[0].trim() : null;

      // 第一輪：精確搜尋（限台灣）
      let mainResults = await fetchNominatim(query, '&countrycodes=tw');

      // 第二輪 fallback：加「台灣」前綴
      if (!mainResults.length && !query.startsWith('台灣')) {
        mainResults = await fetchNominatim(`台灣 ${query}`, '&countrycodes=tw');
      }

      // 第三輪 fallback：不限國家
      if (!mainResults.length) {
        mainResults = await fetchNominatim(`台灣 ${query}`);
      }

      // 同步搜尋「同路名附近地標」（讓使用者有更多選項）
      const nearbyResults: NominatimItem[] = streetOnly && streetOnly !== query
        ? await fetchNominatim(`台灣 ${streetOnly}`, '&countrycodes=tw')
        : [];

      // 合併，去除重複座標
      const merged = [...mainResults, ...nearbyResults];
      const seen = new Set<string>();
      const deduped = merged.filter(item => {
        const key = `${parseFloat(item.lat).toFixed(4)},${parseFloat(item.lon).toFixed(4)}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }).slice(0, 6);

      if (!deduped.length) {
        Alert.alert(
          '找不到地點',
          '建議：\n• 加上縣市，例如「台北市新湖二路345號」\n• 或直接輸入地標名稱，例如「松山機場」',
        );
        return;
      }

      const buildCandidate = (item: NominatimItem, isNearby = false): DestinationCandidate => {
        const addr = item.address;
        const fullAddress = addr
          ? [addr.city ?? addr.county, addr.suburb ?? addr.neighbourhood, addr.road, addr.house_number]
              .filter(Boolean).join('')
          : item.display_name.split(',').slice(0, 4).join(',').trim();

        const poiName = item.name;
        const streetTitle = addr ? [addr.road, addr.house_number].filter(Boolean).join('') : null;
        const rawTitle = poiName || streetTitle || item.display_name.split(',')[0].trim();
        const title = isNearby && !poiName ? `附近：${rawTitle}` : rawTitle;

        return {
          id: item.place_id,
          title,
          address: fullAddress || item.display_name,
          coordinate: { latitude: parseFloat(item.lat), longitude: parseFloat(item.lon) },
        };
      };

      // 主要結果用 place_id 做 set，判斷哪些是「附近補充」
      const mainIds = new Set(mainResults.map(r => r.place_id));
      const candidates: DestinationCandidate[] = deduped.map(item =>
        buildCandidate(item, !mainIds.has(item.place_id))
      );

      setDestinationCandidates(candidates);

      if (candidates.length === 1) {
        handleConfirmDestination(candidates[0]);
      }
    } catch {
      Alert.alert('定位提醒', '目的地解析失敗，請換個關鍵字再試一次。');
    } finally {
      setIsRouting(false);
    }
  };

  const handleLogout = async () => {
    await logout();
    navigation.replace('Login');
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.hero}>
          <MapView
            style={styles.map}
            region={region}
            scrollEnabled={false}
            zoomEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            showsCompass={false}
            toolbarEnabled={false}
            showsUserLocation={!locationDenied}
          >
            <Marker coordinate={{ latitude: region.latitude, longitude: region.longitude }} />
          </MapView>

          <LinearGradient colors={['rgba(3,7,18,0.22)', 'rgba(3,7,18,0.82)']} style={styles.heroMask}>
            <View style={styles.topRow}>
              <Image source={appLogo} style={styles.logo} />
              <View style={styles.roleTag}>
                <Text style={styles.roleText}>{roleLabel}</Text>
              </View>
            </View>

            <Text style={styles.heroTitle}>今天要去哪裡？</Text>
            <Text style={styles.heroSubtitle}>一鍵叫車、機場接送、包車旅遊，全都在同一個首頁完成。</Text>
            {locationDenied ? <Text style={styles.locationHint}>尚未授權定位，地圖顯示預設位置。</Text> : null}

            <View style={styles.searchCard}>
              <Text style={styles.searchIcon}>⌕</Text>
              <TextInput
                style={styles.searchInput}
                placeholder="輸入機場、車站、景點"
                placeholderTextColor="#6b7280"
                value={searchQuery}
                onChangeText={(value) => {
                  setSearchQuery(value);
                  if (destinationCandidates.length) {
                    setDestinationCandidates([]);
                  }
                }}
                onSubmitEditing={() => handleQuickRide()}
                returnKeyType="search"
              />
            </View>

            <TouchableOpacity style={styles.primaryButton} activeOpacity={0.9} onPress={() => handleQuickRide()}>
              <Text style={styles.primaryButtonText}>{isRouting ? '建立訂單中...' : '立即叫車'}</Text>
              <Text style={styles.primaryArrow}>→</Text>
            </TouchableOpacity>

            {destinationCandidates.length ? (
              <View style={styles.candidatePanel}>
                <Text style={styles.candidateTitle}>請確認目的地</Text>
                {destinationCandidates.map(item => (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.candidateItem}
                    activeOpacity={0.88}
                    onPress={() => handleConfirmDestination(item)}
                  >
                    <Text style={styles.candidateItemMain}>{item.title}</Text>
                    <Text style={styles.candidateItemSub} numberOfLines={1}>{item.address}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </LinearGradient>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>服務入口</Text>
          <View style={styles.serviceGrid}>
            <TouchableOpacity style={styles.serviceCard} onPress={() => navigation.navigate('Home')} activeOpacity={0.88}>
              <View style={[styles.serviceIconWrap, { backgroundColor: '#e0f2fe' }]}>
                <Text style={styles.serviceIcon}>🚗</Text>
              </View>
              <Text style={styles.serviceTitle}>即時叫車</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.serviceCard}
              onPress={() => navigation.navigate('PackageDetail', { packageId: 'airport-transfer' })}
              activeOpacity={0.88}
            >
              <View style={[styles.serviceIconWrap, { backgroundColor: '#ffedd5' }]}>
                <Text style={styles.serviceIcon}>✈️</Text>
              </View>
              <Text style={styles.serviceTitle}>機場接駁</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.serviceCard}
              onPress={() => navigation.navigate('PackageDetail', { packageId: 'charter-tour' })}
              activeOpacity={0.88}
            >
              <View style={[styles.serviceIconWrap, { backgroundColor: '#dcfce7' }]}>
                <Text style={styles.serviceIcon}>⛰️</Text>
              </View>
              <Text style={styles.serviceTitle}>包車旅遊</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.serviceCard}
              onPress={() => navigation.navigate('PackageDetail', { packageId: 'premium-business-car' })}
              activeOpacity={0.88}
            >
              <View style={[styles.serviceIconWrap, { backgroundColor: '#fce7f3' }]}>
                <Text style={styles.serviceIcon}>💼</Text>
              </View>
              <Text style={styles.serviceTitle}>商務專車</Text>
            </TouchableOpacity>
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>常用目的地</Text>
          {quickDestinations.map((item) => (
            <TouchableOpacity key={item.id} style={styles.destinationCard} activeOpacity={0.9} onPress={() => handleQuickRide(item.keyword)}>
              <View style={styles.destinationIcon}>
                <Text style={styles.destinationIconText}>📍</Text>
              </View>
              <View style={styles.destinationBody}>
                <Text style={styles.destinationTitle}>{item.title}</Text>
                <Text style={styles.destinationSubtitle}>{item.subtitle}</Text>
              </View>
              <Text style={styles.destinationArrow}>›</Text>
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.bottomAction} onPress={() => navigation.navigate('MyRides')}>
          <Text style={styles.bottomActionText}>叫車紀錄</Text>
        </TouchableOpacity>

        <TouchableOpacity style={styles.bottomAction} onPress={() => navigation.navigate('CreateCustomerOrder', { prefill: { serviceType: '預約接送' } })}>
          <Text style={styles.bottomActionText}>預約司機</Text>
        </TouchableOpacity>

        {currentUser?.role === 'ADMIN' ? (
          <TouchableOpacity style={styles.bottomAction} onPress={() => navigation.navigate('OrderManagement')}>
            <Text style={styles.bottomActionText}>後台</Text>
          </TouchableOpacity>
        ) : null}

        <TouchableOpacity style={styles.bottomAction} onPress={handleLogout}>
          <Text style={styles.bottomActionText}>切換</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f3f4f6',
  },
  scrollContent: {
    paddingBottom: 120,
  },
  hero: {
    minHeight: 360,
    marginHorizontal: 16,
    marginTop: 10,
    borderRadius: 26,
    overflow: 'hidden',
    backgroundColor: '#111827',
  },
  map: {
    ...StyleSheet.absoluteFillObject,
  },
  heroMask: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 18,
    justifyContent: 'flex-end',
  },
  topRow: {
    position: 'absolute',
    left: 18,
    right: 18,
    top: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  logo: {
    width: 120,
    height: 48,
    resizeMode: 'contain',
  },
  roleTag: {
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  roleText: {
    color: '#111827',
    fontSize: 12,
    fontWeight: '800',
  },
  heroTitle: {
    color: '#ffffff',
    fontSize: 30,
    fontWeight: '900',
    marginBottom: 8,
    lineHeight: 36,
  },
  heroSubtitle: {
    color: 'rgba(255,255,255,0.88)',
    fontSize: 14,
    lineHeight: 22,
    marginBottom: 14,
  },
  locationHint: {
    color: '#fde68a',
    fontSize: 12,
    marginBottom: 10,
    fontWeight: '600',
  },
  searchCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f9fafb',
    borderRadius: 15,
    paddingHorizontal: 14,
    height: 52,
    marginBottom: 10,
  },
  searchIcon: {
    fontSize: 18,
    marginRight: 8,
    color: '#4b5563',
  },
  searchInput: {
    flex: 1,
    fontSize: 16,
    color: '#111827',
  },
  primaryButton: {
    backgroundColor: '#ff5a5f',
    borderRadius: 15,
    height: 50,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'space-between',
    flexDirection: 'row',
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  primaryArrow: {
    color: '#ffffff',
    fontSize: 22,
    fontWeight: '900',
  },
  candidatePanel: {
    marginTop: 10,
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 12,
    padding: 10,
  },
  candidateTitle: {
    color: '#111827',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  candidateItem: {
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 8,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    backgroundColor: '#ffffff',
    marginBottom: 6,
  },
  candidateItemMain: {
    color: '#111827',
    fontSize: 14,
    fontWeight: '700',
  },
  candidateItemSub: {
    color: '#6b7280',
    fontSize: 12,
    marginTop: 2,
  },
  section: {
    marginTop: 20,
    paddingHorizontal: 16,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#111827',
    marginBottom: 12,
  },
  serviceGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  serviceCard: {
    width: '48%',
    backgroundColor: '#ffffff',
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
  },
  serviceIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  serviceIcon: {
    fontSize: 22,
  },
  serviceTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1f2937',
  },
  destinationCard: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    paddingVertical: 12,
    paddingHorizontal: 12,
    marginBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
  },
  destinationIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#f3f4f6',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  destinationIconText: {
    fontSize: 20,
  },
  destinationBody: {
    flex: 1,
  },
  destinationTitle: {
    fontSize: 15,
    color: '#111827',
    fontWeight: '700',
    marginBottom: 2,
  },
  destinationSubtitle: {
    fontSize: 12,
    color: '#6b7280',
  },
  destinationArrow: {
    fontSize: 22,
    color: '#9ca3af',
    marginLeft: 8,
  },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: '#111827',
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingTop: 10,
    paddingBottom: 14,
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
  },
  bottomAction: {
    backgroundColor: '#1f2937',
    borderRadius: 999,
    paddingVertical: 9,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#374151',
  },
  bottomActionText: {
    color: '#f9fafb',
    fontSize: 13,
    fontWeight: '700',
  },
});

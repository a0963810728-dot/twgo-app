import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, Dimensions, Alert, ActivityIndicator, Linking } from 'react-native';
import MapView, { Marker, Polyline } from '../components/MapComponents';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import { useDispatchOrders } from '../context/DispatchContext';
import { DispatchStatus } from '../types/dispatch';

type Coord = { latitude: number; longitude: number };

// OSRM 免費路徑規劃（真實道路），不需 API Key
const fetchOsrmRoute = async (
  from: Coord,
  to: Coord,
): Promise<{ polyline: Coord[]; distanceM: number; durationS: number; nextStep: string } | null> => {
  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${from.longitude},${from.latitude};${to.longitude},${to.latitude}?overview=full&geometries=geojson&steps=true`;
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const data = await res.json();
    const route = data.routes?.[0];
    if (!route) return null;
    const polyline: Coord[] = (route.geometry.coordinates as [number, number][]).map(
      ([lon, lat]) => ({ latitude: lat, longitude: lon }),
    );
    const steps: any[] = route.legs?.[0]?.steps ?? [];
    const nextStep: string = steps[0]?.maneuver?.instruction ?? steps[0]?.name ?? '';
    return { polyline, distanceM: route.distance, durationS: route.duration, nextStep };
  } catch {
    return null;
  }
};

const formatDuration = (seconds: number) => {
  if (seconds < 60) return `${Math.round(seconds)} 秒`;
  const m = Math.round(seconds / 60);
  if (m < 60) return `${m} 分鐘`;
  return `${Math.floor(m / 60)} 小時 ${m % 60} 分`;
};

const formatDistance = (meters: number) => {
  if (meters < 1000) return `${Math.round(meters)} 公尺`;
  return `${(meters / 1000).toFixed(1)} 公里`;
};

export default function ActiveRideScreen({ route, navigation }: any) {
  const { getOrderById, advanceOrder, cancelOrder } = useDispatchOrders();
  const [currentLocation, setCurrentLocation] = useState<Location.LocationObject | null>(null);
  const [currentAddress, setCurrentAddress] = useState('');
  const [locationError, setLocationError] = useState('定位讀取中...');
  const [routePolyline, setRoutePolyline] = useState<Coord[]>([]);
  const [distanceM, setDistanceM] = useState<number | null>(null);
  const [durationS, setDurationS] = useState<number | null>(null);
  const [nextStep, setNextStep] = useState('');
  const [isCentered, setIsCentered] = useState(true);
  const [routeLoading, setRouteLoading] = useState(false);
  const mapRef = useRef<any>(null);
  const lastGeocodeTimeRef = useRef(0);
  const lastRouteTimeRef = useRef(0);
  const cancelledAlertedRef = useRef(false);
  const order = getOrderById(route.params?.orderId) || route.params?.order;

  React.useEffect(() => {
    if (order && order.status === 'CANCELLED' && !cancelledAlertedRef.current) {
      cancelledAlertedRef.current = true;
      Alert.alert('訂單已取消', `訂單 ${order.id} 已被取消${order.cancellationReason ? `（${order.cancellationReason}）` : ''}，將返回派單中心。`, [
        { text: '返回', onPress: () => navigation.navigate('Dispatch') },
      ]);
    }
  }, [order?.status]);

  useEffect(() => {
    let subscription: Location.LocationSubscription | undefined;
    let isMounted = true;

    const formatAddress = (address: Location.LocationGeocodedAddress) => (
      [address.city, address.district, address.street, address.name]
        .filter(Boolean).join('') || address.formattedAddress || '已取得目前位置'
    );

    const updateCurrentAddress = async (location: Location.LocationObject) => {
      const now = Date.now();
      if (now - lastGeocodeTimeRef.current < 6000) return;
      lastGeocodeTimeRef.current = now;
      try {
        const addresses = await Location.reverseGeocodeAsync({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
        });
        if (isMounted) setCurrentAddress(addresses[0] ? formatAddress(addresses[0]) : '已取得目前位置');
      } catch {
        if (isMounted) setCurrentAddress('已取得目前位置');
      }
    };

    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (isMounted) setLocationError('定位權限未開啟，請到手機設定允許定位。');
        return;
      }
      try {
        const location = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if (!isMounted) return;
        setCurrentLocation(location);
        setLocationError('');
        updateCurrentAddress(location);
        subscription = await Location.watchPositionAsync(
          { accuracy: Location.Accuracy.BestForNavigation, distanceInterval: 10, timeInterval: 3000 },
          nextLocation => {
            if (!isMounted) return;
            setCurrentLocation(nextLocation);
            setLocationError('');
            updateCurrentAddress(nextLocation);
          },
        );
      } catch {
        if (isMounted) setLocationError('目前無法取得定位，請確認 GPS 與網路已開啟。');
      }
    })();

    return () => { isMounted = false; subscription?.remove(); };
  }, []);

  if (!order) {
    return (
      <View style={styles.centerContainer}>
        <Text style={styles.statusText}>找不到訂單資料</Text>
        <TouchableOpacity style={styles.backToDispatchButton} onPress={() => navigation.navigate('Dispatch')}>
          <Text style={styles.backToDispatchText}>返回派單中心</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const rideState: DispatchStatus = order.status === 'OPEN' ? 'ASSIGNED' : order.status;
  const fallbackPickup: Coord = { latitude: 25.0478, longitude: 121.5170 };
  const fallbackDropoff: Coord = { latitude: 25.0339, longitude: 121.5644 };
  const pickupCoordinate: Coord = order.pickupCoordinate ?? fallbackPickup;
  const dropoffCoordinate: Coord = order.dropoffCoordinate ?? fallbackDropoff;
  const currentCoordinate: Coord | undefined = currentLocation
    ? { latitude: currentLocation.coords.latitude, longitude: currentLocation.coords.longitude }
    : undefined;
  const targetCoordinate: Coord = rideState === 'IN_TRANSIT' ? dropoffCoordinate : pickupCoordinate;

  // ── 路線更新：每 15 秒或目標改變時重新抓 OSRM ──
  useEffect(() => {
    if (!currentCoordinate) return;
    const now = Date.now();
    if (now - lastRouteTimeRef.current < 15000) return;
    lastRouteTimeRef.current = now;

    let cancelled = false;
    setRouteLoading(true);
    fetchOsrmRoute(currentCoordinate, targetCoordinate).then(result => {
      if (cancelled) return;
      if (result) {
        setRoutePolyline(result.polyline);
        setDistanceM(result.distanceM);
        setDurationS(result.durationS);
        setNextStep(result.nextStep);
      } else {
        // fallback：直線
        setRoutePolyline([currentCoordinate, targetCoordinate]);
      }
      setRouteLoading(false);
    });
    return () => { cancelled = true; };
  }, [
    currentLocation?.coords.latitude,
    currentLocation?.coords.longitude,
    rideState,
  ]);

  // ── 相機跟隨司機位置 + 航向 ──
  useEffect(() => {
    if (!currentLocation || !isCentered || !mapRef.current) return;
    const heading = currentLocation.coords.heading ?? 0;
    mapRef.current.animateCamera({
      center: {
        latitude: currentLocation.coords.latitude,
        longitude: currentLocation.coords.longitude,
      },
      heading: heading > 0 ? heading : 0,
      pitch: 45,
      zoom: 17,
    }, { duration: 600 });
  }, [currentLocation, isCentered]);

  const handleNextState = () => {
    const nextStatus = advanceOrder(order.id);
    // 切換目標後立刻重新拉路線
    lastRouteTimeRef.current = 0;
    if (nextStatus === 'COMPLETED') {
      Alert.alert('訂單完成！', `已成功收取車資 NT$ ${order.amount}，感謝您的辛勞。`, [
        { text: '返回派單大廳', onPress: () => navigation.navigate('Dispatch') },
      ]);
    }
  };

  const handleCancelRide = () => {
    Alert.alert('取消任務 / 乘客未到', '請選擇取消原因，系統會保留紀錄。', [
      { text: '先不要', style: 'cancel' },
      { text: '乘客未到', style: 'destructive', onPress: () => { cancelOrder(order.id, '乘客未到'); navigation.navigate('Dispatch'); } },
      { text: '乘客取消', onPress: () => { cancelOrder(order.id, '乘客取消'); navigation.navigate('Dispatch'); } },
      { text: '司機臨時取消', onPress: () => { cancelOrder(order.id, '司機臨時取消'); navigation.navigate('Dispatch'); } },
    ]);
  };

  const callPassenger = () => {
    if (!order.phone || order.phone.includes('待')) { Alert.alert('沒有電話', '此訂單尚未提供可撥打的乘客電話。'); return; }
    Linking.openURL(`tel:${order.phone}`);
  };

  const messagePassenger = () => navigation.navigate('Chat', { orderId: order.id });

  const openNativeNavigation = () => {
    const coord = rideState === 'IN_TRANSIT' ? dropoffCoordinate : pickupCoordinate;
    const label = rideState === 'IN_TRANSIT' ? order.dropoff : order.pickup;
    const url = `https://maps.google.com/?daddr=${coord.latitude},${coord.longitude}&q=${encodeURIComponent(label)}&directionsmode=driving`;
    Linking.openURL(url).catch(() => Alert.alert('無法開啟地圖', '請確認已安裝 Google Maps。'));
  };

  const recenter = () => {
    setIsCentered(true);
  };

  const getButtonConfig = () => {
    switch (rideState) {
      case 'ASSIGNED':          return { text: '▶ 開始前往上車點', color: '#f59e0b' };
      case 'HEADING_TO_PICKUP': return { text: '✓ 我已抵達上車點', color: '#3b82f6' };
      case 'ARRIVED':           return { text: '🚗 乘客已上車，開始行程', color: '#10b981' };
      case 'IN_TRANSIT':        return { text: '🏁 抵達目的地，結束行程', color: '#8b5cf6' };
      case 'COMPLETED':         return { text: `✓ 已完成收款 NT$ ${order.amount}`, color: '#16a34a' };
      default:                  return { text: '處理中', color: '#6b7280' };
    }
  };

  const statusMessage = () => {
    switch (rideState) {
      case 'ASSIGNED':          return '接單完成';
      case 'HEADING_TO_PICKUP': return '前往上車點';
      case 'ARRIVED':           return '已抵達';
      case 'IN_TRANSIT':        return '行程進行中';
      case 'COMPLETED':         return '行程結束';
      default:                  return '任務處理中';
    }
  };

  const statusColor = () => {
    switch (rideState) {
      case 'ASSIGNED':          return '#f59e0b';
      case 'HEADING_TO_PICKUP': return '#3b82f6';
      case 'ARRIVED':           return '#10b981';
      case 'IN_TRANSIT':        return '#8b5cf6';
      case 'COMPLETED':         return '#16a34a';
      default:                  return '#6b7280';
    }
  };

  const accentColor = statusColor();
  const buttonConfig = getButtonConfig();
  const stepIndex = (['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT', 'COMPLETED'] as DispatchStatus[]).indexOf(rideState);
  const STEPS = [
    { label: '接單', icon: '✓' },
    { label: '前往', icon: '🚗' },
    { label: '抵達', icon: '📍' },
    { label: '行程', icon: '🏁' },
  ];
  const displayPolyline = routePolyline.length >= 2 ? routePolyline : (currentCoordinate ? [currentCoordinate, targetCoordinate] : [pickupCoordinate, dropoffCoordinate]);

  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* ── 全螢幕地圖 ── */}
      <MapView
        ref={mapRef}
        style={styles.map}
        showsUserLocation={true}
        showsMyLocationButton={false}
        showsCompass={false}
        showsTraffic={true}
        rotateEnabled={true}
        pitchEnabled={true}
        onPanDrag={() => setIsCentered(false)}
        initialRegion={{
          latitude: currentCoordinate?.latitude ?? 25.0478,
          longitude: currentCoordinate?.longitude ?? 121.517,
          latitudeDelta: 0.03,
          longitudeDelta: 0.03,
        }}
      >
        {/* 目的地圖釘 */}
        {(['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED'] as DispatchStatus[]).includes(rideState) && (
          <Marker coordinate={pickupCoordinate} title="上車點" description={order.pickup} pinColor="green" />
        )}
        {rideState === 'IN_TRANSIT' && (
          <Marker coordinate={dropoffCoordinate} title="下車點" description={order.dropoff} pinColor="red" />
        )}
        {/* 道路路線 */}
        {displayPolyline.length >= 2 && (
          <Polyline
            coordinates={displayPolyline}
            strokeColor={accentColor}
            strokeWidth={6}
            lineCap="round"
            lineJoin="round"
          />
        )}
      </MapView>

      {/* ── 頂部：下一步指示 ── */}
      <SafeAreaView style={styles.topSafe}>
        <View style={styles.topBar}>
          <TouchableOpacity style={styles.topIconBtn} onPress={() => { if (navigation.canGoBack()) navigation.goBack(); else navigation.navigate('Dispatch'); }}>
            <Text style={styles.topIconText}>‹</Text>
          </TouchableOpacity>

          <View style={[styles.instructionBox, { borderLeftColor: accentColor }]}>
            {nextStep ? (
              <>
                <Text style={styles.instructionLabel}>{statusMessage()}</Text>
                <Text style={styles.instructionText} numberOfLines={2}>{nextStep}</Text>
              </>
            ) : (
              <>
                <Text style={styles.instructionLabel}>{statusMessage()}</Text>
                <Text style={styles.instructionText} numberOfLines={1}>
                  {rideState === 'IN_TRANSIT' ? order.dropoff : order.pickup}
                </Text>
              </>
            )}
          </View>

          <TouchableOpacity style={styles.topIconBtn} onPress={() => navigation.navigate('Dispatch')}>
            <Text style={styles.topSmallText}>派單{'\n'}中心</Text>
          </TouchableOpacity>
        </View>

        {/* ETA 列 */}
        {(distanceM !== null || routeLoading) && (
          <View style={styles.etaBar}>
            {routeLoading ? (
              <ActivityIndicator size="small" color="#fff" />
            ) : (
              <>
                <Text style={styles.etaMain}>{durationS !== null ? formatDuration(durationS) : '—'}</Text>
                <Text style={styles.etaDot}>·</Text>
                <Text style={styles.etaSub}>{distanceM !== null ? formatDistance(distanceM) : ''}</Text>
                <Text style={styles.etaDot}>·</Text>
                <Text style={styles.etaSub}>{rideState === 'IN_TRANSIT' ? '目的地' : '上車點'}</Text>
              </>
            )}
          </View>
        )}
      </SafeAreaView>

      {/* ── 重新置中按鈕 ── */}
      {!isCentered && (
        <TouchableOpacity style={styles.recenterBtn} onPress={recenter}>
          <Text style={styles.recenterIcon}>◎</Text>
        </TouchableOpacity>
      )}

      {/* ── 底部面板 ── */}
      <View style={styles.bottomSheet}>
        {/* 進度條 */}
        <View style={styles.stepsRow}>
          {STEPS.map((step, i) => (
            <React.Fragment key={step.label}>
              <View style={styles.stepItem}>
                <View style={[
                  styles.stepDot,
                  i < stepIndex && styles.stepDotDone,
                  i === stepIndex && { backgroundColor: accentColor, borderColor: accentColor },
                ]}>
                  <Text style={[styles.stepDotText, i <= stepIndex && styles.stepDotTextActive]}>
                    {i < stepIndex ? '✓' : step.icon}
                  </Text>
                </View>
                <Text style={[styles.stepLabel, i === stepIndex && { color: accentColor, fontWeight: '800' }]}>
                  {step.label}
                </Text>
              </View>
              {i < STEPS.length - 1 && (
                <View style={[styles.stepLine, i < stepIndex && { backgroundColor: accentColor }]} />
              )}
            </React.Fragment>
          ))}
        </View>

        {/* 目標地址 + 導航按鈕 */}
        <View style={styles.destinationRow}>
          <View style={[styles.destIconBox, { backgroundColor: accentColor }]}>
            <Text style={styles.destIcon}>{rideState === 'IN_TRANSIT' ? '🏁' : '📍'}</Text>
          </View>
          <View style={styles.destInfo}>
            <Text style={styles.destLabel}>{rideState === 'IN_TRANSIT' ? '目的地' : '上車點'}</Text>
            <Text style={styles.destAddress} numberOfLines={2}>
              {rideState === 'IN_TRANSIT' ? order.dropoff : order.pickup}
            </Text>
          </View>
          <TouchableOpacity style={styles.navBtn} onPress={openNativeNavigation}>
            <Text style={styles.navBtnIcon}>🗺</Text>
            <Text style={styles.navBtnText}>Google</Text>
          </TouchableOpacity>
        </View>

        {/* 乘客資訊列 */}
        <View style={styles.passengerRow}>
          <View style={styles.passengerInfo}>
            <Text style={styles.passengerName}>{order.customerName || '乘客'}</Text>
            <Text style={styles.passengerPhone}>{order.phone}</Text>
          </View>
          <View style={styles.passengerActions}>
            <TouchableOpacity style={styles.circleBtn} onPress={callPassenger}>
              <Text style={styles.circleBtnIcon}>📞</Text>
            </TouchableOpacity>
            <TouchableOpacity style={[styles.circleBtn, { marginLeft: 10 }]} onPress={messagePassenger}>
              <Text style={styles.circleBtnIcon}>💬</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* 主動作按鈕 */}
        <TouchableOpacity
          style={[styles.actionButton, { backgroundColor: rideState === 'COMPLETED' ? '#d1fae5' : accentColor }]}
          onPress={rideState === 'COMPLETED' ? () => navigation.navigate('Dispatch') : handleNextState}
          activeOpacity={0.85}
        >
          <Text style={[styles.actionButtonText, rideState === 'COMPLETED' && { color: '#16a34a' }]}>
            {buttonConfig.text}
          </Text>
        </TouchableOpacity>

        {!['COMPLETED', 'CANCELLED'].includes(rideState) && (
          <TouchableOpacity style={styles.cancelLink} onPress={handleCancelRide}>
            <Text style={styles.cancelLinkText}>取消任務 / 乘客未到</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0f172a' },
  centerContainer: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff', padding: 24 },
  backToDispatchButton: { marginTop: 20, backgroundColor: '#000', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 10 },
  backToDispatchText: { color: '#fff', fontWeight: 'bold' },
  statusText: { fontSize: 18, fontWeight: 'bold', color: '#000' },
  map: { width: Dimensions.get('window').width, height: Dimensions.get('window').height },

  /* ── 頂部安全區 ── */
  topSafe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 10,
    marginTop: 8,
    gap: 8,
  },
  topIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(15,23,42,0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 4,
    elevation: 4,
  },
  topIconText: { color: '#fff', fontSize: 30, lineHeight: 34, fontWeight: '200', marginTop: -2 },
  topSmallText: { color: '#fff', fontSize: 10, fontWeight: '800', textAlign: 'center', lineHeight: 13 },

  /* 下一步指示框 */
  instructionBox: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.9)',
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderLeftWidth: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 5,
  },
  instructionLabel: { color: 'rgba(255,255,255,0.6)', fontSize: 11, fontWeight: '700', marginBottom: 2 },
  instructionText: { color: '#fff', fontSize: 15, fontWeight: '800', lineHeight: 20 },

  /* ETA 列 */
  etaBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 10,
    marginTop: 6,
    backgroundColor: 'rgba(15,23,42,0.82)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 7,
    gap: 6,
  },
  etaMain: { color: '#fbbf24', fontSize: 15, fontWeight: '900' },
  etaDot: { color: 'rgba(255,255,255,0.4)', fontSize: 14 },
  etaSub: { color: 'rgba(255,255,255,0.7)', fontSize: 13, fontWeight: '600' },

  /* 重新置中 */
  recenterBtn: {
    position: 'absolute',
    right: 14,
    bottom: 320,
    zIndex: 30,
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#fff',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 8,
  },
  recenterIcon: { fontSize: 22, color: '#3b82f6' },

  /* ── 底部面板 ── */
  bottomSheet: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: '#fff',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 36,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.14,
    shadowRadius: 16,
    elevation: 16,
  },

  /* 進度條 */
  stepsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    paddingHorizontal: 4,
  },
  stepItem: { alignItems: 'center', flex: 0 },
  stepDot: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    borderWidth: 2,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  stepDotDone: { backgroundColor: '#111827', borderColor: '#111827' },
  stepDotText: { fontSize: 14, color: '#94a3b8' },
  stepDotTextActive: { color: '#fff' },
  stepLabel: { fontSize: 11, color: '#94a3b8', fontWeight: '600', textAlign: 'center' },
  stepLine: { flex: 1, height: 2, backgroundColor: '#e2e8f0', marginBottom: 18, marginHorizontal: 4 },

  /* 目標地址 */
  destinationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    marginBottom: 10,
  },
  destIconBox: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    flexShrink: 0,
  },
  destIcon: { fontSize: 18 },
  destInfo: { flex: 1 },
  destLabel: { fontSize: 11, color: '#6b7280', fontWeight: '700', marginBottom: 2 },
  destAddress: { fontSize: 15, color: '#111827', fontWeight: '700', lineHeight: 20 },
  navBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
    backgroundColor: '#eff6ff',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  navBtnIcon: { fontSize: 18, marginBottom: 2 },
  navBtnText: { fontSize: 10, color: '#1d4ed8', fontWeight: '800' },

  /* 乘客列 */
  passengerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f8fafc',
    borderRadius: 14,
    padding: 12,
    marginBottom: 12,
  },
  passengerInfo: { flex: 1 },
  passengerName: { fontSize: 16, fontWeight: '800', color: '#111827', marginBottom: 2 },
  passengerPhone: { fontSize: 13, color: '#6b7280' },
  passengerActions: { flexDirection: 'row', alignItems: 'center' },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 3,
    elevation: 2,
  },
  circleBtnIcon: { fontSize: 20 },

  /* 主動作按鈕 */
  actionButton: {
    paddingVertical: 17,
    borderRadius: 14,
    alignItems: 'center',
    marginBottom: 10,
  },
  actionButtonText: { color: '#fff', fontSize: 17, fontWeight: '900', letterSpacing: 0.5 },

  /* 取消連結 */
  cancelLink: { alignItems: 'center', paddingVertical: 8 },
  cancelLinkText: { color: '#ef4444', fontSize: 14, fontWeight: '700' },
});

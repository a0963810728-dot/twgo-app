import React, { useState, useEffect } from 'react';
import { StyleSheet, Text, View, Dimensions, ActivityIndicator, Alert, TouchableOpacity, ScrollView } from 'react-native';
import MapView, { Marker } from '../components/MapComponents';
import * as Location from 'expo-location';
import { StatusBar } from 'expo-status-bar';

const padNumber = (value: number) => value.toString().padStart(2, '0');
const formatDate = (value: Date) => `${value.getFullYear()}-${padNumber(value.getMonth() + 1)}-${padNumber(value.getDate())}`;
const formatTime = (value: Date) => `${padNumber(value.getHours())}:${padNumber(value.getMinutes())}`;

const carOptions = {
  economy: { name: '經濟型 (TW-GO X)', serviceType: '即時叫車｜經濟型', eta: 3, price: 150, emoji: '🚗' },
  premium: { name: '尊榮型 (TW-GO Black)', serviceType: '即時叫車｜尊榮型', eta: 5, price: 220, emoji: '🚘' },
  xl: { name: '七人座 (TW-GO XL)', serviceType: '即時叫車｜七人座', eta: 8, price: 320, emoji: '🚙' },
};

export default function HomeScreen({ route, navigation }: any) {
  const [location, setLocation] = useState<Location.LocationObject | null>(null);
  const [currentAddress, setCurrentAddress] = useState('您的目前位置');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [mockCars, setMockCars] = useState<any[]>([]);
  const [selectedCarType, setSelectedCarType] = useState<keyof typeof carOptions>('economy');

  // 從 SearchScreen 接收過來的目的地資料
  const destination = route.params?.destination;

  useEffect(() => {
    let isMounted = true;

    (async () => {
      let { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') {
        if (isMounted) {
          setErrorMsg('定位權限被拒絕，請在設定中開啟');
        }
        return;
      }

      try {
        let currentLocation = await Location.getCurrentPositionAsync({});
        if (!isMounted) {
          return;
        }

        setLocation(currentLocation);

        try {
          const addresses = await Location.reverseGeocodeAsync({
            latitude: currentLocation.coords.latitude,
            longitude: currentLocation.coords.longitude,
          });
          const address = addresses[0];

          if (address) {
            if (isMounted) {
              setCurrentAddress([address.city, address.district, address.street, address.name].filter(Boolean).join('') || address.formattedAddress || '您的目前位置');
            }
          }
        } catch (error) {
          if (isMounted) {
            setCurrentAddress('您的目前位置');
          }
        }

        // 在使用者的位置周圍隨機生成 5 台模擬的計程車
        const cars = Array.from({ length: 5 }).map((_, i) => ({
          id: i.toString(),
          latitude: currentLocation.coords.latitude + (Math.random() - 0.5) * 0.015,
          longitude: currentLocation.coords.longitude + (Math.random() - 0.5) * 0.015,
        }));
        if (isMounted) {
          setMockCars(cars);
        }
      } catch (error) {
        if (isMounted) {
          setErrorMsg('無法獲取目前位置');
        }
      }
    })();

    return () => {
      isMounted = false;
    };
  }, []);

  const handleConfirmRide = () => {
    if (!destination) {
      Alert.alert('尚未選擇目的地', '請先在搜尋欄輸入目的地。');
      return;
    }
    if (!location) {
      Alert.alert('定位失敗', '無法取得您目前的位置，請確認 GPS 已開啟。');
      return;
    }

    const selectedOption = carOptions[selectedCarType];
    const scheduledAt = new Date(Date.now() + selectedOption.eta * 60 * 1000);
    const driverNet = Math.max(0, selectedOption.price - 30);

    navigation.navigate('PassengerInfo', { rideDraft: {
      date: formatDate(scheduledAt),
      time: formatTime(scheduledAt),
      scheduledAt: scheduledAt.toISOString(),
      packageId: `instant-${selectedCarType}`,
      serviceType: selectedOption.serviceType,
      people: selectedCarType === 'xl' ? 6 : 1,
      amount: driverNet,
      totalFee: String(selectedOption.price),
      collectFromCustomer: String(selectedOption.price),
      vendorFee: '$0',
      tax: '$30',
      driverNet: '$' + driverNet,
      pickup: currentAddress,
      dropoff: destination.address || destination.title,
      pickupCoordinate: { latitude: location.coords.latitude, longitude: location.coords.longitude },
      dropoffCoordinate: destination.coordinate,
      note: `乘客即時叫車，目的地：${destination.title}`,
      customerName: '',
      phone: '',
      email: '',
      paymentMethod: '信用卡',
      flightNumber: '',
      priority: '高',
      etaMinutes: selectedOption.eta,
      distanceKm: Number((1.5 + Math.random() * 5).toFixed(1)),
    } });
  };

  if (!location) {
    return (
      <View style={styles.centerContainer}>
        {errorMsg ? (
          <Text style={styles.errorText}>{errorMsg}</Text>
        ) : (
          <View style={styles.loadingContainer}>
            <ActivityIndicator size="large" color="#000000" />
            <Text style={styles.loadingText}>正在定位您的位置...</Text>
          </View>
        )}
        <StatusBar style="auto" />
      </View>
    );
  }

  // 若有選擇目的地，則計算地圖中心點 (以乘客位置與目的地中間主)
  const mapRegion = (destination && destination.coordinate) ? (() => {
    const midLat = (location.coords.latitude + destination.coordinate.latitude) / 2;
    const midLng = (location.coords.longitude + destination.coordinate.longitude) / 2;
    const latDelta = Math.max(0.01, Math.abs(location.coords.latitude - destination.coordinate.latitude) * 2.4);
    const lngDelta = Math.max(0.01, Math.abs(location.coords.longitude - destination.coordinate.longitude) * 2.4);
    return { latitude: midLat, longitude: midLng, latitudeDelta: latDelta, longitudeDelta: lngDelta };
  })() : {
    latitude: location.coords.latitude,
    longitude: location.coords.longitude,
    latitudeDelta: 0.01,
    longitudeDelta: 0.01,
  };

  return (
    <View style={styles.container}>
      {/* 返回封面按鈕 (懸浮於地圖左上角) */}
      <TouchableOpacity 
        style={styles.mapBackButton} 
        onPress={() => navigation.goBack()}
      >
        <Text style={styles.mapBackButtonText}>←</Text>
      </TouchableOpacity>

      <MapView
        style={styles.map}
        initialRegion={mapRegion}
        showsUserLocation={true}
        showsMyLocationButton={true}
      >
        {/* 渲染周邊的模擬車輛 */}
        {mockCars.map(car => (
          <Marker
            key={car.id}
            coordinate={{ latitude: car.latitude, longitude: car.longitude }}
            title="附近車輛"
          >
            <View style={styles.carIconContainer}>
               <Text style={styles.carIcon}>🚕</Text>
            </View>
          </Marker>
        ))}

        {/* 若有選擇目的地，顯示目的地的圖釘 */}
        {destination && (
          <Marker
            coordinate={destination.coordinate}
            title={destination.title}
            description={destination.address}
            pinColor="black"
          />
        )}
      </MapView>

      {/* 底部面板：根據是否有「目的地」來切換顯示內容 */}
      {destination ? (
        <View style={styles.rideSelectionPanel}>
          <View style={styles.panelHeader}>
             <TouchableOpacity style={styles.closeButton} onPress={() => navigation.setParams({ destination: undefined })}>
                <Text style={styles.closeText}>✕ 取消</Text>
             </TouchableOpacity>
             <Text style={styles.panelTitle}>選擇乘車選項</Text>
             <View style={{width: 50}} />
          </View>
          
          <ScrollView style={styles.carList} showsVerticalScrollIndicator={false}>
            {(Object.keys(carOptions) as (keyof typeof carOptions)[]).map(carType => {
              const option = carOptions[carType];

              return (
                <TouchableOpacity
                  key={carType}
                  style={[styles.carOption, selectedCarType === carType && styles.selectedCarOption]}
                  onPress={() => setSelectedCarType(carType)}
                >
                  <Text style={styles.carEmoji}>{option.emoji}</Text>
                  <View style={styles.carInfo}>
                    <Text style={styles.carName}>{option.name}</Text>
                    <Text style={styles.carTime}>{option.eta} 分鐘後抵達</Text>
                  </View>
                  <Text style={styles.carPrice}>NT$ {option.price}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <TouchableOpacity 
            style={styles.confirmButton} 
            onPress={handleConfirmRide}
          >
            <Text style={styles.confirmButtonText}>確認叫車 - {carOptions[selectedCarType].serviceType.replace('即時叫車｜', '')}</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.bottomPanel}>
          <Text style={styles.greeting}>早安，您想去哪裡？</Text>
          <TouchableOpacity 
            style={styles.searchButton}
            activeOpacity={0.8}
            onPress={() => navigation.navigate('Search')}
          >
            <View style={styles.squareIcon} />
            <Text style={styles.searchText}>輸入目的地</Text>
          </TouchableOpacity>
        </View>
      )}

      <StatusBar style="auto" />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  map: { width: Dimensions.get('window').width, height: Dimensions.get('window').height },
  centerContainer: { flex: 1, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  loadingContainer: { alignItems: 'center' },
  loadingText: { marginTop: 10, fontSize: 16, color: '#666' },
  errorText: { fontSize: 16, color: 'red', textAlign: 'center', padding: 20 },
  
  // 懸浮返回按鈕
  mapBackButton: {
    position: 'absolute',
    top: 50,
    left: 20,
    width: 45,
    height: 45,
    backgroundColor: '#fff',
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.2, shadowRadius: 5, elevation: 5,
  },
  mapBackButtonText: { fontSize: 24, fontWeight: 'bold', color: '#000', marginTop: -2 },

  // 原本的底部搜尋面板
  bottomPanel: {
    position: 'absolute', bottom: 0, width: '100%', backgroundColor: '#fff',
    borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 40,
    shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 10,
  },
  greeting: { fontSize: 24, fontWeight: 'bold', marginBottom: 20 },
  searchButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#eee', padding: 15, borderRadius: 10 },
  squareIcon: { width: 10, height: 10, backgroundColor: '#000', marginRight: 10 },
  searchText: { fontSize: 18, fontWeight: 'bold', color: '#555' },

  // 車輛圖示
  carIconContainer: { padding: 5, backgroundColor: 'rgba(255,255,255,0.7)', borderRadius: 15 },
  carIcon: { fontSize: 20 },

  // 叫車選項面板
  rideSelectionPanel: {
    position: 'absolute', bottom: 0, width: '100%', height: 400, backgroundColor: '#fff',
    borderTopLeftRadius: 20, borderTopRightRadius: 20, padding: 20, paddingBottom: 30,
    shadowColor: '#000', shadowOffset: { width: 0, height: -2 }, shadowOpacity: 0.1, shadowRadius: 10, elevation: 10,
  },
  panelHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 15 },
  closeButton: { padding: 5 },
  closeText: { fontSize: 16, color: '#666', fontWeight: 'bold' },
  panelTitle: { fontSize: 18, fontWeight: 'bold' },
  carList: { flex: 1, marginBottom: 15 },
  carOption: {
    flexDirection: 'row', alignItems: 'center', padding: 15, borderRadius: 10,
    borderWidth: 2, borderColor: 'transparent', marginBottom: 10,
  },
  selectedCarOption: { borderColor: '#000', backgroundColor: '#f9f9f9' },
  carEmoji: { fontSize: 30, marginRight: 15 },
  carInfo: { flex: 1 },
  carName: { fontSize: 16, fontWeight: 'bold', marginBottom: 4 },
  carTime: { fontSize: 12, color: '#666' },
  carPrice: { fontSize: 18, fontWeight: 'bold' },
  confirmButton: { backgroundColor: '#000', padding: 18, borderRadius: 10, alignItems: 'center' },
  confirmButtonText: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
});

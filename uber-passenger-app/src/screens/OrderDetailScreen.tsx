import React from 'react';
import { Alert, StyleSheet, Text, View, TouchableOpacity, SafeAreaView, ScrollView } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import { useAuth } from '../context/AuthContext';
import { useDispatchOrders } from '../context/DispatchContext';
import { DispatchOrder, PAYMENT_STATUS_LABELS, STATUS_LABELS } from '../types/dispatch';

type NominatimAddress = { pickup: string | null; dropoff: string | null };

const reverseGeocodeNominatim = async (lat: number, lon: number): Promise<string | null> => {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?lat=${lat}&lon=${lon}&format=json&addressdetails=1`;
    const res = await fetch(url, {
      headers: { 'Accept-Language': 'zh-TW,zh', 'User-Agent': 'UberPassengerApp/1.0' },
    });
    if (!res.ok) return null;
    const data: {
      display_name?: string;
      address?: { city?: string; county?: string; suburb?: string; neighbourhood?: string; road?: string; house_number?: string };
    } = await res.json();
    if (!data.address) return data.display_name?.split(',').slice(0, 4).join(',').trim() ?? null;
    const a = data.address;
    return [a.city ?? a.county, a.suburb ?? a.neighbourhood, a.road, a.house_number].filter(Boolean).join('') || null;
  } catch {
    return null;
  }
};

const getDisplayScheduledAt = (order: DispatchOrder) => {
  if (order.scheduledAt) {
    const scheduledAt = new Date(order.scheduledAt);

    if (!Number.isNaN(scheduledAt.getTime())) {
      const date = scheduledAt.toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' });
      const time = scheduledAt.toLocaleTimeString('zh-TW', { hour: '2-digit', minute: '2-digit', hour12: false });
      return `${date} ${time}`;
    }
  }

  return `${order.date} ${order.time}`;
};

export default function OrderDetailScreen({ route, navigation }: any) {
  const { currentUser } = useAuth();
  const isDriver = currentUser?.role === 'DRIVER' || currentUser?.role === 'ADMIN';
  const isCustomer = currentUser?.role === 'CUSTOMER';
  const { getOrderById, acceptOrder, cancelOrder } = useDispatchOrders();
  const requestedOrderId = route.params?.orderId;
  const orderFromStore = requestedOrderId ? getOrderById(requestedOrderId) : undefined;
  const hasInlineFallback = !!route.params?.order;
  const isMissingOrder = !!requestedOrderId && !orderFromStore && !hasInlineFallback;
  const hasAlertedRef = React.useRef(false);
  // Google 回傳地址功能暫停使用，相關 state 暫時停用
  // const [nominatimAddr, setNominatimAddr] = React.useState<NominatimAddress>({ pickup: null, dropoff: null });
  // const [nominatimLoading, setNominatimLoading] = React.useState(true);

  React.useEffect(() => {
    if (isMissingOrder && !hasAlertedRef.current) {
      hasAlertedRef.current = true;
      Alert.alert('找不到訂單', `訂單 ${requestedOrderId} 不存在或已被刪除。`, [
        { text: '返回', onPress: () => {
          if (navigation.canGoBack()) navigation.goBack();
          else navigation.navigate('Dispatch');
        }},
      ]);
    }
  }, [isMissingOrder, requestedOrderId]);
  const order: DispatchOrder = orderFromStore || route.params?.order || {
    id: 'DX9584',
    date: '2026-05-01',
    time: '20:40',
    scheduledAt: '2026-05-01T20:40:00.000Z',
    serviceType: '機場接送',
    people: 1,
    amount: 906,
    totalFee: '1,499',
    pickup: '新北市永和區民權路58巷1弄',
    dropoff: '臺灣桃園國際機場',
    collectFromCustomer: '0',
    vendorFee: '$174',
    tax: '$120',
    driverNet: '$906',
    note: '乘客人為美國人男性',
    customerName: '呂柔穎',
    phone: '0933289805',
    email: 'zoejoyinglu@gmail.com',
    paymentMethod: '信用卡',
    flightNumber: 'BR28',
    status: 'OPEN',
    priority: '一般',
    etaMinutes: 8,
    distanceKm: 32,
    createdAt: new Date().toISOString(),
  };

  // Google 回傳地址 useEffect 暫時停用（GPS + Nominatim 反查功能待修正）
  /*
  React.useEffect(() => {
    let cancelled = false;
    setNominatimLoading(true);
    const fetchAddresses = async () => {
      const getPhonePickup = async (): Promise<string | null> => {
        try {
          const { status } = await Location.requestForegroundPermissionsAsync();
          if (status !== 'granted') return null;
          const loc = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 5000,
          });
          return reverseGeocodeNominatim(loc.coords.latitude, loc.coords.longitude);
        } catch {
          return null;
        }
      };

      const [pickupAddr, dropoffAddr] = await Promise.all([
        getPhonePickup(),
        order.dropoffCoordinate
          ? reverseGeocodeNominatim(order.dropoffCoordinate.latitude, order.dropoffCoordinate.longitude)
          : Promise.resolve(null),
      ]);
      if (!cancelled) {
        setNominatimAddr({ pickup: pickupAddr, dropoff: dropoffAddr });
        setNominatimLoading(false);
      }
    };
    fetchAddresses();
    return () => { cancelled = true; };
  }, [order.id]);
  */

  const canStartRide = isDriver && !['COMPLETED', 'CANCELLED'].includes(order.status);
  const actionText = order.status === 'OPEN' ? '接單並開始導航'
    : order.status === 'COMPLETED' ? '訂單已完成'
    : order.status === 'CANCELLED' ? '訂單已取消'
    : '繼續目前任務';
  const canCustomerCancel = isCustomer && ['OPEN', 'ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED'].includes(order.status);

  const handlePrimaryAction = () => {
    if (!canStartRide) {
      const reason = order.status === 'CANCELLED' ? '已被取消' : '已完成';
      Alert.alert('無法操作', `此訂單${reason}，無法繼續。`);
      return;
    }

    if (order.status === 'OPEN') {
      const accepted = acceptOrder(order.id);

      if (!accepted) {
        Alert.alert('已有進行中任務', '請先完成目前任務後，再接新的訂單。');
        return;
      }
    }

    navigation.navigate('ActiveRide', { orderId: order.id });
  };

  const handleCustomerCancel = () => {
    Alert.alert('取消訂單', `確定要取消訂單 ${order.id} 嗎？${order.status !== 'OPEN' ? '\n\n司機已接單，取消可能需收取手續費。' : ''}`, [
      { text: '先不要', style: 'cancel' },
      {
        text: '確認取消',
        style: 'destructive',
        onPress: () => {
          cancelOrder(order.id, '乘客取消');
          navigation.goBack();
        },
      },
    ]);
  };

  const renderSectionHeader = (title: string) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      <Text style={styles.chevron}>^</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container}>
      {/* 黑色頂部導航 */}
      <View style={styles.blackHeader}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backArrow}>{'<'}</Text>
        </TouchableOpacity>
        <Text style={styles.blackHeaderTitle}>電子出租單-客戶資訊</Text>
        <View style={styles.headerRightIcon}><Text style={styles.headerIconText}>💼</Text></View>
      </View>

      <ScrollView style={styles.scrollView} contentContainerStyle={{ padding: 15 }}>
        <View style={styles.card}>
          {/* 橘色訂單標頭 */}
          <View style={styles.orangeHeader}>
            <Text style={styles.orderId}>{order.id}</Text>
            <Text style={styles.orderDateTime}>{STATUS_LABELS[order.status]}・{order.date} {order.time}</Text>
          </View>

          {/* 租賃費用 */}
          <View style={styles.feeHeader}>
            <View style={styles.row}>
              <Text style={styles.docIcon}>📄</Text>
              <Text style={styles.feeTitle}> 租賃附駕駛費用</Text>
            </View>
            <View style={styles.feeAmountContainer}>
               <View style={styles.coinIcon}><Text style={styles.coinText}>$</Text></View>
               <Text style={styles.feeAmount}>{order.totalFee}</Text>
            </View>
          </View>

          {/* 地區區塊 */}
          {renderSectionHeader('📍 客戶填寫地址(主)')}
          <View style={styles.sectionContent}>
            <View style={styles.locationRow}>
              <View style={styles.iconCircle}><Text style={styles.iconNumber}>1</Text></View>
              <Text style={styles.locationText}>{order.pickup}</Text>
            </View>
            {(order.additionalPickups ?? []).map((extraPickup, index) => (
              <View key={`extra-pickup-${index}`} style={styles.locationRow}>
                <View style={styles.iconCircle}><Text style={styles.iconNumber}>{index + 2}</Text></View>
                <Text style={styles.locationText}>{extraPickup}</Text>
              </View>
            ))}
            <View style={styles.locationRow}>
              <View style={styles.iconCircle}><Text style={styles.iconDot}>■</Text></View>
              <Text style={styles.locationText}>{order.dropoff}</Text>
            </View>
          </View>

          {/* Google 回傳地址：暫時停用（GPS + Nominatim 反查功能待修正）
          {renderSectionHeader('📍 Google回傳地址')}
          <View style={styles.sectionContent}>
            <View style={styles.locationRow}>
              <View style={styles.iconCircle}><Text style={styles.iconNumber}>1</Text></View>
              <Text style={styles.locationTextBlue}>
                {nominatimLoading
                  ? '定位取得中…'
                  : (nominatimAddr.pickup ?? order.pickup)}
              </Text>
            </View>
            <View style={styles.locationRow}>
              <View style={styles.iconCircle}><Text style={styles.iconDot}>■</Text></View>
              <Text style={styles.locationTextBlue}>
                {nominatimLoading
                  ? '查詢中…'
                  : (nominatimAddr.dropoff ?? order.dropoff)}
              </Text>
            </View>
          </View>
          */}

          {/* 案件費用區塊 — 乘客只看應付資訊；司機/後台看完整帳務 */}
          {renderSectionHeader('💰 費用資訊')}
          <View style={styles.sectionContent}>
            {isCustomer ? (
              /* ── 乘客視角：只顯示「需支付金額」與付款方式 ── */
              <>
                <View style={styles.feeRow}>
                  <Text style={styles.feeLabel}>💳 應付金額</Text>
                  <Text style={[styles.feeValue, { color: '#b91c1c', fontSize: 18, fontWeight: '900' }]}>NT$ {order.totalFee}</Text>
                </View>
                <View style={styles.feeRow}>
                  <Text style={styles.feeLabel}>💰 收費方式</Text>
                  <Text style={styles.feeValue}>{order.paymentMethod}</Text>
                </View>
                <View style={styles.feeRow}>
                  <Text style={styles.feeLabel}>📋 付款狀態</Text>
                  <Text style={styles.feeValue}>{order.paymentStatus ? PAYMENT_STATUS_LABELS[order.paymentStatus] : '未付款'}</Text>
                </View>
              </>
            ) : (
              /* ── 司機 / 管理員視角：完整帳務明細 ── */
              <>
                <View style={styles.feeRow}>
                  <Text style={styles.feeLabel}>▶ 客戶應收車資</Text>
                  <Text style={styles.feeValue}>{order.collectFromCustomer}</Text>
                </View>
                <View style={styles.feeRow}>
                  <Text style={styles.feeLabel}>▶ 廠商代收</Text>
                  <Text style={styles.feeValue}>{order.vendorFee}{order.rebateRate ? `（${order.rebateRate}%）` : ''}</Text>
                </View>
                <View style={styles.feeRow}>
                  <Text style={styles.feeLabel}>▶ 稅務費</Text>
                  <Text style={styles.feeValue}>{order.tax}</Text>
                </View>
                <View style={styles.feeRow}>
                  <Text style={styles.feeLabel}>▶ 司機實拿</Text>
                  <Text style={[styles.feeValue, { color: '#b91c1c' }]}>{order.driverNet}</Text>
                </View>
                {(order.rebateBankCode || order.rebateBankAccount) ? (
                  <>
                    <View style={styles.feeRow}>
                      <Text style={styles.feeLabel}>🏦 銀行代碼</Text>
                      <Text style={styles.feeValue}>{order.rebateBankCode || '-'}</Text>
                    </View>
                    <View style={styles.feeRow}>
                      <Text style={styles.feeLabel}>🏦 銀行帳號</Text>
                      <Text style={styles.feeValue}>{order.rebateBankAccount || '-'}</Text>
                    </View>
                  </>
                ) : null}
              </>
            )}
          </View>

          {/* 備註區塊 */}
          {renderSectionHeader('👤 客戶乘車備註')}
          <View style={styles.sectionContent}>
             <View style={styles.feeRow}>
               <Text style={styles.feeLabel}>📄 案件說明</Text>
               <Text style={[styles.feeValue, { flex: 1, textAlign: 'left', marginLeft: 20 }]}>{order.note}</Text>
             </View>
          </View>

          {/* 案件資訊區塊 */}
          {renderSectionHeader('👤 案件資訊')}
          <View style={styles.sectionContent}>
            {/* 乘客看自己的資料；司機/後台看客戶聯絡資料 */}
            <View style={styles.infoRow}><Text style={styles.infoLabel}>👤 客戶姓名：</Text><Text style={styles.infoText}>{order.customerName}</Text></View>
            {order.serviceType ? <View style={styles.infoRow}><Text style={styles.infoLabel}>🚘 服務項目：</Text><Text style={styles.infoText}>{order.serviceType}</Text></View> : null}
            {/* 電話：乘客看自己的，司機/後台才能看聯絡電話（方便電話派遣） */}
            {isDriver ? <View style={styles.infoRow}><Text style={styles.infoLabel}>📞 客戶電話：</Text><Text style={styles.infoTextRed}>{order.phone}</Text></View> : null}
            {isDriver && order.email ? <View style={styles.infoRow}><Text style={styles.infoLabel}>✉️ 客戶信箱：</Text><Text style={styles.infoText}>{order.email}</Text></View> : null}
            <View style={styles.infoRow}><Text style={styles.infoLabel}>📅 預約時間：</Text><Text style={styles.infoText}>{getDisplayScheduledAt(order)}</Text></View>
            <View style={styles.infoRow}><Text style={styles.infoLabel}>👥 乘客人數：</Text><Text style={styles.infoText}>{order.people} 人</Text></View>
            {/* 乘客：付款資訊已在費用區塊顯示，此處省略避免重複 */}
            {isDriver ? <View style={styles.infoRow}><Text style={styles.infoLabel}>💳 收費方式：</Text><Text style={styles.infoText}>{order.paymentMethod}</Text></View> : null}
            {isDriver ? <View style={styles.infoRow}><Text style={styles.infoLabel}>💰 付款狀態：</Text><Text style={styles.infoText}>{order.paymentStatus ? PAYMENT_STATUS_LABELS[order.paymentStatus] : '未付款'}</Text></View> : null}
            {order.cancellationReason ? <View style={styles.infoRow}><Text style={styles.infoLabel}>⚠️ 取消原因：</Text><Text style={styles.infoTextRed}>{order.cancellationReason}</Text></View> : null}
            {order.flightNumber ? (
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>✈️ 航班編號：</Text>
                <View style={styles.flightRow}>
                  <Text style={styles.infoText}>{order.flightNumber}</Text>
                  <TouchableOpacity style={styles.queryButton}><Text style={styles.queryText}>查詢</Text></TouchableOpacity>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <View style={styles.actionBar}>
        {/* 司機 / 管理員：接單、導航操作 */}
        {isDriver ? (
          <TouchableOpacity
            style={[styles.primaryActionButton, !canStartRide && styles.primaryActionButtonDisabled]}
            disabled={!canStartRide}
            onPress={handlePrimaryAction}
          >
            <Text style={styles.primaryActionText}>{actionText}</Text>
          </TouchableOpacity>
        ) : null}

        {/* 乘客：顯示訂單目前狀態 */}
        {isCustomer ? (
          <View style={styles.customerStatusBar}>
            <Text style={styles.customerStatusLabel}>訂單狀態</Text>
            <Text style={styles.customerStatusValue}>{STATUS_LABELS[order.status]}</Text>
          </View>
        ) : null}

        {/* 乘客：可取消的訂單才顯示取消按鈕 */}
        {canCustomerCancel ? (
          <TouchableOpacity style={styles.cancelOrderButton} onPress={handleCustomerCancel}>
            <Text style={styles.cancelOrderText}>取消訂單</Text>
          </TouchableOpacity>
        ) : null}

        {/* 乘客/司機：訂單進行中可開啟 App 內聊天 */}
        {['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT'].includes(order.status) ? (
          <TouchableOpacity
            style={styles.chatButton}
            onPress={() => navigation.navigate('Chat', { orderId: order.id })}
          >
            <Text style={styles.chatButtonText}>💬 與司機傳訊息</Text>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* 司機底部 Tab Bar：僅司機/管理員可見 */}
      {isDriver ? (
        <View style={styles.bottomTabBar}>
          <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('Dispatch')}>
             <Text style={styles.tabIcon}>🏷️</Text>
             <Text style={styles.tabText}>新單區</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('DriverOrders')}>
             <Text style={styles.tabIcon}>📋</Text>
             <Text style={styles.tabText}>我的訂單</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('DriverAccounting')}>
             <Text style={styles.tabIcon}>📈</Text>
             <Text style={styles.tabText}>個人帳務</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.tabItem} onPress={() => navigation.navigate('OrderAmend')}>
             <Text style={styles.tabIcon}>📝</Text>
             <Text style={styles.tabText}>訂單變更</Text>
          </TouchableOpacity>
        </View>
      ) : null}

      <StatusBar style="light" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' }, // 背景為黑
  blackHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#333',
    paddingVertical: 15,
    paddingHorizontal: 15,
  },
  backButton: { padding: 5 },
  backArrow: { color: '#fff', fontSize: 24, fontWeight: 'bold' },
  blackHeaderTitle: { color: '#fff', fontSize: 18, fontWeight: 'bold' },
  headerRightIcon: { padding: 5 },
  headerIconText: { fontSize: 20 },
  scrollView: { flex: 1, backgroundColor: '#fff' },
  card: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d48c3b',
    borderRadius: 5,
    overflow: 'hidden',
    marginBottom: 20,
  },
  orangeHeader: {
    backgroundColor: '#d48c3b',
    flexDirection: 'row',
    justifyContent: 'space-between',
    padding: 12,
  },
  orderId: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  orderDateTime: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  
  feeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  row: { flexDirection: 'row', alignItems: 'center' },
  docIcon: { fontSize: 18, color: '#d48c3b' },
  feeTitle: { fontSize: 16, color: '#333', marginLeft: 5 },
  feeAmountContainer: { flexDirection: 'row', alignItems: 'center' },
  coinIcon: { backgroundColor: '#d48c3b', borderRadius: 10, width: 20, height: 20, alignItems: 'center', justifyContent: 'center', marginRight: 5 },
  coinText: { color: '#fff', fontSize: 12, fontWeight: 'bold' },
  feeAmount: { fontSize: 18, color: '#333' },

  sectionHeader: {
    backgroundColor: '#f5f5f5',
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#eee',
  },
  sectionTitle: { color: '#b26a19', fontSize: 16, fontWeight: 'bold' },
  chevron: { color: '#b26a19', fontSize: 18, position: 'absolute', right: 15 },

  sectionContent: { padding: 15 },
  locationRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 15 },
  iconCircle: {
    width: 24, height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#b26a19',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  iconNumber: { color: '#b26a19', fontSize: 14, fontWeight: 'bold' },
  iconDot: { color: '#b26a19', fontSize: 12 },
  locationText: { fontSize: 16, color: '#333' },
  locationTextBlue: { fontSize: 16, color: '#0000ff', textDecorationLine: 'underline' },

  feeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  feeLabel: { width: 120, fontSize: 16, color: '#b26a19', fontWeight: 'bold' },
  feeValue: { fontSize: 16, color: '#333' },

  infoRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  infoLabel: { width: 110, fontSize: 16, color: '#b26a19', fontWeight: 'bold' },
  infoText: { fontSize: 16, color: '#333', flex: 1 },
  infoTextRed: { fontSize: 16, color: '#b91c1c', flex: 1 },
  flightRow: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  queryButton: { backgroundColor: '#f0f0f0', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 5, marginLeft: 10, borderWidth: 1, borderColor: '#d48c3b' },
  queryText: { color: '#007AFF', fontSize: 14 },
  actionBar: {
    backgroundColor: '#fff',
    padding: 15,
    borderTopWidth: 1,
    borderTopColor: '#eee',
  },
  primaryActionButton: {
    backgroundColor: '#000',
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  primaryActionButtonDisabled: { backgroundColor: '#9ca3af' },
  primaryActionText: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  customerStatusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#f9fafb',
    borderRadius: 10,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: '#e5e7eb',
    marginBottom: 8,
  },
  customerStatusLabel: { color: '#6b7280', fontSize: 14, fontWeight: '800' },
  customerStatusValue: { color: '#111827', fontSize: 15, fontWeight: '900' },
  cancelOrderButton: {
    marginTop: 10,
    paddingVertical: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#fecaca',
    backgroundColor: '#fff1f2',
    alignItems: 'center',
  },
  cancelOrderText: { color: '#b91c1c', fontSize: 15, fontWeight: '900' },
  chatButton: {
    marginTop: 10,
    paddingVertical: 13,
    borderRadius: 10,
    backgroundColor: '#111827',
    alignItems: 'center',
  },
  chatButtonText: { color: '#fff', fontSize: 15, fontWeight: '900' },

  bottomTabBar: {
    flexDirection: 'row',
    backgroundColor: '#000',
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tabIcon: { fontSize: 24, marginBottom: 5 },
  tabText: { color: '#666', fontSize: 12 },
});

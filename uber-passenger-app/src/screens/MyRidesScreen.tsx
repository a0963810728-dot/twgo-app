import React, { useMemo, useState } from 'react';
import { FlatList, SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useDispatchOrders } from '../context/DispatchContext';
import { useAuth } from '../context/AuthContext';
import { DispatchOrder, PAYMENT_STATUS_LABELS, STATUS_LABELS } from '../types/dispatch';

type RidesTab = 'ACTIVE' | 'HISTORY';

const ACTIVE_STATUSES: DispatchOrder['status'][] = ['OPEN', 'ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT'];

const formatCreatedAt = (value?: string) => {
  if (!value) return '';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return '';
  return `${parsed.getFullYear()}/${String(parsed.getMonth() + 1).padStart(2, '0')}/${String(parsed.getDate()).padStart(2, '0')} ${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
};

const statusBadgeColor = (status: DispatchOrder['status']) => {
  switch (status) {
    case 'OPEN':
      return { bg: '#fef3c7', text: '#92400e' };
    case 'ASSIGNED':
    case 'HEADING_TO_PICKUP':
    case 'ARRIVED':
    case 'IN_TRANSIT':
      return { bg: '#dbeafe', text: '#1d4ed8' };
    case 'COMPLETED':
      return { bg: '#dcfce7', text: '#166534' };
    case 'CANCELLED':
      return { bg: '#fee2e2', text: '#b91c1c' };
    default:
      return { bg: '#e5e7eb', text: '#374151' };
  }
};

export default function MyRidesScreen({ navigation }: any) {
  const { orders } = useDispatchOrders();
  const { currentUser } = useAuth();
  const [tab, setTab] = useState<RidesTab>('ACTIVE');

  const userOrders = useMemo(() => {
    if (!currentUser) {
      return [];
    }

    if (currentUser.role === 'CUSTOMER') {
      // 只顯示自己建立的訂單（由 customerId 判斷）
      return orders.filter(order => order.customerId === currentUser.id);
    }

    if (currentUser.role === 'ADMIN') {
      return orders;
    }

    return orders.filter(order => order.driverId === currentUser.id || order.createdByUserId === currentUser.id);
  }, [orders, currentUser]);

  const sortedOrders = useMemo(() => (
    [...userOrders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  ), [userOrders]);

  const visibleOrders = useMemo(() => (
    tab === 'ACTIVE'
      ? sortedOrders.filter(order => ACTIVE_STATUSES.includes(order.status))
      : sortedOrders.filter(order => ['COMPLETED', 'CANCELLED'].includes(order.status))
  ), [sortedOrders, tab]);

  const renderItem = ({ item }: { item: DispatchOrder }) => {
    const badge = statusBadgeColor(item.status);
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('OrderDetail', { orderId: item.id })}
      >
        <View style={styles.cardHeader}>
          <Text style={styles.orderId}>{item.id}</Text>
          <View style={[styles.badge, { backgroundColor: badge.bg }]}>
            <Text style={[styles.badgeText, { color: badge.text }]}>{STATUS_LABELS[item.status]}</Text>
          </View>
        </View>

        <Text style={styles.serviceText}>{item.serviceType ?? '叫車服務'}</Text>

        <View style={styles.routeRow}>
          <Text style={styles.routeIcon}>📍</Text>
          <Text style={styles.routeText} numberOfLines={1}>{item.pickup}</Text>
        </View>
        <View style={styles.routeRow}>
          <Text style={styles.routeIcon}>🏁</Text>
          <Text style={styles.routeText} numberOfLines={1}>{item.dropoff}</Text>
        </View>

        <View style={styles.metaRow}>
          <Text style={styles.metaText}>{item.date} {item.time}・{item.people} 人</Text>
          <Text style={styles.fareText}>NT$ {item.totalFee}</Text>
        </View>

        <View style={styles.footerRow}>
          <Text style={styles.footerText}>{item.paymentMethod}・{item.paymentStatus ? PAYMENT_STATUS_LABELS[item.paymentStatus] : '未付款'}</Text>
          {item.createdAt ? <Text style={styles.footerText}>建立 {formatCreatedAt(item.createdAt)}</Text> : null}
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>我的叫車紀錄</Text>
        <View style={{ width: 60 }} />
      </View>

      <View style={styles.tabRow}>
        {([
          { key: 'ACTIVE', label: '進行中' },
          { key: 'HISTORY', label: '歷史紀錄' },
        ] as { key: RidesTab; label: string }[]).map(item => (
          <TouchableOpacity
            key={item.key}
            style={[styles.tabButton, tab === item.key && styles.tabButtonActive]}
            onPress={() => setTab(item.key)}
          >
            <Text style={[styles.tabText, tab === item.key && styles.tabTextActive]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <FlatList
        data={visibleOrders}
        keyExtractor={item => item.id}
        renderItem={renderItem}
        contentContainerStyle={{ padding: 16, paddingBottom: 40 }}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{tab === 'ACTIVE' ? '目前沒有進行中的訂單' : '尚無歷史紀錄'}</Text>
            <Text style={styles.emptyText}>到首頁立即叫車試試看。</Text>
            <TouchableOpacity style={styles.emptyButton} onPress={() => navigation.navigate('CreateCustomerOrder')}>
              <Text style={styles.emptyButtonText}>立即叫車</Text>
            </TouchableOpacity>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f4f5' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#111827', padding: 16 },
  backButton: { width: 60 },
  backText: { color: '#fff', fontWeight: '900' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '900' },
  tabRow: { flexDirection: 'row', padding: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  tabButton: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', backgroundColor: '#f3f4f6', marginHorizontal: 4 },
  tabButtonActive: { backgroundColor: '#111827' },
  tabText: { color: '#374151', fontWeight: '900' },
  tabTextActive: { color: '#fff' },
  card: { backgroundColor: '#fff', borderRadius: 14, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e5e7eb' },
  cardHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  orderId: { fontSize: 16, fontWeight: '900', color: '#111827' },
  badge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999 },
  badgeText: { fontSize: 12, fontWeight: '900' },
  serviceText: { color: '#6b7280', fontSize: 13, marginBottom: 8 },
  routeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 4 },
  routeIcon: { marginRight: 6 },
  routeText: { color: '#111827', fontSize: 14, flex: 1 },
  metaRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, paddingTop: 8, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  metaText: { color: '#374151', fontSize: 13 },
  fareText: { color: '#dc2626', fontSize: 16, fontWeight: '900' },
  footerRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 },
  footerText: { color: '#9ca3af', fontSize: 11 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 40 },
  emptyTitle: { color: '#111827', fontSize: 16, fontWeight: '900', marginBottom: 8 },
  emptyText: { color: '#6b7280', fontSize: 13, marginBottom: 16 },
  emptyButton: { backgroundColor: '#111827', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12 },
  emptyButtonText: { color: '#fff', fontWeight: '900' },
});

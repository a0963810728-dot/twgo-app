import React, { useMemo, useState } from 'react';
import {
  FlatList,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useDispatchOrders } from '../context/DispatchContext';
import { useAuth } from '../context/AuthContext';
import { DispatchOrder, PAYMENT_STATUS_LABELS, STATUS_LABELS } from '../types/dispatch';

type Tab = 'ACTIVE' | 'HISTORY';

const ACTIVE_STATUSES: DispatchOrder['status'][] = [
  'ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT',
];

const parseNet = (val: string | number | undefined): number => {
  if (val === undefined || val === null) return 0;
  return Number(String(val).replace(/[^0-9.-]/g, '')) || 0;
};

const formatDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const statusColor = (s: DispatchOrder['status']) => {
  if (ACTIVE_STATUSES.includes(s)) return { bg: '#dbeafe', text: '#1d4ed8' };
  if (s === 'COMPLETED') return { bg: '#dcfce7', text: '#15803d' };
  if (s === 'CANCELLED') return { bg: '#fee2e2', text: '#b91c1c' };
  return { bg: '#f3f4f6', text: '#374151' };
};

const payColor = (ps?: string) => {
  if (ps === 'PAID') return '#15803d';
  if (ps === 'AUTHORIZED') return '#1d4ed8';
  return '#9ca3af';
};

const dayKey = (iso: string) => {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function DriverOrdersScreen({ navigation }: any) {
  const { orders } = useDispatchOrders();
  const { currentUser } = useAuth();
  const [tab, setTab] = useState<Tab>('ACTIVE');

  const myOrders = useMemo(() => {
    if (!currentUser) return [];
    return orders.filter(o => o.driverId === currentUser.id);
  }, [orders, currentUser]);

  const sorted = useMemo(
    () => [...myOrders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [myOrders],
  );

  const visible = useMemo(
    () => tab === 'ACTIVE'
      ? sorted.filter(o => ACTIVE_STATUSES.includes(o.status))
      : sorted.filter(o => ['COMPLETED', 'CANCELLED'].includes(o.status)),
    [sorted, tab],
  );

  // Stats
  const stats = useMemo(() => {
    const now = new Date();
    const todayKey = dayKey(now.toISOString());
    const weekStart = new Date(now); weekStart.setDate(now.getDate() - now.getDay());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const completed = myOrders.filter(o => o.status === 'COMPLETED');
    let todayNet = 0, weekNet = 0, monthNet = 0, todayCount = 0, weekCount = 0, monthCount = 0;
    completed.forEach(o => {
      const net = parseNet(o.driverNet || o.amount);
      const d = new Date(o.completedAt ?? o.createdAt);
      if (dayKey(d.toISOString()) === todayKey) { todayNet += net; todayCount++; }
      if (d >= weekStart) { weekNet += net; weekCount++; }
      if (d >= monthStart) { monthNet += net; monthCount++; }
    });
    return { todayNet, weekNet, monthNet, todayCount, weekCount, monthCount };
  }, [myOrders]);

  const ACTIVE_STATUSES_SET = new Set(ACTIVE_STATUSES);

  const renderItem = ({ item }: { item: DispatchOrder }) => {
    const sc = statusColor(item.status);
    const net = parseNet(item.driverNet || item.amount);
    return (
      <TouchableOpacity
        style={styles.card}
        activeOpacity={0.85}
        onPress={() => navigation.navigate(
          ACTIVE_STATUSES_SET.has(item.status) ? 'ActiveRide' : 'OrderDetail',
          { orderId: item.id },
        )}
      >
        <View style={styles.cardTop}>
          <View style={styles.cardLeft}>
            <Text style={styles.orderId}>{item.id}</Text>
            <Text style={styles.serviceType}>{item.serviceType ?? '叫車服務'}</Text>
          </View>
          <View style={styles.cardRight}>
            <View style={[styles.badge, { backgroundColor: sc.bg }]}>
              <Text style={[styles.badgeText, { color: sc.text }]}>{STATUS_LABELS[item.status]}</Text>
            </View>
            {item.completedAt || item.cancelledAt ? (
              <Text style={styles.dateText}>{formatDate(item.completedAt ?? item.cancelledAt)}</Text>
            ) : (
              <Text style={styles.dateText}>{item.date} {item.time}</Text>
            )}
          </View>
        </View>

        <View style={styles.route}>
          <View style={styles.routeDot} />
          <Text style={styles.routeText} numberOfLines={1}>{item.pickup}</Text>
        </View>
        <View style={styles.routeLine} />
        <View style={styles.route}>
          <View style={[styles.routeDot, styles.routeDotEnd]} />
          <Text style={styles.routeText} numberOfLines={1}>{item.dropoff}</Text>
        </View>

        <View style={styles.cardFooter}>
          <View style={styles.footerLeft}>
            <Text style={styles.passengerName}>{item.customerName}</Text>
            <Text style={styles.footerMeta}>{item.paymentMethod}・
              <Text style={{ color: payColor(item.paymentStatus) }}>
                {item.paymentStatus ? PAYMENT_STATUS_LABELS[item.paymentStatus] : '未付款'}
              </Text>
            </Text>
          </View>
          <View style={styles.footerRight}>
            <Text style={styles.netLabel}>實拿</Text>
            <Text style={[styles.netAmount, item.status === 'CANCELLED' && styles.netCancelled]}>
              {item.status === 'CANCELLED' ? '–' : `NT$ ${net.toLocaleString()}`}
            </Text>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>我的訂單</Text>
        <TouchableOpacity
          style={styles.headerLink}
          onPress={() => navigation.navigate('DriverAccounting')}
        >
          <Text style={styles.headerLinkText}>帳務 ›</Text>
        </TouchableOpacity>
      </View>

      {/* Stats Bar */}
      <View style={styles.statsBar}>
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{stats.todayCount}</Text>
          <Text style={styles.statLabel}>今日完成</Text>
          <Text style={styles.statSub}>NT$ {stats.todayNet.toLocaleString()}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{stats.weekCount}</Text>
          <Text style={styles.statLabel}>本週完成</Text>
          <Text style={styles.statSub}>NT$ {stats.weekNet.toLocaleString()}</Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.statItem}>
          <Text style={styles.statNum}>{stats.monthCount}</Text>
          <Text style={styles.statLabel}>本月完成</Text>
          <Text style={styles.statSub}>NT$ {stats.monthNet.toLocaleString()}</Text>
        </View>
      </View>

      {/* Tab */}
      <View style={styles.tabRow}>
        {([
          { key: 'ACTIVE' as Tab, label: '進行中', count: sorted.filter(o => ACTIVE_STATUSES.includes(o.status)).length },
          { key: 'HISTORY' as Tab, label: '歷史紀錄', count: sorted.filter(o => o.status === 'COMPLETED').length },
        ]).map(t => (
          <TouchableOpacity
            key={t.key}
            style={[styles.tabBtn, tab === t.key && styles.tabBtnActive]}
            onPress={() => setTab(t.key)}
          >
            <Text style={[styles.tabText, tab === t.key && styles.tabTextActive]}>{t.label}</Text>
            {t.count > 0 && (
              <View style={[styles.tabBadge, tab === t.key && styles.tabBadgeActive]}>
                <Text style={[styles.tabBadgeText, tab === t.key && styles.tabBadgeTextActive]}>{t.count}</Text>
              </View>
            )}
          </TouchableOpacity>
        ))}
      </View>

      {/* List */}
      <FlatList
        data={visible}
        keyExtractor={i => i.id}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={(
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>{tab === 'ACTIVE' ? '🚗' : '📋'}</Text>
            <Text style={styles.emptyTitle}>{tab === 'ACTIVE' ? '目前沒有進行中的任務' : '尚無歷史紀錄'}</Text>
            <Text style={styles.emptyText}>{tab === 'ACTIVE' ? '到派單中心接單出發吧！' : '完成更多訂單後紀錄會顯示在這裡。'}</Text>
            {tab === 'ACTIVE' && (
              <TouchableOpacity
                style={styles.emptyBtn}
                onPress={() => navigation.navigate('Dispatch')}
              >
                <Text style={styles.emptyBtnText}>前往派單中心</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f4f5' },

  /* Header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#111827',
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  backBtn: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  backText: { color: '#fff', fontSize: 30, lineHeight: 32, fontWeight: '200', marginTop: -2 },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '900' },
  headerLink: { paddingHorizontal: 8, paddingVertical: 4 },
  headerLinkText: { color: '#fbbf24', fontSize: 14, fontWeight: '800' },

  /* Stats */
  statsBar: {
    flexDirection: 'row',
    backgroundColor: '#1f2937',
    paddingVertical: 16,
    paddingHorizontal: 8,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statNum: { color: '#fbbf24', fontSize: 24, fontWeight: '900', lineHeight: 28 },
  statLabel: { color: '#9ca3af', fontSize: 11, marginTop: 2 },
  statSub: { color: '#d1d5db', fontSize: 12, fontWeight: '700', marginTop: 2 },
  statDivider: { width: 1, backgroundColor: '#374151', marginVertical: 4 },

  /* Tab */
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    gap: 8,
  },
  tabBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 10, borderRadius: 12, backgroundColor: '#f3f4f6', gap: 6,
  },
  tabBtnActive: { backgroundColor: '#111827' },
  tabText: { color: '#374151', fontWeight: '800', fontSize: 14 },
  tabTextActive: { color: '#fff' },
  tabBadge: {
    minWidth: 20, height: 20, borderRadius: 10, backgroundColor: '#e5e7eb',
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 5,
  },
  tabBadgeActive: { backgroundColor: '#fbbf24' },
  tabBadgeText: { fontSize: 11, fontWeight: '900', color: '#374151' },
  tabBadgeTextActive: { color: '#111827' },

  /* List */
  listContent: { padding: 16, paddingBottom: 40 },

  /* Card */
  card: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 3,
  },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 12 },
  cardLeft: { flex: 1, marginRight: 8 },
  cardRight: { alignItems: 'flex-end', gap: 4 },
  orderId: { fontSize: 16, fontWeight: '900', color: '#111827', marginBottom: 2 },
  serviceType: { fontSize: 12, color: '#6b7280' },
  badge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  badgeText: { fontSize: 11, fontWeight: '900' },
  dateText: { fontSize: 11, color: '#9ca3af' },

  route: { flexDirection: 'row', alignItems: 'center', marginBottom: 2 },
  routeDot: {
    width: 10, height: 10, borderRadius: 5,
    backgroundColor: '#22c55e', marginRight: 10, flexShrink: 0,
  },
  routeDotEnd: { backgroundColor: '#ef4444' },
  routeLine: {
    width: 2, height: 14, backgroundColor: '#e5e7eb',
    marginLeft: 4, marginBottom: 2,
  },
  routeText: { flex: 1, fontSize: 14, color: '#374151', fontWeight: '600' },

  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    marginTop: 12,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  footerLeft: { flex: 1 },
  footerRight: { alignItems: 'flex-end' },
  passengerName: { fontSize: 14, fontWeight: '800', color: '#111827', marginBottom: 2 },
  footerMeta: { fontSize: 12, color: '#6b7280' },
  netLabel: { fontSize: 11, color: '#9ca3af', marginBottom: 1 },
  netAmount: { fontSize: 18, fontWeight: '900', color: '#111827' },
  netCancelled: { color: '#9ca3af', textDecorationLine: 'line-through' },

  /* Empty */
  empty: { alignItems: 'center', justifyContent: 'center', paddingVertical: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '900', color: '#111827', marginBottom: 6 },
  emptyText: { fontSize: 13, color: '#6b7280', marginBottom: 20, textAlign: 'center' },
  emptyBtn: { backgroundColor: '#111827', paddingHorizontal: 20, paddingVertical: 12, borderRadius: 12 },
  emptyBtnText: { color: '#fff', fontWeight: '900' },
});

import React, { useMemo, useState } from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
  Alert,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useDispatchOrders } from '../context/DispatchContext';
import { useAuth } from '../context/AuthContext';
import { DispatchOrder, STATUS_LABELS } from '../types/dispatch';

type FilterType = 'ALL' | 'CANCELLED' | 'NOTED' | 'MODIFIED';

const FILTER_LABELS: Record<FilterType, string> = {
  ALL: '全部',
  CANCELLED: '已取消',
  NOTED: '有備註',
  MODIFIED: '已修改',
};

const formatDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' :
    `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** 判斷訂單是否屬於「已變更」類別 */
const getAmendTags = (order: DispatchOrder): string[] => {
  const tags: string[] = [];
  if (order.status === 'CANCELLED') {
    tags.push(order.cancellationReason ? `取消：${order.cancellationReason}` : '客戶取消');
  }
  if (order.note) {
    tags.push(`備註：${order.note}`);
  }
  if (order.additionalPickups && order.additionalPickups.length > 0) {
    tags.push(`多點接送：${order.additionalPickups.length} 個中繼點`);
  }
  if (order.additionalDropoffs && order.additionalDropoffs.length > 0) {
    tags.push(`多點下車：${order.additionalDropoffs.length} 個`);
  }
  return tags;
};

const isModified = (order: DispatchOrder) =>
  !!(order.additionalPickups?.length || order.additionalDropoffs?.length);

const statusColor = (s: DispatchOrder['status']) => {
  if (s === 'CANCELLED') return { bg: '#fee2e2', text: '#b91c1c' };
  if (s === 'COMPLETED') return { bg: '#dcfce7', text: '#15803d' };
  if (['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT'].includes(s))
    return { bg: '#dbeafe', text: '#1d4ed8' };
  return { bg: '#f3f4f6', text: '#374151' };
};

export default function OrderAmendScreen({ navigation }: any) {
  const { orders } = useDispatchOrders();
  const { currentUser } = useAuth();
  const [filter, setFilter] = useState<FilterType>('ALL');

  const myOrders = useMemo(() =>
    orders.filter(o => o.driverId === currentUser?.id),
    [orders, currentUser],
  );

  const amendOrders = useMemo(() => {
    // 有變更特徵的訂單（取消、備註、多點）
    return myOrders
      .filter(o =>
        o.status === 'CANCELLED' ||
        o.note ||
        (o.additionalPickups && o.additionalPickups.length > 0) ||
        (o.additionalDropoffs && o.additionalDropoffs.length > 0),
      )
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [myOrders]);

  const visible = useMemo(() => {
    switch (filter) {
      case 'CANCELLED': return amendOrders.filter(o => o.status === 'CANCELLED');
      case 'NOTED':     return amendOrders.filter(o => !!o.note);
      case 'MODIFIED':  return amendOrders.filter(o => isModified(o));
      default:          return amendOrders;
    }
  }, [amendOrders, filter]);

  const counts = useMemo(() => ({
    ALL: amendOrders.length,
    CANCELLED: amendOrders.filter(o => o.status === 'CANCELLED').length,
    NOTED: amendOrders.filter(o => !!o.note).length,
    MODIFIED: amendOrders.filter(o => isModified(o)).length,
  }), [amendOrders]);

  const handleOrderPress = (order: DispatchOrder) => {
    if (['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT'].includes(order.status)) {
      Alert.alert(
        '前往任務',
        `訂單 ${order.id} 正在進行中，要繼續導航嗎？`,
        [
          { text: '取消', style: 'cancel' },
          { text: '繼續導航', onPress: () => navigation.navigate('ActiveRide', { orderId: order.id }) },
        ],
      );
    } else {
      navigation.navigate('OrderDetail', { orderId: order.id });
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>訂單變更</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Filter Tabs */}
      <View style={styles.filterBar}>
        {(Object.keys(FILTER_LABELS) as FilterType[]).map(f => (
          <TouchableOpacity
            key={f}
            style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
            onPress={() => setFilter(f)}
          >
            <Text style={[styles.filterText, filter === f && styles.filterTextActive]}>
              {FILTER_LABELS[f]}
            </Text>
            {counts[f] > 0 && (
              <View style={[styles.filterCount, filter === f && styles.filterCountActive]}>
                <Text style={[styles.filterCountText, filter === f && styles.filterCountTextActive]}>
                  {counts[f]}
                </Text>
              </View>
            )}
          </TouchableOpacity>
        ))}
      </View>

      {/* Info Banner */}
      <View style={styles.infoBanner}>
        <Text style={styles.infoBannerText}>
          📋 顯示您接過的訂單中有取消、備註或多點路線變更的紀錄
        </Text>
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.listContent}>
        {visible.length === 0 ? (
          <View style={styles.empty}>
            <Text style={styles.emptyIcon}>📝</Text>
            <Text style={styles.emptyTitle}>目前沒有{FILTER_LABELS[filter]}的訂單</Text>
            <Text style={styles.emptyText}>所有訂單正常進行中，無需特別處理。</Text>
          </View>
        ) : (
          visible.map(order => {
            const sc = statusColor(order.status);
            const tags = getAmendTags(order);
            const isCancelled = order.status === 'CANCELLED';
            const isActive = ['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT'].includes(order.status);

            return (
              <TouchableOpacity
                key={order.id}
                style={[styles.card, isCancelled && styles.cardCancelled]}
                activeOpacity={0.85}
                onPress={() => handleOrderPress(order)}
              >
                {/* Card Header */}
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderLeft}>
                    <Text style={styles.orderId}>{order.id}</Text>
                    {order.serviceType ? <Text style={styles.serviceType}>{order.serviceType}</Text> : null}
                  </View>
                  <View style={styles.cardHeaderRight}>
                    <View style={[styles.statusBadge, { backgroundColor: sc.bg }]}>
                      <Text style={[styles.statusBadgeText, { color: sc.text }]}>
                        {STATUS_LABELS[order.status]}
                      </Text>
                    </View>
                    <Text style={styles.dateText}>
                      {formatDate(order.cancelledAt ?? order.completedAt ?? order.createdAt)}
                    </Text>
                  </View>
                </View>

                {/* Route */}
                <View style={styles.routeBox}>
                  <View style={styles.routeRow}>
                    <View style={styles.dotGreen} />
                    <Text style={styles.routeText} numberOfLines={1}>{order.pickup}</Text>
                  </View>
                  {order.additionalPickups?.map((ap, i) => (
                    <View key={i} style={[styles.routeRow, styles.routeIndent]}>
                      <View style={styles.dotMid} />
                      <Text style={styles.routeTextSub} numberOfLines={1}>➕ 中途上車：{ap}</Text>
                    </View>
                  ))}
                  <View style={styles.routeConnector} />
                  <View style={styles.routeRow}>
                    <View style={styles.dotRed} />
                    <Text style={styles.routeText} numberOfLines={1}>{order.dropoff}</Text>
                  </View>
                  {order.additionalDropoffs?.map((ad, i) => (
                    <View key={i} style={[styles.routeRow, styles.routeIndent]}>
                      <View style={styles.dotMid} />
                      <Text style={styles.routeTextSub} numberOfLines={1}>➕ 額外下車：{ad}</Text>
                    </View>
                  ))}
                </View>

                {/* Change Tags */}
                <View style={styles.tagsWrap}>
                  {tags.map((tag, i) => (
                    <View
                      key={i}
                      style={[
                        styles.tag,
                        isCancelled && i === 0 ? styles.tagCancel : styles.tagNote,
                      ]}
                    >
                      <Text style={[
                        styles.tagText,
                        isCancelled && i === 0 ? styles.tagTextCancel : styles.tagTextNote,
                      ]}>
                        {tag}
                      </Text>
                    </View>
                  ))}
                </View>

                {/* Footer */}
                <View style={styles.cardFooter}>
                  <Text style={styles.passengerText}>{order.customerName}・{order.phone}</Text>
                  {isActive ? (
                    <View style={styles.activeIndicator}>
                      <View style={styles.activeDot} />
                      <Text style={styles.activeText}>進行中</Text>
                    </View>
                  ) : (
                    <Text style={styles.netText}>
                      {isCancelled ? '未收款' : `NT$ ${String(order.driverNet ?? order.amount)}`}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>
            );
          })
        )}
        <View style={{ height: 40 }} />
      </ScrollView>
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

  /* Filter */
  filterBar: {
    flexDirection: 'row',
    backgroundColor: '#1f2937',
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 4,
    gap: 6,
  },
  filterBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    paddingVertical: 8, borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)', gap: 4,
  },
  filterBtnActive: { backgroundColor: '#fbbf24' },
  filterText: { color: '#9ca3af', fontWeight: '800', fontSize: 12 },
  filterTextActive: { color: '#111827' },
  filterCount: {
    minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center',
  },
  filterCountActive: { backgroundColor: '#111827' },
  filterCountText: { fontSize: 10, fontWeight: '900', color: '#fff' },
  filterCountTextActive: { color: '#fbbf24' },

  /* Info Banner */
  infoBanner: {
    backgroundColor: '#eff6ff',
    marginHorizontal: 16,
    marginTop: 12,
    borderRadius: 10,
    padding: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#3b82f6',
  },
  infoBannerText: { color: '#1d4ed8', fontSize: 12, lineHeight: 18 },

  listContent: { padding: 16, paddingTop: 12 },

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
  cardCancelled: { borderWidth: 1, borderColor: '#fecaca' },

  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 12,
  },
  cardHeaderLeft: { flex: 1, marginRight: 8 },
  cardHeaderRight: { alignItems: 'flex-end', gap: 4 },
  orderId: { fontSize: 16, fontWeight: '900', color: '#111827', marginBottom: 2 },
  serviceType: { fontSize: 12, color: '#6b7280' },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 3, borderRadius: 999 },
  statusBadgeText: { fontSize: 11, fontWeight: '900' },
  dateText: { fontSize: 11, color: '#9ca3af' },

  /* Route */
  routeBox: { marginBottom: 12 },
  routeRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 3 },
  routeIndent: { paddingLeft: 8 },
  routeConnector: { width: 2, height: 10, backgroundColor: '#e5e7eb', marginLeft: 4, marginBottom: 3 },
  dotGreen: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#22c55e', marginRight: 10, flexShrink: 0 },
  dotRed: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#ef4444', marginRight: 10, flexShrink: 0 },
  dotMid: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#fbbf24', marginRight: 10, flexShrink: 0 },
  routeText: { flex: 1, fontSize: 14, color: '#374151', fontWeight: '600' },
  routeTextSub: { flex: 1, fontSize: 12, color: '#6b7280' },

  /* Tags */
  tagsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  tag: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8 },
  tagCancel: { backgroundColor: '#fee2e2' },
  tagNote: { backgroundColor: '#fef3c7' },
  tagText: { fontSize: 12, fontWeight: '700' },
  tagTextCancel: { color: '#b91c1c' },
  tagTextNote: { color: '#92400e' },

  /* Footer */
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#f3f4f6',
  },
  passengerText: { fontSize: 13, color: '#6b7280' },
  netText: { fontSize: 15, fontWeight: '900', color: '#111827' },
  activeIndicator: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  activeDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#3b82f6' },
  activeText: { fontSize: 12, color: '#3b82f6', fontWeight: '800' },

  /* Empty */
  empty: { alignItems: 'center', paddingVertical: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 16, fontWeight: '900', color: '#111827', marginBottom: 8 },
  emptyText: { fontSize: 13, color: '#6b7280', textAlign: 'center' },
});

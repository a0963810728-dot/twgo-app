import React, { useMemo, useState } from 'react';
import {
  FlatList,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useDispatchOrders } from '../context/DispatchContext';
import { useAuth } from '../context/AuthContext';
import { DispatchOrder, PAYMENT_STATUS_LABELS } from '../types/dispatch';

type Period = 'TODAY' | 'WEEK' | 'MONTH' | 'ALL';

const PERIOD_LABELS: Record<Period, string> = {
  TODAY: '今日',
  WEEK: '本週',
  MONTH: '本月',
  ALL: '全部',
};

const parseNet = (val: string | number | undefined): number =>
  Number(String(val ?? '0').replace(/[^0-9.-]/g, '')) || 0;

const formatShortDate = (iso?: string) => {
  if (!iso) return '';
  const d = new Date(iso);
  return isNaN(d.getTime()) ? '' :
    `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const startOfWeek = (d: Date) => { const s = new Date(d); s.setDate(d.getDate() - d.getDay()); return startOfDay(s); };
const startOfMonth = (d: Date) => new Date(d.getFullYear(), d.getMonth(), 1);

export default function DriverAccountingScreen({ navigation }: any) {
  const { orders } = useDispatchOrders();
  const { currentUser } = useAuth();
  const [period, setPeriod] = useState<Period>('MONTH');

  const now = new Date();

  const myCompleted = useMemo(() =>
    orders
      .filter(o => o.driverId === currentUser?.id && o.status === 'COMPLETED')
      .sort((a, b) => new Date(b.completedAt ?? b.createdAt).getTime() - new Date(a.completedAt ?? a.createdAt).getTime()),
    [orders, currentUser],
  );

  const myCancelled = useMemo(() =>
    orders.filter(o => o.driverId === currentUser?.id && o.status === 'CANCELLED'),
    [orders, currentUser],
  );

  const filterByPeriod = (list: DispatchOrder[], p: Period): DispatchOrder[] => {
    if (p === 'ALL') return list;
    const cutoff = p === 'TODAY' ? startOfDay(now)
      : p === 'WEEK' ? startOfWeek(now)
      : startOfMonth(now);
    return list.filter(o => {
      const d = new Date(o.completedAt ?? o.createdAt);
      return d >= cutoff;
    });
  };

  const visible = useMemo(() => filterByPeriod(myCompleted, period), [myCompleted, period]);

  const summary = useMemo(() => {
    const total = visible.reduce((s, o) => s + parseNet(o.driverNet || o.amount), 0);
    const totalFee = visible.reduce((s, o) => s + parseNet(o.totalFee), 0);
    const commission = totalFee - total;
    const paid = visible.filter(o => o.paymentStatus === 'PAID').reduce((s, o) => s + parseNet(o.driverNet || o.amount), 0);
    const unpaid = total - paid;
    return { total, commission, paid, unpaid, count: visible.length };
  }, [visible]);

  // Group by day for chart-like display
  const byDay = useMemo(() => {
    const map = new Map<string, { date: string; net: number; count: number }>();
    visible.forEach(o => {
      const d = new Date(o.completedAt ?? o.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
      const label = `${d.getMonth() + 1}/${d.getDate()}`;
      const existing = map.get(key) ?? { date: label, net: 0, count: 0 };
      existing.net += parseNet(o.driverNet || o.amount);
      existing.count += 1;
      map.set(key, existing);
    });
    return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 14).map(([, v]) => v);
  }, [visible]);

  const maxDayNet = useMemo(() => Math.max(...byDay.map(d => d.net), 1), [byDay]);

  const renderItem = ({ item }: { item: DispatchOrder }) => {
    const net = parseNet(item.driverNet || item.amount);
    const fee = parseNet(item.totalFee);
    const isPaid = item.paymentStatus === 'PAID';
    return (
      <TouchableOpacity
        style={styles.txCard}
        activeOpacity={0.85}
        onPress={() => navigation.navigate('OrderDetail', { orderId: item.id })}
      >
        <View style={styles.txLeft}>
          <Text style={styles.txId}>{item.id}</Text>
          <Text style={styles.txRoute} numberOfLines={1}>
            {item.pickup} → {item.dropoff}
          </Text>
          <Text style={styles.txDate}>{formatShortDate(item.completedAt)}</Text>
        </View>
        <View style={styles.txRight}>
          <Text style={styles.txNet}>NT$ {net.toLocaleString()}</Text>
          <Text style={styles.txFee}>車費 {fee.toLocaleString()}</Text>
          <View style={[styles.txBadge, { backgroundColor: isPaid ? '#dcfce7' : '#fef9c3' }]}>
            <Text style={[styles.txBadgeText, { color: isPaid ? '#15803d' : '#854d0e' }]}>
              {item.paymentStatus ? PAYMENT_STATUS_LABELS[item.paymentStatus] : '未付款'}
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
        <Text style={styles.headerTitle}>個人帳務</Text>
        <View style={{ width: 36 }} />
      </View>

      {/* Period Selector */}
      <View style={styles.periodBar}>
        {(Object.keys(PERIOD_LABELS) as Period[]).map(p => (
          <TouchableOpacity
            key={p}
            style={[styles.periodBtn, period === p && styles.periodBtnActive]}
            onPress={() => setPeriod(p)}
          >
            <Text style={[styles.periodText, period === p && styles.periodTextActive]}>
              {PERIOD_LABELS[p]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView showsVerticalScrollIndicator={false}>

        {/* Summary Cards */}
        <View style={styles.summaryRow}>
          <View style={[styles.summaryCard, styles.summaryCardMain]}>
            <Text style={styles.summaryMainLabel}>
              {PERIOD_LABELS[period]}實拿總收入
            </Text>
            <Text style={styles.summaryMainValue}>NT$ {summary.total.toLocaleString()}</Text>
            <Text style={styles.summaryMainSub}>{summary.count} 筆完成訂單</Text>
          </View>
        </View>

        <View style={styles.statsGrid}>
          <View style={styles.statsCard}>
            <Text style={styles.statsIcon}>✅</Text>
            <Text style={styles.statsValue}>NT$ {summary.paid.toLocaleString()}</Text>
            <Text style={styles.statsLabel}>已收款</Text>
          </View>
          <View style={styles.statsCard}>
            <Text style={styles.statsIcon}>⏳</Text>
            <Text style={[styles.statsValue, summary.unpaid > 0 && { color: '#dc2626' }]}>
              NT$ {summary.unpaid.toLocaleString()}
            </Text>
            <Text style={styles.statsLabel}>待收款</Text>
          </View>
          <View style={styles.statsCard}>
            <Text style={styles.statsIcon}>🏢</Text>
            <Text style={styles.statsValue}>NT$ {summary.commission.toLocaleString()}</Text>
            <Text style={styles.statsLabel}>平台抽成</Text>
          </View>
        </View>

        {/* Bar Chart by Day */}
        {byDay.length > 0 && (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>每日收入</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chartScroll}>
              <View style={styles.chartRow}>
                {[...byDay].reverse().map((d, i) => (
                  <View key={i} style={styles.chartCol}>
                    <View style={styles.chartBarBg}>
                      <View
                        style={[
                          styles.chartBar,
                          { height: Math.max(4, (d.net / maxDayNet) * 80) },
                        ]}
                      />
                    </View>
                    <Text style={styles.chartDate}>{d.date}</Text>
                    <Text style={styles.chartCount}>{d.count}件</Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>
        )}

        {/* Cancelled notice */}
        {(() => {
          const cancelledInPeriod = filterByPeriod(myCancelled, period);
          return cancelledInPeriod.length > 0 ? (
            <View style={styles.cancelNotice}>
              <Text style={styles.cancelNoticeText}>
                ⚠️ {PERIOD_LABELS[period]}取消訂單 {cancelledInPeriod.length} 件，請注意取消率可能影響接單優先順序。
              </Text>
            </View>
          ) : null;
        })()}

        {/* Transaction List */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>收入明細</Text>
          {visible.length === 0 ? (
            <View style={styles.empty}>
              <Text style={styles.emptyIcon}>💰</Text>
              <Text style={styles.emptyText}>此期間尚無收入紀錄</Text>
            </View>
          ) : (
            visible.map(item => (
              <View key={item.id}>
                {renderItem({ item })}
              </View>
            ))
          )}
        </View>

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

  /* Period */
  periodBar: {
    flexDirection: 'row',
    backgroundColor: '#1f2937',
    paddingHorizontal: 12,
    paddingBottom: 12,
    paddingTop: 4,
    gap: 8,
  },
  periodBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  periodBtnActive: { backgroundColor: '#fbbf24' },
  periodText: { color: '#9ca3af', fontWeight: '800', fontSize: 13 },
  periodTextActive: { color: '#111827' },

  /* Summary */
  summaryRow: { paddingHorizontal: 16, paddingTop: 16 },
  summaryCard: {
    borderRadius: 18,
    padding: 20,
    alignItems: 'center',
  },
  summaryCardMain: { backgroundColor: '#111827' },
  summaryMainLabel: { color: '#9ca3af', fontSize: 13, fontWeight: '700', marginBottom: 8 },
  summaryMainValue: { color: '#fbbf24', fontSize: 34, fontWeight: '900', marginBottom: 6 },
  summaryMainSub: { color: '#6b7280', fontSize: 13 },

  statsGrid: {
    flexDirection: 'row',
    paddingHorizontal: 16,
    paddingTop: 12,
    gap: 10,
  },
  statsCard: {
    flex: 1,
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  statsIcon: { fontSize: 22, marginBottom: 6 },
  statsValue: { fontSize: 14, fontWeight: '900', color: '#111827', marginBottom: 4, textAlign: 'center' },
  statsLabel: { fontSize: 11, color: '#6b7280' },

  /* Chart */
  section: { paddingHorizontal: 16, paddingTop: 20 },
  sectionTitle: { fontSize: 15, fontWeight: '900', color: '#111827', marginBottom: 12 },
  chartScroll: { marginBottom: 4 },
  chartRow: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingRight: 16 },
  chartCol: { alignItems: 'center', width: 44 },
  chartBarBg: {
    width: 28,
    height: 80,
    backgroundColor: '#f3f4f6',
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  chartBar: { width: '100%', backgroundColor: '#fbbf24', borderRadius: 6 },
  chartDate: { fontSize: 10, color: '#6b7280', marginTop: 4, fontWeight: '600' },
  chartCount: { fontSize: 10, color: '#9ca3af' },

  /* Cancel Notice */
  cancelNotice: {
    marginHorizontal: 16,
    marginTop: 16,
    backgroundColor: '#fef3c7',
    borderRadius: 12,
    padding: 14,
    borderLeftWidth: 4,
    borderLeftColor: '#f59e0b',
  },
  cancelNoticeText: { color: '#92400e', fontSize: 13, lineHeight: 20 },

  /* Transaction */
  txCard: {
    backgroundColor: '#fff',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  txLeft: { flex: 1, marginRight: 12 },
  txRight: { alignItems: 'flex-end' },
  txId: { fontSize: 14, fontWeight: '900', color: '#111827', marginBottom: 3 },
  txRoute: { fontSize: 12, color: '#6b7280', marginBottom: 3 },
  txDate: { fontSize: 11, color: '#9ca3af' },
  txNet: { fontSize: 17, fontWeight: '900', color: '#111827', marginBottom: 2 },
  txFee: { fontSize: 11, color: '#9ca3af', marginBottom: 4 },
  txBadge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  txBadgeText: { fontSize: 11, fontWeight: '800' },

  /* Empty */
  empty: { alignItems: 'center', paddingVertical: 40 },
  emptyIcon: { fontSize: 40, marginBottom: 10 },
  emptyText: { color: '#9ca3af', fontSize: 14 },
});

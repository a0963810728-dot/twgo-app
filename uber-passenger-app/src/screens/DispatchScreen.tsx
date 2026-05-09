import React, { useMemo, useState } from 'react';
import { Alert, StyleSheet, Text, View, FlatList, TouchableOpacity, SafeAreaView } from 'react-native';
import { useDispatchOrders } from '../context/DispatchContext';
import { useAuth } from '../context/AuthContext';
import { DispatchOrder, STATUS_LABELS } from '../types/dispatch';

type DispatchTab = 'OPEN' | 'MY' | 'DONE';
type DispatchEntryMode = 'DRIVER' | null;

const DRIVER_ID = 'driver-demo';
const CLOSED_ORDER_VISIBLE_HOURS = 24;
const CLOSED_ORDER_VISIBLE_MS = CLOSED_ORDER_VISIBLE_HOURS * 60 * 60 * 1000;

const isRecentlyClosedOrder = (order: DispatchOrder) => {
  if (!['COMPLETED', 'CANCELLED'].includes(order.status)) {
    return false;
  }

  const closedAt = order.completedAt ?? order.cancelledAt;

  if (!closedAt) {
    return false;
  }

  const closedAtTime = new Date(closedAt).getTime();

  return Number.isFinite(closedAtTime) && Date.now() - closedAtTime <= CLOSED_ORDER_VISIBLE_MS;
};

export default function DispatchScreen({ navigation }: any) {
  const { orders, activeOrder, acceptOrder } = useDispatchOrders();
  const { currentUser, logout } = useAuth();
  const [entryMode, setEntryMode] = useState<DispatchEntryMode>(
    currentUser?.role === 'DRIVER' ? 'DRIVER' : null
  );
  const [selectedTab, setSelectedTab] = useState<DispatchTab>('OPEN');
  const currentDriverId = currentUser?.role === 'DRIVER' ? (currentUser.id ?? DRIVER_ID) : DRIVER_ID;

  const switchToLogin = async () => {
    await logout();
    navigation.replace('Login');
  };

  const handleAcceptOrder = (orderId: string) => {
    if (currentUser?.role !== 'DRIVER') {
      Alert.alert('需要司機登入', '請先以司機端登入後再接單。', [
        { text: '切換登入', onPress: switchToLogin },
        { text: '取消', style: 'cancel' },
      ]);
      return;
    }

    const accepted = acceptOrder(orderId);

    if (!accepted) {
      Alert.alert('已有進行中任務', '請先完成目前任務後，再接新的訂單。');
      return;
    }

    navigation.navigate('ActiveRide', { orderId });
  };

  const filteredOrders = useMemo(() => {
    if (selectedTab === 'OPEN') {
      return orders.filter(order => order.status === 'OPEN');
    }

    if (selectedTab === 'MY') {
      // 我的任務：包含進行中 + 近 24 小時內完成/取消（讓司機看到剛完成的單）
      return orders.filter(order => order.driverId === currentDriverId && (
        !['COMPLETED', 'CANCELLED'].includes(order.status) || isRecentlyClosedOrder(order)
      ));
    }

    // 已完成 tab：全部 COMPLETED/CANCELLED（不限時間，方便查歷史）
    return orders.filter(order => ['COMPLETED', 'CANCELLED'].includes(order.status))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 50);
  }, [orders, selectedTab, currentDriverId]);

  const stats = useMemo(() => ({
    open: orders.filter(order => order.status === 'OPEN').length,
    active: orders.filter(order => order.driverId === currentDriverId && !['COMPLETED', 'CANCELLED'].includes(order.status)).length,
    completed: orders.filter(order => order.driverId === currentDriverId && isRecentlyClosedOrder(order)).length,
  }), [orders, currentDriverId]);

  const enterDriverMode = () => {
    if (currentUser?.role !== 'DRIVER') {
      Alert.alert('需要司機登入', '司機派單中心只開放司機端帳號使用。', [
        { text: '切換登入', onPress: switchToLogin },
        { text: '取消', style: 'cancel' },
      ]);
      return;
    }

    setEntryMode('DRIVER');
  };

  const ACTIVE_STATUSES_SET = ['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT'];

  const renderOrderCard = ({ item }: { item: DispatchOrder }) => (
    <TouchableOpacity 
      style={styles.orderCard}
      activeOpacity={0.85}
      onPress={() => navigation.navigate(
        ACTIVE_STATUSES_SET.includes(item.status) ? 'ActiveRide' : 'OrderDetail',
        { orderId: item.id },
      )}
    >
      <View style={styles.cardHeader}>
        <View style={styles.timeTag}>
           <Text style={styles.timeText}>{item.date} {item.time}</Text>
        </View>
        <View style={[styles.statusBadge, item.priority === '緊急' && styles.urgentBadge]}>
          <Text style={styles.statusText}>{item.priority}・{STATUS_LABELS[item.status]}</Text>
        </View>
      </View>

      <View style={styles.cardBody}>
        {item.serviceType ? <Text style={styles.serviceTypeText}>🚘 {item.serviceType}</Text> : null}
         <Text style={styles.routeText} numberOfLines={1}>📍 {item.pickup}</Text>
         <View style={styles.routeLine} />
         <Text style={styles.routeText} numberOfLines={1}>🏁 {item.dropoff}</Text>
      </View>

      <View style={styles.cardFooter}>
         <View style={styles.tag}>
           <Text style={styles.tagText}>👥 {item.people} 人</Text>
         </View>
         <View style={styles.tag}>
           <Text style={styles.tagText}>🚕 {item.distanceKm}km / {item.etaMinutes}分</Text>
         </View>
         {item.note ? (
           <View style={[styles.tag, styles.noteTag]}>
             <Text style={styles.tagText}>📝 有備註</Text>
           </View>
         ) : null}
      </View>

      <View style={styles.actionRow}>
        <Text style={styles.priceText}>司機實拿 NT$ {item.amount}</Text>
        {item.status === 'OPEN' ? (
          <TouchableOpacity
            style={styles.acceptButton}
            onPress={() => handleAcceptOrder(item.id)}
          >
            <Text style={styles.acceptButtonText}>接單出發</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            style={styles.detailButton}
            onPress={() => navigation.navigate(
              ['COMPLETED', 'CANCELLED'].includes(item.status) ? 'OrderDetail' : 'ActiveRide',
              { orderId: item.id },
            )}
          >
            <Text style={styles.detailButtonText}>{item.status === 'COMPLETED' ? '查看明細' : item.status === 'CANCELLED' ? '查看訂單' : '繼續任務'}</Text>
          </TouchableOpacity>
        )}
      </View>
    </TouchableOpacity>
  );

  if (!entryMode) {
    return (
      <SafeAreaView style={styles.container}>
        {/* ── 頂部導覽列 ── */}
        <View style={styles.header}>
          <TouchableOpacity onPress={() => navigation.navigate('Welcome')} style={styles.backButton}>
            <Text style={styles.backButtonText}>← 首頁</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>派單中心</Text>
          <View style={styles.headerSpacer} />
        </View>

        <View style={styles.entryContainer}>
          <Text style={styles.entryTitle}>選擇建單類型</Text>
          <Text style={styles.entrySubtitle}>乘客叫車與司機派單流程各自獨立。</Text>

          {/* 乘客叫車 */}
          <TouchableOpacity
            style={[styles.entryCard, styles.userEntryCard]}
            onPress={() => navigation.navigate('CreateCustomerOrder')}
            activeOpacity={0.88}
          >
            <View style={styles.entryCardInner}>
              <View>
                <Text style={styles.entryCardEyebrow}>乘客端</Text>
                <Text style={styles.entryCardTitle}>用戶叫車</Text>
                <Text style={styles.entryCardText}>輸入上下車地點，選車型後付款。</Text>
              </View>
              <Text style={styles.entryCardArrow}>›</Text>
            </View>
          </TouchableOpacity>

          {/* 司機派單 */}
          <TouchableOpacity
            style={[styles.entryCard, styles.driverEntryCard]}
            onPress={enterDriverMode}
            activeOpacity={0.88}
          >
            <View style={styles.entryCardInner}>
              <View>
                <Text style={styles.entryCardEyebrow}>司機端</Text>
                <Text style={styles.entryCardTitle}>司機派單</Text>
                <Text style={styles.entryCardText}>查看新單、我的任務與完成記錄。</Text>
              </View>
              <Text style={styles.entryCardArrow}>›</Text>
            </View>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      {/* ── 頂部導覽列（司機模式）── */}
      <View style={styles.header}>
        <TouchableOpacity
          onPress={currentUser?.role === 'DRIVER' ? switchToLogin : () => setEntryMode(null)}
          style={styles.backButton}
        >
          <Text style={styles.backButtonText}>{currentUser?.role === 'DRIVER' ? '登出' : '← 返回'}</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>司機派單中心</Text>
        <TouchableOpacity onPress={() => navigation.navigate('CreateOrder')} style={styles.addButton}>
          <Text style={styles.addButtonText}>＋ 建單</Text>
        </TouchableOpacity>
      </View>

      {/* ── 快速回首頁列 ── */}
      <View style={styles.breadcrumbBar}>
        {currentUser?.role !== 'DRIVER' && (
          <>
            <TouchableOpacity
              onPress={() => navigation.navigate('Welcome')}
              style={styles.breadcrumbBtn}
            >
              <Text style={styles.breadcrumbText}>🏠 回首頁</Text>
            </TouchableOpacity>
            <Text style={styles.breadcrumbSep}>›</Text>
          </>
        )}
        <Text style={styles.breadcrumbCurrent}>派單中心</Text>
        <View style={{ flex: 1 }} />
        <TouchableOpacity style={styles.quickLink} onPress={() => navigation.navigate('DriverOrders')}>
          <Text style={styles.quickLinkText}>📋 我的單</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickLink} onPress={() => navigation.navigate('DriverAccounting')}>
          <Text style={styles.quickLinkText}>📈 帳務</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.quickLink} onPress={() => navigation.navigate('OrderAmend')}>
          <Text style={styles.quickLinkText}>📝 變更</Text>
        </TouchableOpacity>
      </View>

      {/* ── 統計卡片 ── */}
      <View style={styles.summaryCard}>
        <View style={styles.statsRow}>
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{stats.open}</Text>
            <Text style={styles.statLabel}>待接</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{stats.active}</Text>
            <Text style={styles.statLabel}>進行中</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statItem}>
            <Text style={styles.statNumber}>{stats.completed}</Text>
            <Text style={styles.statLabel}>24h完成</Text>
          </View>
        </View>

        {/* 進行中任務提示條 */}
        {activeOrder ? (
          <TouchableOpacity
            style={styles.activeBanner}
            onPress={() => navigation.navigate('ActiveRide', { orderId: activeOrder.id })}
            activeOpacity={0.85}
          >
            <View style={styles.activeBannerLeft}>
              <Text style={styles.activeBannerLabel}>進行中任務</Text>
              <Text style={styles.activeBannerText} numberOfLines={1}>
                {activeOrder.pickup} → {activeOrder.dropoff}
              </Text>
            </View>
            <View style={styles.activeBannerBtn}>
              <Text style={styles.activeBannerBtnText}>繼續 ›</Text>
            </View>
          </TouchableOpacity>
        ) : null}
      </View>

      {/* ── 分頁切換 ── */}
      <View style={styles.tabRow}>
        {([
          { key: 'OPEN', label: '新單區', count: stats.open },
          { key: 'MY', label: '我的任務', count: stats.active },
          { key: 'DONE', label: '已完成', count: null },
        ] as { key: DispatchTab; label: string; count: number | null }[]).map(tab => (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tabButton, selectedTab === tab.key && styles.tabButtonActive]}
            onPress={() => setSelectedTab(tab.key)}
          >
            <Text style={[styles.tabButtonText, selectedTab === tab.key && styles.tabButtonTextActive]}>
              {tab.label}
            </Text>
            {tab.count !== null && tab.count > 0 ? (
              <View style={[styles.tabBadge, selectedTab === tab.key && styles.tabBadgeActive]}>
                <Text style={[styles.tabBadgeText, selectedTab === tab.key && styles.tabBadgeTextActive]}>
                  {tab.count}
                </Text>
              </View>
            ) : null}
          </TouchableOpacity>
        ))}
      </View>

      {/* ── 訂單列表 ── */}
      <FlatList
        data={filteredOrders}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.listContent}
        renderItem={renderOrderCard}
        ListEmptyComponent={(
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>
              {selectedTab === 'OPEN' ? '📋' : selectedTab === 'MY' ? '🚖' : '✅'}
            </Text>
            <Text style={styles.emptyTitle}>
              {selectedTab === 'OPEN' ? '目前無待接新單' :
               selectedTab === 'MY' ? '無進行中任務' :
               '尚無歷史紀錄'}
            </Text>
            <Text style={styles.emptyText}>
              {selectedTab === 'OPEN' ? '有新訂單時會立即出現在這裡。' :
               selectedTab === 'MY' ? '前往新單區接單後，任務將顯示於此。' :
               '完成或取消的訂單會顯示於此。'}
            </Text>
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f1f5f9',
  },
  /* ── 頂部導覽列 ── */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: '#111827',
  },
  backButton: { minWidth: 64, paddingVertical: 4 },
  backButtonText: { fontSize: 15, color: '#fff', fontWeight: '700' },
  headerTitle: { fontSize: 17, fontWeight: '900', color: '#fff', flex: 1, textAlign: 'center' },
  headerSpacer: { minWidth: 64 },
  addButton: {
    backgroundColor: '#f59e0b',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 20,
  },
  addButtonText: { fontSize: 14, color: '#111827', fontWeight: '900' },

  /* ── 麵包屑列 ── */
  breadcrumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#1f2937',
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  breadcrumbBtn: { paddingVertical: 2, paddingRight: 4 },
  breadcrumbText: { fontSize: 13, color: '#9ca3af', fontWeight: '600' },
  breadcrumbSep: { fontSize: 13, color: '#4b5563', marginHorizontal: 4 },
  breadcrumbCurrent: { fontSize: 13, color: '#e5e7eb', fontWeight: '700' },
  quickLink: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginLeft: 4,
  },
  quickLinkText: { fontSize: 11, color: '#fbbf24', fontWeight: '800' },

  /* ── 選擇頁 ── */
  entryContainer: {
    flex: 1,
    padding: 24,
    justifyContent: 'center',
  },
  entryTitle: {
    color: '#111827',
    fontSize: 26,
    fontWeight: '900',
    marginBottom: 6,
  },
  entrySubtitle: {
    color: '#6b7280',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 24,
  },
  entryCard: {
    borderRadius: 20,
    padding: 20,
    marginBottom: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 5,
  },
  userEntryCard: { backgroundColor: '#111827' },
  driverEntryCard: { backgroundColor: '#1d4ed8' },
  entryCardInner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  entryCardEyebrow: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  entryCardTitle: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '900',
    marginBottom: 6,
  },
  entryCardText: {
    color: 'rgba(255,255,255,0.78)',
    fontSize: 13,
    lineHeight: 19,
    maxWidth: '85%',
  },
  entryCardArrow: {
    color: 'rgba(255,255,255,0.5)',
    fontSize: 32,
    fontWeight: '300',
    marginLeft: 8,
  },

  /* ── 統計卡片 ── */
  summaryCard: {
    backgroundColor: '#111827',
    marginHorizontal: 14,
    marginTop: 12,
    marginBottom: 10,
    borderRadius: 18,
    padding: 16,
  },
  statsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  statItem: { flex: 1, alignItems: 'center', paddingVertical: 6 },
  statNumber: { color: '#fbbf24', fontSize: 28, fontWeight: '900' },
  statLabel: { color: '#9ca3af', fontSize: 12, marginTop: 2 },
  statDivider: { width: 1, height: 36, backgroundColor: '#374151' },

  activeBanner: {
    marginTop: 12,
    backgroundColor: '#fbbf24',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
  },
  activeBannerLeft: { flex: 1, marginRight: 10 },
  activeBannerLabel: { fontSize: 11, color: '#78350f', fontWeight: '800', marginBottom: 2 },
  activeBannerText: { fontSize: 13, color: '#111827', fontWeight: '700' },
  activeBannerBtn: {
    backgroundColor: '#111827',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  activeBannerBtnText: { color: '#fbbf24', fontWeight: '900', fontSize: 13 },

  /* ── 分頁切換 ── */
  tabRow: {
    flexDirection: 'row',
    marginHorizontal: 14,
    marginBottom: 6,
    backgroundColor: '#e2e8f0',
    borderRadius: 14,
    padding: 3,
  },
  tabButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 9,
    borderRadius: 11,
  },
  tabButtonActive: { backgroundColor: '#fff', shadowColor: '#000', shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 3, elevation: 2 },
  tabButtonText: { color: '#64748b', fontWeight: '700', fontSize: 13 },
  tabButtonTextActive: { color: '#111827', fontWeight: '900' },
  tabBadge: {
    backgroundColor: '#94a3b8',
    borderRadius: 10,
    minWidth: 18,
    height: 18,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 5,
    paddingHorizontal: 4,
  },
  tabBadgeActive: { backgroundColor: '#f59e0b' },
  tabBadgeText: { color: '#fff', fontSize: 11, fontWeight: '900' },
  tabBadgeTextActive: { color: '#111827' },

  /* ── 訂單列表 ── */
  listContent: { paddingHorizontal: 14, paddingTop: 6, paddingBottom: 24 },
  orderCard: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  timeTag: {
    backgroundColor: '#0f172a',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  timeText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  statusBadge: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 20,
  },
  urgentBadge: { backgroundColor: '#fee2e2' },
  statusText: { color: '#1e3a5f', fontWeight: '700', fontSize: 12 },
  cardBody: { marginBottom: 10 },
  serviceTypeText: { fontSize: 13, color: '#92400e', fontWeight: '800', marginBottom: 8 },
  routeText: { fontSize: 15, color: '#1e293b', marginVertical: 3, fontWeight: '500' },
  routeLine: {
    height: 8,
    width: 2,
    backgroundColor: '#cbd5e1',
    marginLeft: 10,
    marginVertical: 1,
  },
  cardFooter: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 10,
    marginBottom: 10,
  },
  tag: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
  },
  noteTag: { backgroundColor: '#fef9c3' },
  tagText: { fontSize: 13, color: '#475569' },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#f1f5f9',
    paddingTop: 10,
  },
  priceText: { fontSize: 18, fontWeight: '900', color: '#dc2626' },
  acceptButton: {
    backgroundColor: '#111827',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
  },
  acceptButtonText: { color: '#fbbf24', fontWeight: '900', fontSize: 14 },
  detailButton: {
    backgroundColor: '#f1f5f9',
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  detailButtonText: { color: '#1e293b', fontWeight: '700', fontSize: 14 },

  /* ── 空狀態 ── */
  emptyState: { alignItems: 'center', paddingVertical: 60 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 17, fontWeight: '800', color: '#1e293b', marginBottom: 6 },
  emptyText: { color: '#94a3b8', fontSize: 14, textAlign: 'center', lineHeight: 20, paddingHorizontal: 20 },
});

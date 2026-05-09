import React, { useMemo, useState } from 'react';
import { Alert, SafeAreaView, ScrollView, Share, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { useDispatchOrders } from '../context/DispatchContext';
import { DispatchOrder, DispatchStatus, MANAGEMENT_ACTION_LABELS, ManagementRecord, ManagementRecordAction, PAYMENT_STATUS_LABELS, PaymentStatus, STATUS_LABELS } from '../types/dispatch';

type AdminTab = 'DASHBOARD' | 'ORDERS' | 'RECORDS';
type DateRangeKey = 'TODAY' | 'WEEK' | 'MONTH' | 'ALL';
type ActionFilterKey = 'ALL' | ManagementRecordAction;

const ACTIVE_STATUSES: DispatchStatus[] = ['ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT'];
const PAYMENT_STATUSES: PaymentStatus[] = ['UNPAID', 'AUTHORIZED', 'PAID', 'REFUNDED', 'CANCEL_FEE'];
const STATUS_SUMMARY: DispatchStatus[] = ['OPEN', 'ASSIGNED', 'HEADING_TO_PICKUP', 'ARRIVED', 'IN_TRANSIT', 'COMPLETED', 'CANCELLED'];
const DATE_RANGE_OPTIONS: { key: DateRangeKey; label: string }[] = [
  { key: 'TODAY', label: '今日' },
  { key: 'WEEK', label: '近 7 天' },
  { key: 'MONTH', label: '近 30 天' },
  { key: 'ALL', label: '全部' },
];
const ACTION_FILTER_OPTIONS: { key: ActionFilterKey; label: string }[] = [
  { key: 'ALL', label: '全部' },
  { key: 'ORDER_CREATED', label: MANAGEMENT_ACTION_LABELS.ORDER_CREATED },
  { key: 'ORDER_ACCEPTED', label: MANAGEMENT_ACTION_LABELS.ORDER_ACCEPTED },
  { key: 'STATUS_ADVANCED', label: MANAGEMENT_ACTION_LABELS.STATUS_ADVANCED },
  { key: 'ORDER_CANCELLED', label: MANAGEMENT_ACTION_LABELS.ORDER_CANCELLED },
  { key: 'PAYMENT_UPDATED', label: MANAGEMENT_ACTION_LABELS.PAYMENT_UPDATED },
  { key: 'ADMIN_NOTE', label: MANAGEMENT_ACTION_LABELS.ADMIN_NOTE },
];

const getDateRangeStart = (range: DateRangeKey): number | null => {
  if (range === 'ALL') return null;
  const now = new Date();
  if (range === 'TODAY') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  }
  const days = range === 'WEEK' ? 7 : 30;
  return now.getTime() - days * 24 * 60 * 60 * 1000;
};

const orderTimestamp = (order: DispatchOrder): number => {
  const fromCreated = order.createdAt ? Date.parse(order.createdAt) : NaN;
  if (!Number.isNaN(fromCreated)) return fromCreated;
  const composed = Date.parse(`${order.date}T${order.time || '00:00'}:00`);
  return Number.isNaN(composed) ? 0 : composed;
};

const parseMoneyAmount = (value: unknown) => Number(String(value ?? '').replace(/[^0-9]/g, '')) || 0;
const formatMoney = (value: number) => value.toLocaleString('zh-TW');

const formatDateTime = (value?: string) => {
  if (!value) return '-';
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return `${parsed.getFullYear()}/${String(parsed.getMonth() + 1).padStart(2, '0')}/${String(parsed.getDate()).padStart(2, '0')} ${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
};

const csvValue = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;

const formatReceiptRow = (order: DispatchOrder) => [
  order.id,
  order.date,
  order.time,
  STATUS_LABELS[order.status],
  order.serviceType ?? '',
  order.customerName,
  order.phone,
  order.pickup,
  order.dropoff,
  order.totalFee,
  order.driverNet,
  order.paymentMethod,
  order.paymentStatus ? PAYMENT_STATUS_LABELS[order.paymentStatus] : '未付款',
  order.driverId ?? '',
  order.cancellationReason ?? '',
].map(csvValue).join(',');

const formatRecordRow = (record: ManagementRecord) => [
  formatDateTime(record.createdAt),
  record.orderId ?? '',
  MANAGEMENT_ACTION_LABELS[record.action],
  record.title,
  record.description,
  record.actorName,
  record.actorRole ?? '',
  record.beforeStatus ? STATUS_LABELS[record.beforeStatus] : '',
  record.afterStatus ? STATUS_LABELS[record.afterStatus] : '',
  record.beforePaymentStatus ? PAYMENT_STATUS_LABELS[record.beforePaymentStatus] : '',
  record.afterPaymentStatus ? PAYMENT_STATUS_LABELS[record.afterPaymentStatus] : '',
].map(csvValue).join(',');

const paymentBadgeStyle = (status?: PaymentStatus) => {
  switch (status) {
    case 'PAID':
      return { bg: '#dcfce7', text: '#166534' };
    case 'AUTHORIZED':
      return { bg: '#dbeafe', text: '#1d4ed8' };
    case 'REFUNDED':
      return { bg: '#f3e8ff', text: '#6b21a8' };
    case 'CANCEL_FEE':
      return { bg: '#ffedd5', text: '#9a3412' };
    default:
      return { bg: '#fee2e2', text: '#b91c1c' };
  }
};

function EmptyState({ title, text }: { title: string; text: string }) {
  return (
    <View style={styles.emptyState}>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}

export default function OrderManagementScreen({ navigation }: any) {
  const { orders, managementRecords, markOrderPayment, addAdminOrderNote } = useDispatchOrders();
  const { currentUser, logout } = useAuth();
  const [tab, setTab] = useState<AdminTab>('DASHBOARD');
  const [query, setQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [selectedOrderId, setSelectedOrderId] = useState<string | undefined>();
  const [adminNote, setAdminNote] = useState('');
  const [dateRange, setDateRange] = useState<DateRangeKey>('ALL');
  const [actionFilter, setActionFilter] = useState<ActionFilterKey>('ALL');

  const isAdmin = currentUser?.role === 'ADMIN';

  const dashboardOrders = useMemo(() => {
    const start = getDateRangeStart(dateRange);
    if (start == null) return orders;
    return orders.filter(order => orderTimestamp(order) >= start);
  }, [orders, dateRange]);

  const dashboardRecords = useMemo(() => {
    const start = getDateRangeStart(dateRange);
    if (start == null) return managementRecords;
    return managementRecords.filter(record => {
      const ts = Date.parse(record.createdAt);
      return !Number.isNaN(ts) && ts >= start;
    });
  }, [managementRecords, dateRange]);

  const filteredOrders = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const normalizedDate = dateFilter.trim();

    return orders.filter(order => {
      const matchesQuery = !normalizedQuery || [
        order.id,
        order.customerName,
        order.phone,
        order.pickup,
        order.dropoff,
        order.serviceType,
        order.driverId,
        order.paymentStatus ? PAYMENT_STATUS_LABELS[order.paymentStatus] : undefined,
        STATUS_LABELS[order.status],
      ].filter(Boolean).some(value => String(value).toLowerCase().includes(normalizedQuery));
      const matchesDate = !normalizedDate || order.date.includes(normalizedDate) || order.createdAt.includes(normalizedDate);
      return matchesQuery && matchesDate;
    });
  }, [orders, query, dateFilter]);

  const filteredRecords = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    const normalizedDate = dateFilter.trim();

    return managementRecords.filter(record => {
      const matchesAction = actionFilter === 'ALL' || record.action === actionFilter;
      const matchesQuery = !normalizedQuery || [
        record.orderId,
        MANAGEMENT_ACTION_LABELS[record.action],
        record.title,
        record.description,
        record.actorName,
      ].filter(Boolean).some(value => String(value).toLowerCase().includes(normalizedQuery));
      const formattedTime = formatDateTime(record.createdAt);
      const matchesDate = !normalizedDate || record.createdAt.includes(normalizedDate) || formattedTime.includes(normalizedDate);
      return matchesAction && matchesQuery && matchesDate;
    });
  }, [managementRecords, query, dateFilter, actionFilter]);

  const stats = useMemo(() => {
    const completedOrders = dashboardOrders.filter(order => order.status === 'COMPLETED');
    const grossRevenue = completedOrders.reduce((sum, order) => sum + parseMoneyAmount(order.totalFee), 0);
    const driverPayout = completedOrders.reduce((sum, order) => sum + parseMoneyAmount(order.driverNet || order.amount), 0);
    const receivableOrders = dashboardOrders.filter(order => {
      if (['PAID', 'REFUNDED'].includes(order.paymentStatus ?? 'UNPAID')) return false;
      if (order.status === 'CANCELLED') return order.paymentStatus === 'CANCEL_FEE';
      return true;
    });

    return {
      total: dashboardOrders.length,
      open: dashboardOrders.filter(order => order.status === 'OPEN').length,
      active: dashboardOrders.filter(order => ACTIVE_STATUSES.includes(order.status)).length,
      completed: completedOrders.length,
      cancelled: dashboardOrders.filter(order => order.status === 'CANCELLED').length,
      grossRevenue,
      driverPayout,
      platformNet: Math.max(0, grossRevenue - driverPayout),
      receivable: receivableOrders.length,
      recordCount: dashboardRecords.length,
    };
  }, [dashboardOrders, dashboardRecords.length]);

  const statusSummary = useMemo(() => STATUS_SUMMARY.map(status => ({
    status,
    count: dashboardOrders.filter(order => order.status === status).length,
  })), [dashboardOrders]);

  const paymentSummary = useMemo(() => PAYMENT_STATUSES.map(status => ({
    status,
    count: dashboardOrders.filter(order => order.paymentStatus === status).length,
  })), [dashboardOrders]);

  const driverSettlements = useMemo(() => {
    const map = new Map<string, { driverId: string; driverName: string; completed: number; gross: number; payout: number }>();
    dashboardOrders.forEach(order => {
      if (order.status !== 'COMPLETED' || !order.driverId) return;
      const existing = map.get(order.driverId) ?? { driverId: order.driverId, driverName: order.driverName ?? order.driverId, completed: 0, gross: 0, payout: 0 };
      existing.completed += 1;
      existing.gross += parseMoneyAmount(order.totalFee);
      existing.payout += parseMoneyAmount(order.driverNet || order.amount);
      map.set(order.driverId, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.payout - a.payout);
  }, [dashboardOrders]);

  const latestRecords = dashboardRecords.slice(0, 6);

  const switchToLogin = async () => {
    await logout();
    navigation.replace('Login');
  };

  const exportOrders = async () => {
    if (filteredOrders.length === 0) {
      Alert.alert('沒有可匯出的單據', '目前篩選條件下沒有訂單。');
      return;
    }

    const csv = [
      '訂單編號,日期,時間,狀態,服務項目,客戶姓名,電話,上車地點,下車地點,總車資,司機實拿,收費方式,付款狀態,司機ID,取消原因',
      ...filteredOrders.map(formatReceiptRow),
    ].join('\n');

    await Share.share({ title: '後台訂單匯出', message: csv });
  };

  const exportRecords = async () => {
    if (filteredRecords.length === 0) {
      Alert.alert('沒有可匯出的紀錄', '目前篩選條件下沒有操作紀錄。');
      return;
    }

    const csv = [
      '時間,訂單編號,動作,標題,內容,操作者,角色,原狀態,新狀態,原付款,新付款',
      ...filteredRecords.map(formatRecordRow),
    ].join('\n');

    await Share.share({ title: '後台操作紀錄匯出', message: csv });
  };

  const exportDashboardOrders = async () => {
    if (dashboardOrders.length === 0) {
      Alert.alert('沒有可匯出的單據', '所選區間內沒有訂單。');
      return;
    }
    const csv = [
      '訂單編號,日期,時間,狀態,服務項目,客戶姓名,電話,上車地點,下車地點,總車資,司機實拿,收費方式,付款狀態,司機ID,取消原因',
      ...dashboardOrders.map(formatReceiptRow),
    ].join('\n');
    await Share.share({ title: `後台訂單匯出（${DATE_RANGE_OPTIONS.find(o => o.key === dateRange)?.label ?? ''}）`, message: csv });
  };

  const exportCurrentTab = () => {
    if (tab === 'RECORDS') return exportRecords();
    if (tab === 'DASHBOARD') return exportDashboardOrders();
    exportOrders();
  };

  const handlePaymentUpdate = (order: DispatchOrder, paymentStatus: PaymentStatus) => {
    Alert.alert('更新付款狀態', `確定將 ${order.id} 更新為「${PAYMENT_STATUS_LABELS[paymentStatus]}」嗎？`, [
      { text: '取消', style: 'cancel' },
      {
        text: '確認',
        onPress: () => {
          const updated = markOrderPayment(order.id, paymentStatus, `後台人工更新為 ${PAYMENT_STATUS_LABELS[paymentStatus]}`);
          Alert.alert(updated ? '已更新' : '沒有變更', updated ? '付款狀態已寫入後台紀錄。' : '此訂單已是相同付款狀態。');
        },
      },
    ]);
  };

  const handleSaveAdminNote = (orderId: string) => {
    const saved = addAdminOrderNote(orderId, adminNote);

    if (!saved) {
      Alert.alert('無法儲存', '請先輸入後台紀錄內容。');
      return;
    }

    setAdminNote('');
    setSelectedOrderId(undefined);
    Alert.alert('已建立紀錄', '後台紀錄已加入訂單並寫入操作紀錄。');
  };

  const handleRecordPress = (record: ManagementRecord) => {
    if (record.orderId) {
      navigation.navigate('OrderDetail', { orderId: record.orderId });
    }
  };

  const renderRecordCard = (record: ManagementRecord) => (
    <TouchableOpacity
      key={record.id}
      style={styles.recordCard}
      activeOpacity={record.orderId ? 0.85 : 1}
      disabled={!record.orderId}
      onPress={() => handleRecordPress(record)}
    >
      <View style={styles.recordHeader}>
        <Text style={styles.recordAction}>{MANAGEMENT_ACTION_LABELS[record.action]}</Text>
        <Text style={styles.recordTime}>{formatDateTime(record.createdAt)}</Text>
      </View>
      <Text style={styles.recordTitle}>{record.title}</Text>
      <Text style={styles.recordText}>{record.description}</Text>
      <View style={styles.recordFooter}>
        <Text style={styles.recordMeta}>{record.orderId ? `訂單 ${record.orderId}` : '系統紀錄'}</Text>
        <Text style={styles.recordMeta}>{record.actorName}{record.actorRole ? `・${record.actorRole}` : ''}</Text>
      </View>
      {(record.beforeStatus || record.afterStatus || record.beforePaymentStatus || record.afterPaymentStatus) ? (
        <Text style={styles.recordFlow}>
          {record.beforeStatus || record.afterStatus ? `${record.beforeStatus ? STATUS_LABELS[record.beforeStatus] : '-'} → ${record.afterStatus ? STATUS_LABELS[record.afterStatus] : '-'}` : ''}
          {record.beforePaymentStatus || record.afterPaymentStatus ? `　付款：${record.beforePaymentStatus ? PAYMENT_STATUS_LABELS[record.beforePaymentStatus] : '-'} → ${record.afterPaymentStatus ? PAYMENT_STATUS_LABELS[record.afterPaymentStatus] : '-'}` : ''}
        </Text>
      ) : null}
      {record.orderId ? <Text style={styles.recordTapHint}>點擊查看訂單明細 →</Text> : null}
    </TouchableOpacity>
  );

  const renderDashboard = () => (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.heroPanel}>
        <Text style={styles.heroTitle}>營運儀表板</Text>
        <Text style={styles.heroSubtitle}>掌握訂單量、進行中任務、收款與後台紀錄。</Text>
        <View style={styles.rangeRow}>
          {DATE_RANGE_OPTIONS.map(option => (
            <TouchableOpacity
              key={option.key}
              style={[styles.rangeChip, dateRange === option.key && styles.rangeChipActive]}
              onPress={() => setDateRange(option.key)}
            >
              <Text style={[styles.rangeChipText, dateRange === option.key && styles.rangeChipTextActive]}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <View style={styles.heroMetricRow}>
          <View style={styles.heroMetric}><Text style={styles.heroMetricNumber}>{stats.total}</Text><Text style={styles.heroMetricLabel}>總訂單</Text></View>
          <View style={styles.heroMetric}><Text style={styles.heroMetricNumber}>{stats.active}</Text><Text style={styles.heroMetricLabel}>進行中</Text></View>
          <View style={styles.heroMetric}><Text style={styles.heroMetricNumber}>{stats.recordCount}</Text><Text style={styles.heroMetricLabel}>紀錄</Text></View>
        </View>
      </View>

      <View style={styles.metricGrid}>
        <View style={styles.metricBox}><Text style={styles.metricLabel}>待接新單</Text><Text style={styles.metricValue}>{stats.open}</Text></View>
        <View style={styles.metricBox}><Text style={styles.metricLabel}>已完成</Text><Text style={styles.metricValue}>{stats.completed}</Text></View>
        <View style={styles.metricBox}><Text style={styles.metricLabel}>已取消</Text><Text style={styles.metricValue}>{stats.cancelled}</Text></View>
        <View style={styles.metricBox}><Text style={styles.metricLabel}>待核收款</Text><Text style={styles.metricValue}>{stats.receivable}</Text></View>
      </View>

      <View style={styles.financePanel}>
        <Text style={styles.sectionTitle}>財務摘要</Text>
        <View style={styles.financeRow}><Text style={styles.financeLabel}>完成訂單總車資</Text><Text style={styles.financeValue}>NT$ {formatMoney(stats.grossRevenue)}</Text></View>
        <View style={styles.financeRow}><Text style={styles.financeLabel}>司機應付金額</Text><Text style={styles.financeValue}>NT$ {formatMoney(stats.driverPayout)}</Text></View>
        <View style={styles.financeRow}><Text style={styles.financeLabel}>平台暫估留存</Text><Text style={styles.financeValue}>NT$ {formatMoney(stats.platformNet)}</Text></View>
      </View>

      <View style={styles.summaryPanel}>
        <Text style={styles.sectionTitle}>訂單狀態分布</Text>
        {statusSummary.map(item => (
          <View key={item.status} style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>{STATUS_LABELS[item.status]}</Text>
            <View style={styles.summaryBarTrack}><View style={[styles.summaryBarFill, { width: `${stats.total ? Math.max(6, (item.count / stats.total) * 100) : 0}%` }]} /></View>
            <Text style={styles.summaryCount}>{item.count}</Text>
          </View>
        ))}
      </View>

      <View style={styles.summaryPanel}>
        <Text style={styles.sectionTitle}>付款狀態</Text>
        <View style={styles.paymentSummaryGrid}>
          {paymentSummary.map(item => {
            const badge = paymentBadgeStyle(item.status);
            return (
              <View key={item.status} style={[styles.paymentSummaryBox, { backgroundColor: badge.bg }]}>
                <Text style={[styles.paymentSummaryCount, { color: badge.text }]}>{item.count}</Text>
                <Text style={[styles.paymentSummaryLabel, { color: badge.text }]}>{PAYMENT_STATUS_LABELS[item.status]}</Text>
              </View>
            );
          })}
        </View>
      </View>

      <View style={styles.summaryPanel}>
        <Text style={styles.sectionTitle}>司機結算</Text>
        {driverSettlements.length === 0 ? (
          <Text style={styles.filterHint}>所選區間內尚無已完成訂單。</Text>
        ) : (
          driverSettlements.map(item => (
            <View key={item.driverId} style={styles.settlementRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.settlementDriver}>{item.driverName}</Text>
                <Text style={styles.settlementMeta}>ID: {item.driverId}・完成 {item.completed} 趟・總車資 NT$ {formatMoney(item.gross)}</Text>
              </View>
              <Text style={styles.settlementPayout}>NT$ {formatMoney(item.payout)}</Text>
            </View>
          ))
        )}
      </View>

      <View style={styles.summaryPanel}>
        <View style={styles.sectionHeaderRow}>
          <Text style={styles.sectionTitle}>最新操作紀錄</Text>
          <TouchableOpacity onPress={() => setTab('RECORDS')}><Text style={styles.linkText}>查看全部</Text></TouchableOpacity>
        </View>
        {latestRecords.length === 0 ? (
          <Text style={styles.filterHint}>所選區間內尚無紀錄。</Text>
        ) : (
          latestRecords.map(renderRecordCard)
        )}
      </View>
    </ScrollView>
  );

  const renderOrderCard = (order: DispatchOrder) => {
    const paymentBadge = paymentBadgeStyle(order.paymentStatus);
    const isNoteOpen = selectedOrderId === order.id;

    return (
      <TouchableOpacity key={order.id} style={styles.orderCard} activeOpacity={0.9} onPress={() => navigation.navigate('OrderDetail', { orderId: order.id })}>
        <View style={styles.cardHeader}>
          <Text style={styles.orderId}>{order.id}</Text>
          <Text style={styles.statusBadge}>{STATUS_LABELS[order.status]}</Text>
        </View>
        <Text style={styles.serviceText}>{order.serviceType ?? '一般接送'}・{order.date} {order.time}</Text>
        <Text style={styles.routeText} numberOfLines={1}>上車：{order.pickup}</Text>
        <Text style={styles.routeText} numberOfLines={1}>下車：{order.dropoff}</Text>
        <View style={styles.metaRow}>
          <Text style={styles.metaText}>{order.customerName}・{order.phone}</Text>
          <Text style={styles.priceText}>NT$ {order.totalFee}</Text>
        </View>
        <View style={styles.metaRow}>
          <Text style={styles.metaText}>司機：{order.driverName ?? order.driverId ?? '尚未指派'}</Text>
          <View style={[styles.paymentBadge, { backgroundColor: paymentBadge.bg }]}>
            <Text style={[styles.paymentBadgeText, { color: paymentBadge.text }]}>{order.paymentStatus ? PAYMENT_STATUS_LABELS[order.paymentStatus] : '未付款'}</Text>
          </View>
        </View>
        {order.cancellationReason ? <Text style={styles.cancelReason}>取消原因：{order.cancellationReason}</Text> : null}
        <View style={styles.actionRow}>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => navigation.navigate('OrderDetail', { orderId: order.id })}><Text style={styles.secondaryButtonText}>明細</Text></TouchableOpacity>
          <TouchableOpacity style={styles.secondaryButton} onPress={() => {
            const current = order.paymentStatus;
            if (current === 'PAID') {
              handlePaymentUpdate(order, 'UNPAID');
            } else if (current === 'REFUNDED' || current === 'CANCEL_FEE') {
              Alert.alert('無法修改', `目前狀態為「${PAYMENT_STATUS_LABELS[current]}」，請使用其他操作。`);
            } else {
              handlePaymentUpdate(order, 'PAID');
            }
          }}><Text style={styles.secondaryButtonText}>{order.paymentStatus === 'PAID' ? '改未付' : '標收款'}</Text></TouchableOpacity>
          {(['AUTHORIZED', 'PAID'] as Array<PaymentStatus | undefined>).includes(order.paymentStatus) ? (
            <TouchableOpacity style={styles.warningButton} onPress={() => handlePaymentUpdate(order, 'REFUNDED')}><Text style={styles.warningButtonText}>退款</Text></TouchableOpacity>
          ) : null}
          <TouchableOpacity style={styles.secondaryButton} onPress={() => { setSelectedOrderId(isNoteOpen ? undefined : order.id); setAdminNote(''); }}><Text style={styles.secondaryButtonText}>紀錄</Text></TouchableOpacity>
        </View>
        {isNoteOpen ? (
          <View style={styles.notePanel}>
            <TextInput style={styles.noteInput} value={adminNote} onChangeText={setAdminNote} placeholder="輸入後台處理紀錄，例如：已電話確認乘客改時間" multiline />
            <TouchableOpacity style={styles.primaryButton} onPress={() => handleSaveAdminNote(order.id)}><Text style={styles.primaryButtonText}>儲存後台紀錄</Text></TouchableOpacity>
          </View>
        ) : null}
      </TouchableOpacity>
    );
  };

  const renderOrders = () => (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.filterPanel}>
        <Text style={styles.filterTitle}>搜尋與篩選</Text>
        <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="訂單編號、姓名、電話、地址、司機ID" />
        <TextInput style={styles.input} value={dateFilter} onChangeText={setDateFilter} placeholder="日期，例如 2026-05-04 或 05-04" />
        <Text style={styles.filterHint}>目前符合 {filteredOrders.length} 筆訂單</Text>
      </View>
      {filteredOrders.map(renderOrderCard)}
      {filteredOrders.length === 0 ? <EmptyState title="沒有符合的訂單" text="請調整搜尋文字或日期篩選。" /> : null}
    </ScrollView>
  );

  const renderRecords = () => (
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.filterPanel}>
        <Text style={styles.filterTitle}>操作紀錄搜尋</Text>
        <TextInput style={styles.input} value={query} onChangeText={setQuery} placeholder="訂單編號、動作、操作者、紀錄內容" />
        <TextInput style={styles.input} value={dateFilter} onChangeText={setDateFilter} placeholder="日期，例如 2026-05-04 或 05-04" />
        <View style={styles.actionChipRow}>
          {ACTION_FILTER_OPTIONS.map(option => (
            <TouchableOpacity
              key={option.key}
              style={[styles.actionChip, actionFilter === option.key && styles.actionChipActive]}
              onPress={() => setActionFilter(option.key)}
            >
              <Text style={[styles.actionChipText, actionFilter === option.key && styles.actionChipTextActive]}>{option.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={styles.filterHint}>目前符合 {filteredRecords.length} 筆紀錄</Text>
      </View>
      {filteredRecords.map(renderRecordCard)}
      {filteredRecords.length === 0 ? <EmptyState title="沒有符合的紀錄" text="每次建單、接單、狀態推進、取消、付款更新都會寫入這裡。" /> : null}
    </ScrollView>
  );

  if (!isAdmin) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}><Text style={styles.backButtonText}>← 返回</Text></TouchableOpacity>
          <Text style={styles.headerTitle}>後台管理</Text>
          <View style={styles.headerRightSpace} />
        </View>
        <View style={styles.accessPanel}>
          <Text style={styles.accessTitle}>需要管理員登入</Text>
          <Text style={styles.accessText}>後台包含全部訂單、收款、匯出與操作紀錄，請切換到管理端帳號。</Text>
          <TouchableOpacity style={styles.primaryButton} onPress={switchToLogin}><Text style={styles.primaryButtonText}>切換到管理端登入</Text></TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={switchToLogin}><Text style={styles.backButtonText}>← 登出</Text></TouchableOpacity>
        <Text style={styles.headerTitle}>後台管理</Text>
        <TouchableOpacity style={styles.exportButton} onPress={exportCurrentTab}><Text style={styles.exportButtonText}>匯出</Text></TouchableOpacity>
      </View>
      <View style={styles.tabRow}>
        {([
          { key: 'DASHBOARD', label: '儀表板' },
          { key: 'ORDERS', label: '訂單管理' },
          { key: 'RECORDS', label: '紀錄' },
        ] as { key: AdminTab; label: string }[]).map(item => (
          <TouchableOpacity key={item.key} style={[styles.tabButton, tab === item.key && styles.tabButtonActive]} onPress={() => { setTab(item.key); setQuery(''); setDateFilter(''); setActionFilter('ALL'); }}>
            <Text style={[styles.tabButtonText, tab === item.key && styles.tabButtonTextActive]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </View>
      {tab === 'DASHBOARD' ? renderDashboard() : tab === 'ORDERS' ? renderOrders() : renderRecords()}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f4f5' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#111827', padding: 16 },
  backButton: { width: 72 },
  backButtonText: { color: '#fff', fontWeight: '900' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '900' },
  headerRightSpace: { width: 72 },
  exportButton: { width: 72, alignItems: 'flex-end' },
  exportButtonText: { color: '#fbbf24', fontWeight: '900' },
  tabRow: { flexDirection: 'row', padding: 12, backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e5e7eb' },
  tabButton: { flex: 1, paddingVertical: 10, borderRadius: 12, alignItems: 'center', backgroundColor: '#f3f4f6', marginHorizontal: 4 },
  tabButtonActive: { backgroundColor: '#111827' },
  tabButtonText: { color: '#374151', fontWeight: '900' },
  tabButtonTextActive: { color: '#fff' },
  content: { padding: 16, paddingBottom: 40 },
  accessPanel: { margin: 20, backgroundColor: '#fff', borderRadius: 18, padding: 22, borderWidth: 1, borderColor: '#e5e7eb' },
  accessTitle: { color: '#111827', fontSize: 22, fontWeight: '900', marginBottom: 8 },
  accessText: { color: '#6b7280', fontSize: 14, lineHeight: 22, marginBottom: 18 },
  heroPanel: { backgroundColor: '#111827', borderRadius: 18, padding: 18, marginBottom: 14 },
  heroTitle: { color: '#fff', fontSize: 24, fontWeight: '900', marginBottom: 8 },
  heroSubtitle: { color: '#d1d5db', fontSize: 14, lineHeight: 22, marginBottom: 14 },
  heroMetricRow: { flexDirection: 'row' },
  heroMetric: { flex: 1, backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 14, padding: 12, marginRight: 8, alignItems: 'center' },
  heroMetricNumber: { color: '#fbbf24', fontSize: 26, fontWeight: '900' },
  heroMetricLabel: { color: '#e5e7eb', fontSize: 12, marginTop: 3 },
  metricGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  metricBox: { width: '48%', backgroundColor: '#fff', borderRadius: 16, padding: 14, borderWidth: 1, borderColor: '#e5e7eb', margin: 4 },
  metricLabel: { color: '#6b7280', fontSize: 13, fontWeight: '800', marginBottom: 4 },
  metricValue: { color: '#111827', fontSize: 24, fontWeight: '900' },
  financePanel: { backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#e5e7eb', marginTop: 10, marginBottom: 12 },
  sectionTitle: { color: '#111827', fontSize: 17, fontWeight: '900', marginBottom: 12 },
  sectionHeaderRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  linkText: { color: '#2563eb', fontWeight: '900' },
  financeRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 7, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  financeLabel: { color: '#4b5563', fontSize: 14, fontWeight: '700' },
  financeValue: { color: '#dc2626', fontSize: 15, fontWeight: '900' },
  summaryPanel: { backgroundColor: '#fff', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#e5e7eb', marginBottom: 12 },
  summaryRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  summaryLabel: { width: 82, color: '#374151', fontSize: 12, fontWeight: '800' },
  summaryBarTrack: { flex: 1, height: 8, backgroundColor: '#e5e7eb', borderRadius: 999, overflow: 'hidden', marginHorizontal: 8 },
  summaryBarFill: { height: 8, backgroundColor: '#111827', borderRadius: 999 },
  summaryCount: { width: 28, textAlign: 'right', color: '#111827', fontWeight: '900' },
  paymentSummaryGrid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 },
  paymentSummaryBox: { width: '46%', padding: 12, borderRadius: 14, margin: 4 },
  paymentSummaryCount: { fontSize: 22, fontWeight: '900' },
  paymentSummaryLabel: { fontSize: 12, fontWeight: '900', marginTop: 2 },
  filterPanel: { backgroundColor: '#fff', padding: 16, borderRadius: 16, borderWidth: 1, borderColor: '#e5e7eb', marginBottom: 12 },
  filterTitle: { color: '#111827', fontSize: 17, fontWeight: '900', marginBottom: 12 },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 12, padding: 12, fontSize: 15, marginBottom: 10 },
  filterHint: { color: '#6b7280', fontSize: 12, fontWeight: '800' },
  orderCard: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 12, borderWidth: 1, borderColor: '#e5e7eb' },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  orderId: { fontSize: 17, fontWeight: '900', color: '#111827' },
  statusBadge: { color: '#fff', backgroundColor: '#111827', overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999, fontWeight: '900', fontSize: 12 },
  serviceText: { color: '#9a3412', fontWeight: '900', marginBottom: 8 },
  routeText: { color: '#374151', fontSize: 14, marginBottom: 5 },
  metaRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', marginTop: 8 },
  metaText: { color: '#6b7280', fontSize: 13, marginRight: 10, marginBottom: 4 },
  priceText: { color: '#dc2626', fontSize: 15, fontWeight: '900' },
  paymentBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
  paymentBadgeText: { fontSize: 12, fontWeight: '900' },
  cancelReason: { marginTop: 8, color: '#b91c1c', fontWeight: '800' },
  actionRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: '#f3f4f6' },
  primaryButton: { backgroundColor: '#111827', borderRadius: 12, paddingVertical: 12, alignItems: 'center' },
  primaryButtonText: { color: '#fff', fontSize: 15, fontWeight: '900' },
  secondaryButton: { backgroundColor: '#f3f4f6', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, marginRight: 8, marginBottom: 8 },
  secondaryButtonText: { color: '#111827', fontWeight: '900' },
  warningButton: { backgroundColor: '#fee2e2', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, marginRight: 8, marginBottom: 8 },
  warningButtonText: { color: '#b91c1c', fontWeight: '900' },
  notePanel: { marginTop: 8, backgroundColor: '#f9fafb', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#e5e7eb' },
  noteInput: { minHeight: 76, backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 10, textAlignVertical: 'top', marginBottom: 10 },
  recordCard: { backgroundColor: '#fff', borderRadius: 14, padding: 14, borderWidth: 1, borderColor: '#e5e7eb', marginBottom: 10 },
  recordHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  recordAction: { color: '#fff', backgroundColor: '#111827', overflow: 'hidden', paddingHorizontal: 9, paddingVertical: 4, borderRadius: 999, fontSize: 12, fontWeight: '900' },
  recordTime: { color: '#6b7280', fontSize: 12, fontWeight: '800' },
  recordTitle: { color: '#111827', fontSize: 15, fontWeight: '900', marginBottom: 5 },
  recordText: { color: '#4b5563', fontSize: 13, lineHeight: 20 },
  recordFooter: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8 },
  recordMeta: { color: '#9ca3af', fontSize: 12, fontWeight: '800' },
  recordFlow: { color: '#2563eb', fontSize: 12, fontWeight: '900', marginTop: 8 },
  recordTapHint: { color: '#2563eb', fontSize: 11, fontWeight: '900', marginTop: 6, textAlign: 'right' },
  rangeRow: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 4, marginHorizontal: -4 },
  rangeChip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: 'rgba(255,255,255,0.12)', margin: 4 },
  rangeChipActive: { backgroundColor: '#fbbf24' },
  rangeChipText: { color: '#e5e7eb', fontSize: 12, fontWeight: '900' },
  rangeChipTextActive: { color: '#111827' },
  actionChipRow: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4, marginBottom: 4 },
  actionChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: '#f3f4f6', margin: 4, borderWidth: 1, borderColor: '#e5e7eb' },
  actionChipActive: { backgroundColor: '#111827', borderColor: '#111827' },
  actionChipText: { color: '#374151', fontSize: 12, fontWeight: '900' },
  actionChipTextActive: { color: '#fff' },
  settlementRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#f3f4f6' },
  settlementDriver: { color: '#111827', fontSize: 14, fontWeight: '900' },
  settlementMeta: { color: '#6b7280', fontSize: 12, fontWeight: '700', marginTop: 2 },
  settlementPayout: { color: '#dc2626', fontSize: 15, fontWeight: '900', marginLeft: 12 },
  emptyState: { alignItems: 'center', paddingVertical: 48 },
  emptyTitle: { color: '#111827', fontSize: 18, fontWeight: '900', marginBottom: 8 },
  emptyText: { color: '#6b7280', textAlign: 'center', lineHeight: 20 },
});
import React, { useEffect, useRef, useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Platform,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useDispatchOrders } from '../context/DispatchContext';
import { useAuth } from '../context/AuthContext';
import { ChatMessage } from '../types/dispatch';

export default function ChatScreen({ route, navigation }: any) {
  const { orderId } = route.params as { orderId: string };
  const { getOrderById, sendMessage, getMessagesByOrderId } = useDispatchOrders();
  const { currentUser } = useAuth();
  const [inputText, setInputText] = useState('');
  const flatListRef = useRef<FlatList>(null);

  const order = getOrderById(orderId);
  // 直接從 context 取得訊息（context messages 更新時此元件自動 re-render）
  const messages = getMessagesByOrderId(orderId);

  useEffect(() => {
    if (messages.length > 0) {
      setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);
    }
  }, [messages.length]);

  const handleSend = () => {
    const text = inputText.trim();
    if (!text) return;
    sendMessage(orderId, text);
    setInputText('');
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 150);
  };

  const otherName = () => {
    if (!currentUser) return '對方';
    if (currentUser.role === 'DRIVER') return order?.customerName || '乘客';
    if (currentUser.role === 'CUSTOMER') return order?.driverName || '司機';
    // ADMIN：依訂單判斷聊天對象
    if (currentUser.role === 'ADMIN') {
      if (order?.driverName) return `司機 ${order.driverName}`;
      if (order?.customerName) return `乘客 ${order.customerName}`;
      return '對方';
    }
    return '對方';
  };

  const renderBubble = ({ item }: { item: ChatMessage }) => {
    const isMe = item.senderId === currentUser?.id;
    const timeStr = new Date(item.createdAt).toLocaleTimeString('zh-TW', {
      hour: '2-digit', minute: '2-digit', hour12: false,
    });

    return (
      <View style={[styles.bubbleRow, isMe ? styles.bubbleRowRight : styles.bubbleRowLeft]}>
        {!isMe && (
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{item.senderName.charAt(0)}</Text>
          </View>
        )}
        <View style={styles.bubbleWrapper}>
          {!isMe && <Text style={styles.senderName}>{item.senderName}</Text>}
          <View style={[styles.bubble, isMe ? styles.bubbleMe : styles.bubbleOther]}>
            <Text style={[styles.bubbleText, isMe && styles.bubbleTextMe]}>{item.text}</Text>
          </View>
          <Text style={[styles.timeText, isMe ? styles.timeRight : styles.timeLeft]}>{timeStr}</Text>
        </View>
        {isMe && (
          <View style={[styles.avatar, styles.avatarMe]}>
            <Text style={styles.avatarText}>{currentUser?.name.charAt(0)}</Text>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar style="light" />

      {/* ── 頂部標題列 ── */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.backBtnText}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>{otherName()}</Text>
          <Text style={styles.headerSub}>
            {order ? `訂單 ${orderId}・${order.pickup} → ${order.dropoff}` : orderId}
          </Text>
        </View>
        <View style={styles.headerRight} />
      </View>

      {/* ── 訊息列表 ── */}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={0}
      >
        <FlatList
          ref={flatListRef}
          data={messages}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.listContent}
          renderItem={renderBubble}
          ListEmptyComponent={(
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>💬</Text>
              <Text style={styles.emptyTitle}>開始對話</Text>
              <Text style={styles.emptyText}>與{otherName()}傳送訊息，對方也會在 App 中收到。</Text>
            </View>
          )}
        />

        {/* ── 輸入列 ── */}
        <View style={styles.inputBar}>
          <TextInput
            style={styles.input}
            value={inputText}
            onChangeText={setInputText}
            placeholder={`傳訊息給${otherName()}…`}
            placeholderTextColor="#9ca3af"
            multiline
            maxLength={300}
            onSubmitEditing={handleSend}
            returnKeyType="send"
          />
          <TouchableOpacity
            style={[styles.sendBtn, !inputText.trim() && styles.sendBtnDisabled]}
            onPress={handleSend}
            disabled={!inputText.trim()}
          >
            <Text style={styles.sendBtnText}>↑</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: '#f8fafc' },

  /* 頂部 */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#111827',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  backBtnText: { color: '#fff', fontSize: 26, lineHeight: 28, fontWeight: '300' },
  headerCenter: { flex: 1, alignItems: 'center' },
  headerTitle: { color: '#fff', fontSize: 16, fontWeight: '800' },
  headerSub: { color: '#9ca3af', fontSize: 11, marginTop: 1 },
  headerRight: { width: 36 },

  /* 訊息列表 */
  listContent: { padding: 16, paddingBottom: 8, flexGrow: 1 },

  bubbleRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    marginBottom: 12,
  },
  bubbleRowRight: { justifyContent: 'flex-end' },
  bubbleRowLeft: { justifyContent: 'flex-start' },

  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 6,
    flexShrink: 0,
  },
  avatarMe: { backgroundColor: '#111827' },
  avatarText: { fontSize: 13, fontWeight: '800', color: '#475569' },

  bubbleWrapper: { maxWidth: '72%' },
  senderName: { fontSize: 11, color: '#6b7280', marginBottom: 3, marginLeft: 2 },

  bubble: {
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  bubbleMe: {
    backgroundColor: '#111827',
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: '#fff',
    borderBottomLeftRadius: 4,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 2,
  },
  bubbleText: { fontSize: 15, color: '#1e293b', lineHeight: 21 },
  bubbleTextMe: { color: '#fff' },

  timeText: { fontSize: 10, color: '#9ca3af', marginTop: 3 },
  timeLeft: { marginLeft: 4 },
  timeRight: { textAlign: 'right', marginRight: 4 },

  /* 空狀態 */
  emptyState: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 80 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '800', color: '#1e293b', marginBottom: 6 },
  emptyText: { fontSize: 14, color: '#94a3b8', textAlign: 'center', lineHeight: 20, paddingHorizontal: 30 },

  /* 輸入列 */
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  input: {
    flex: 1,
    backgroundColor: '#f1f5f9',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    color: '#1e293b',
    maxHeight: 100,
    marginRight: 8,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#111827',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtnDisabled: { backgroundColor: '#d1d5db' },
  sendBtnText: { color: '#fff', fontSize: 20, fontWeight: '900', marginTop: -2 },
});

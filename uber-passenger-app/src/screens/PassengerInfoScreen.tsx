import React, { useEffect, useState } from 'react';
import { Alert, SafeAreaView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import { useDispatchOrders } from '../context/DispatchContext';

const paymentMethods = ['信用卡', '現金'];

const parseMoneyAmount = (value: unknown) => Number(String(value ?? '').replace(/[^0-9]/g, '')) || 0;

const isValidRideDraft = (draft: any) => {
  if (!draft || typeof draft !== 'object') {
    return false;
  }

  const requiredTextFields = ['pickup', 'dropoff', 'date', 'time', 'serviceType'];
  const hasRequiredText = requiredTextFields.every(field => typeof draft[field] === 'string' && draft[field].trim().length > 0);
  const totalFeeAmount = parseMoneyAmount(draft.totalFee);

  return hasRequiredText && totalFeeAmount > 0;
};

export default function PassengerInfoScreen({ route, navigation }: any) {
  const { createOrder } = useDispatchOrders();
  const rideDraft = route.params?.rideDraft;
  const hasValidRideDraft = isValidRideDraft(rideDraft);
  const [customerName, setCustomerName] = useState('');
  const [salutation, setSalutation] = useState<'先生' | '小姐' | ''>('');
  const [phone, setPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState(paymentMethods.includes(rideDraft?.paymentMethod) ? rideDraft.paymentMethod : '信用卡');

  useEffect(() => {
    if (!hasValidRideDraft) {
      Alert.alert('資料不足', '叫車資料不完整，請重新選擇目的地。', [
        { text: '返回', onPress: () => navigation.navigate('Home') },
      ]);
    }
  }, [hasValidRideDraft, navigation]);

  const handleSubmit = () => {
    if (!hasValidRideDraft) {
      Alert.alert('資料不足', '叫車資料不完整，請重新選擇目的地。');
      navigation.navigate('Home');
      return;
    }

    if (!customerName.trim() || !phone.trim()) {
      Alert.alert('提醒', '請填寫乘客姓名與電話，方便司機聯絡。');
      return;
    }
    if (!salutation) {
      Alert.alert('提醒', '請選擇稱謂（先生 / 小姐）。');
      return;
    }
    if (!/^09[0-9]{8}$/.test(phone.trim())) {
      Alert.alert('提醒', '電話格式不正確，請輸入 10 碼手機號碼（09 開頭）。');
      return;
    }

    const totalFeeAmount = parseMoneyAmount(rideDraft.totalFee);
    const draftAmount = typeof rideDraft.amount === 'number' ? rideDraft.amount : parseMoneyAmount(rideDraft.amount);
    const driverNetAmount = draftAmount || Math.max(0, totalFeeAmount - 30);
    const newOrder = createOrder({
      ...rideDraft,
      customerName: [customerName.trim(), salutation].filter(Boolean).join(' '),
      phone: phone.trim(),
      paymentMethod,
      paymentStatus: paymentMethod === '信用卡' ? 'AUTHORIZED' : 'UNPAID',
      collectFromCustomer: paymentMethod === '現金' ? String(totalFeeAmount) : '0',
      amount: driverNetAmount,
      driverNet: '$' + driverNetAmount.toLocaleString('zh-TW'),
    });

    Alert.alert('叫車成功', `${newOrder.id} 已進入派單中心，司機接單後會聯絡您。`, [
      { text: '查看派單', onPress: () => navigation.navigate('Dispatch') },
      { text: '回首頁', onPress: () => navigation.navigate('Welcome') },
    ]);
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>乘客資料</Text>
        <View style={{ width: 54 }} />
      </View>

      <View style={styles.card}>
        <Text style={styles.title}>確認叫車前，請填寫聯絡資料</Text>
        <Text style={styles.subtitle}>司機會依此電話聯絡乘客，避免接送失聯。</Text>

        <View style={styles.summaryBox}>
          <Text style={styles.summaryTitle}>{rideDraft?.serviceType ?? '即時叫車'}</Text>
          <Text style={styles.summaryText}>📍 {rideDraft?.pickup}</Text>
          <Text style={styles.summaryText}>🏁 {rideDraft?.dropoff}</Text>
          <Text style={styles.summaryPrice}>NT$ {parseMoneyAmount(rideDraft?.totalFee ?? 0).toLocaleString('zh-TW')}</Text>
        </View>

        <Text style={styles.label}>乘客姓名 *</Text>
        <TextInput style={styles.input} value={customerName} onChangeText={setCustomerName} placeholder="請輸入姓名" />

        <Text style={styles.label}>稱謂 *</Text>
        <View style={styles.paymentRow}>
          {(['先生', '小姐'] as const).map(s => (
            <TouchableOpacity key={s} style={[styles.paymentChip, salutation === s && styles.paymentChipActive]} onPress={() => setSalutation(s)}>
              <Text style={[styles.paymentText, salutation === s && styles.paymentTextActive]}>{s}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <Text style={styles.label}>聯絡電話 *</Text>
        <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="請輸入電話" />

        <Text style={styles.label}>收費方式</Text>
        <View style={styles.paymentRow}>
          {paymentMethods.map(method => (
            <TouchableOpacity key={method} style={[styles.paymentChip, paymentMethod === method && styles.paymentChipActive]} onPress={() => setPaymentMethod(method)}>
              <Text style={[styles.paymentText, paymentMethod === method && styles.paymentTextActive]}>{method}</Text>
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.submitButton} onPress={handleSubmit}>
          <Text style={styles.submitText}>確認叫車並派單</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f4f5' },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', backgroundColor: '#111827', padding: 16 },
  backText: { color: '#fff', fontWeight: '900' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '900' },
  card: { margin: 18, backgroundColor: '#fff', borderRadius: 22, padding: 20, borderWidth: 1, borderColor: '#e5e7eb' },
  title: { color: '#111827', fontSize: 22, fontWeight: '900', marginBottom: 8 },
  subtitle: { color: '#6b7280', fontSize: 14, lineHeight: 22, marginBottom: 16 },
  summaryBox: { backgroundColor: '#fff7ed', borderRadius: 16, padding: 14, marginBottom: 18, borderWidth: 1, borderColor: '#fed7aa' },
  summaryTitle: { color: '#9a3412', fontSize: 16, fontWeight: '900', marginBottom: 8 },
  summaryText: { color: '#374151', fontSize: 14, marginBottom: 5 },
  summaryPrice: { color: '#dc2626', fontSize: 20, fontWeight: '900', marginTop: 6 },
  label: { color: '#111827', fontWeight: '900', marginBottom: 6 },
  input: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 12, padding: 13, fontSize: 16, marginBottom: 14 },
  paymentRow: { flexDirection: 'row', marginBottom: 18 },
  paymentChip: { flex: 1, borderWidth: 1, borderColor: '#d1d5db', paddingVertical: 13, borderRadius: 12, alignItems: 'center', marginRight: 8 },
  paymentChipActive: { backgroundColor: '#111827', borderColor: '#111827' },
  paymentText: { color: '#374151', fontWeight: '900' },
  paymentTextActive: { color: '#fff' },
  submitButton: { backgroundColor: '#ff5a5f', borderRadius: 16, paddingVertical: 16, alignItems: 'center' },
  submitText: { color: '#fff', fontSize: 17, fontWeight: '900' },
});

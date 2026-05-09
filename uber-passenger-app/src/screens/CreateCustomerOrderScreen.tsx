import React, { useEffect, useRef, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as Location from 'expo-location';
import { useDispatchOrders } from '../context/DispatchContext';

const padNumber = (value: number) => value.toString().padStart(2, '0');
const formatDate = (value: Date) => `${value.getFullYear()}-${padNumber(value.getMonth() + 1)}-${padNumber(value.getDate())}`;
const formatTime = (value: Date) => `${padNumber(value.getHours())}:${padNumber(value.getMinutes())}`;
const formatMoney = (value: number) => value.toLocaleString('zh-TW');
const parseMoney = (value: string) => parseInt(String(value).replace(/[^0-9]/g, ''), 10) || 0;

const vehicleOptions = [
  { key: 'sedan', label: '經濟型', capacity: '1-3', fare: 350, eta: 3, hint: '一般轎車・市區短程首選' },
  { key: 'suv', label: '舒適休旅', capacity: '1-4', fare: 500, eta: 5, hint: '空間寬敞・含小型行李' },
  { key: 'seven-seater', label: '七人座', capacity: '4-6', fare: 800, eta: 8, hint: '家庭出遊・行李多' },
  { key: 'premium', label: '尊榮黑車', capacity: '1-3', fare: 1200, eta: 6, hint: '商務接待・高級車款' },
] as const;

const extraOptions = [
  { key: 'baby-seat', label: '嬰兒椅', price: 100 },
  { key: 'booster-seat', label: '增高墊', price: 100 },
] as const;

const paymentMethods = [
  { key: '信用卡', label: '信用卡', icon: '💳' },
  { key: 'ATM', label: 'ATM', icon: '🏧' },
  { key: '現金', label: '現金', icon: '💵' },
] as const;

const geocodeAddress = async (address: string) => {
  try {
    const timeout = new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 5000));
    const geocode = Location.geocodeAsync(address).then(locations => {
      const first = locations[0];
      return first ? { latitude: first.latitude, longitude: first.longitude } : undefined;
    }).catch(() => undefined);
    return await Promise.race([geocode, timeout]);
  } catch {
    return undefined;
  }
};

export default function CreateCustomerOrderScreen({ route, navigation }: any) {
  const { createOrder } = useDispatchOrders();
  const prefill = route.params?.prefill ?? {};
  const defaultScheduledAt = new Date(Date.now() + 30 * 60 * 1000);
  const isMountedRef = useRef(true);

  const [pickup, setPickup] = useState(prefill.pickup ?? '');
  const [additionalPickups, setAdditionalPickups] = useState<string[]>([]);
  const [dropoff, setDropoff] = useState(prefill.dropoff ?? '');
  const [additionalDropoffs, setAdditionalDropoffs] = useState<string[]>([]);
  const [selectedVehicleKey, setSelectedVehicleKey] = useState<(typeof vehicleOptions)[number]['key']>('sedan');
  const [selectedExtraKeys, setSelectedExtraKeys] = useState<Array<(typeof extraOptions)[number]['key']>>([]);
  const [customerName, setCustomerName] = useState('');
  const [salutation, setSalutation] = useState<'先生' | '小姐' | ''>('');
  const [phone, setPhone] = useState('');
  const [people, setPeople] = useState('1');
  const [paymentMethod, setPaymentMethod] = useState<(typeof paymentMethods)[number]['key']>('信用卡');
  const [scheduledAt, setScheduledAt] = useState(prefill.scheduledAt ? new Date(prefill.scheduledAt) : defaultScheduledAt);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [note, setNote] = useState(prefill.note ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filledAdditionalPickups = additionalPickups.map(item => item.trim()).filter(Boolean);
  const filledAdditionalDropoffs = additionalDropoffs.map(item => item.trim()).filter(Boolean);
  const selectedVehicle = vehicleOptions.find(option => option.key === selectedVehicleKey) ?? vehicleOptions[0];
  const selectedExtras = extraOptions.filter(option => selectedExtraKeys.includes(option.key));
  const extrasTotal = selectedExtras.reduce((sum, option) => sum + option.price, 0);
  const baseFare = selectedVehicle.fare;
  const totalFare = baseFare + extrasTotal;
  const date = formatDate(scheduledAt);
  const time = formatTime(scheduledAt);
  const isPickerOpen = showDatePicker || showTimePicker;
  const serviceLabel = `${selectedVehicle.label}・${selectedVehicle.capacity}人`;
  const displayServiceType = prefill.serviceType ? `${prefill.serviceType}｜${serviceLabel}` : `用戶叫車｜${serviceLabel}`;

  useEffect(() => () => {
    isMountedRef.current = false;
  }, []);

  const addAdditionalPickup = () => setAdditionalPickups(prev => [...prev, '']);
  const updateAdditionalPickup = (index: number, value: string) => setAdditionalPickups(prev => prev.map((item, i) => (i === index ? value : item)));
  const removeAdditionalPickup = (index: number) => setAdditionalPickups(prev => prev.filter((_, i) => i !== index));

  const addAdditionalDropoff = () => setAdditionalDropoffs(prev => [...prev, '']);
  const updateAdditionalDropoff = (index: number, value: string) => setAdditionalDropoffs(prev => prev.map((item, i) => (i === index ? value : item)));
  const removeAdditionalDropoff = (index: number) => setAdditionalDropoffs(prev => prev.filter((_, i) => i !== index));

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') setShowDatePicker(false);
    if (event.type === 'dismissed' || !selectedDate) return;
    setScheduledAt(prevDate => new Date(selectedDate.getFullYear(), selectedDate.getMonth(), selectedDate.getDate(), prevDate.getHours(), prevDate.getMinutes()));
  };

  const handleTimeChange = (event: DateTimePickerEvent, selectedTime?: Date) => {
    if (Platform.OS === 'android') setShowTimePicker(false);
    if (event.type === 'dismissed' || !selectedTime) return;
    setScheduledAt(prevDate => new Date(prevDate.getFullYear(), prevDate.getMonth(), prevDate.getDate(), selectedTime.getHours(), selectedTime.getMinutes()));
  };

  const confirmPickerSelection = () => {
    setShowDatePicker(false);
    setShowTimePicker(false);
  };

  const handleSubmit = async () => {
    if (isSubmitting) return;

    if (!pickup.trim() || !dropoff.trim()) {
      Alert.alert('提醒', '請填寫上車與下車地點。');
      return;
    }

    if (!customerName.trim() || !phone.trim()) {
      Alert.alert('提醒', '請填寫乘客姓名與聯絡電話。');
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

    if (scheduledAt.getTime() < Date.now() - 60 * 1000) {
      Alert.alert('提醒', '預約時間不可早於現在。');
      return;
    }

    if (scheduledAt.getTime() > Date.now() + 90 * 24 * 60 * 60 * 1000) {
      Alert.alert('提醒', '預約時間不可超過 90 天。');
      return;
    }

    setIsSubmitting(true);

    try {
      const [pickupCoordinate, dropoffCoordinate] = await Promise.all([
        prefill.pickupCoordinate ?? geocodeAddress(pickup),
        prefill.dropoffCoordinate ?? geocodeAddress(dropoff),
      ]);

      if (!isMountedRef.current) {
        return;
      }

      const newOrder = createOrder({
        date,
        time,
        scheduledAt: scheduledAt.toISOString(),
        packageId: prefill.packageId,
        serviceType: displayServiceType,
        totalFee: formatMoney(totalFare),
        pickup,
        additionalPickups: filledAdditionalPickups,
        dropoff,
        pickupCoordinate,
        dropoffCoordinate,
        additionalDropoffs: filledAdditionalDropoffs,
        collectFromCustomer: paymentMethod === '現金' ? formatMoney(totalFare) : '0',
        vendorFee: '$0',
        tax: '$0',
        driverNet: '$' + formatMoney(totalFare),
        note,
        customerName: [customerName.trim(), salutation].filter(Boolean).join(' '),
        phone: phone.trim(),
        email: '',
        paymentMethod,
        paymentStatus: paymentMethod === '信用卡' ? 'AUTHORIZED' : 'UNPAID',
        flightNumber: '',
        amount: totalFare,
        people: Math.max(1, parseInt(people, 10) || 1),
        priority: '一般',
      });

      if (!pickupCoordinate || !dropoffCoordinate) {
        Alert.alert('地址提醒', '部分地址無法轉換為精確座標，司機可能需依賴文字地址導航。');
      }

      Alert.alert('叫車成功', `訂單 ${newOrder.id} 已送出，正為您配出司機。`, [
        {
          text: '追蹤訂單',
          onPress: () => navigation.replace('OrderDetail', { orderId: newOrder.id }),
        },
        {
          text: '再叫一台',
          style: 'cancel',
          onPress: () => navigation.goBack(),
        },
      ]);
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>建立叫車訂單</Text>
        <View style={{ width: 60 }} />
      </View>

      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 18, paddingBottom: 40 }}>

          <View style={styles.heroCard}>
            <Text style={styles.heroTag}>乘客叫車</Text>
            <Text style={styles.heroTitle}>{displayServiceType}</Text>
            <Text style={styles.heroFare}>NT$ {formatMoney(totalFare)}</Text>
            <Text style={styles.heroHint}>預估 {selectedVehicle.eta} 分鐘抵達上車點</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>📍 行程地點</Text>
            <Text style={styles.label}>上車地點 <Text style={styles.required}>*</Text></Text>
            <TextInput style={styles.input} value={pickup} onChangeText={setPickup} placeholder="輸入上車地址或地標" />

            <TouchableOpacity style={styles.addStopButton} onPress={addAdditionalPickup}>
              <Text style={styles.addStopButtonText}>＋新增上車地點</Text>
            </TouchableOpacity>
            {additionalPickups.map((item, index) => (
              <View key={`pickup-${index}`} style={styles.row}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={item}
                  onChangeText={value => updateAdditionalPickup(index, value)}
                  placeholder={`上車地點 ${index + 2}`}
                />
                <TouchableOpacity style={styles.removeButton} onPress={() => removeAdditionalPickup(index)}>
                  <Text style={styles.removeButtonText}>刪除</Text>
                </TouchableOpacity>
              </View>
            ))}

            <Text style={[styles.label, { marginTop: 12 }]}>下車地點*自行補充巷弄樓層等 <Text style={styles.required}>*</Text></Text>
            <TextInput style={styles.input} value={dropoff} onChangeText={setDropoff} placeholder="輸入下車地址（如有巷弄樓層請一併填寫）" />

            <TouchableOpacity style={styles.addStopButton} onPress={addAdditionalDropoff}>
              <Text style={styles.addStopButtonText}>＋新增下車地點</Text>
            </TouchableOpacity>
            {additionalDropoffs.map((item, index) => (
              <View key={`dropoff-${index}`} style={styles.row}>
                <TextInput
                  style={[styles.input, { flex: 1 }]}
                  value={item}
                  onChangeText={value => updateAdditionalDropoff(index, value)}
                  placeholder={`下車地點 ${index + 2}`}
                />
                <TouchableOpacity style={styles.removeButton} onPress={() => removeAdditionalDropoff(index)}>
                  <Text style={styles.removeButtonText}>刪除</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>🚘 車型選擇</Text>
            {vehicleOptions.map(option => {
              const isActive = selectedVehicleKey === option.key;
              return (
                <TouchableOpacity
                  key={option.key}
                  style={[styles.vehicleRow, isActive && styles.vehicleRowActive]}
                  onPress={() => setSelectedVehicleKey(option.key)}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.vehicleLabel, isActive && styles.vehicleLabelActive]}>{option.label}・{option.capacity}人</Text>
                    <Text style={[styles.vehicleHint, isActive && styles.vehicleHintActive]}>{option.hint}・約 {option.eta} 分</Text>
                  </View>
                  <Text style={[styles.vehicleFare, isActive && styles.vehicleFareActive]}>NT$ {formatMoney(option.fare)}</Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>🍼 附加項目</Text>
            <View style={styles.extraRow}>
              {extraOptions.map(option => {
                const isActive = selectedExtraKeys.includes(option.key);
                return (
                  <TouchableOpacity
                    key={option.key}
                    style={[styles.extraChip, isActive && styles.extraChipActive]}
                    onPress={() => setSelectedExtraKeys(prev => (prev.includes(option.key) ? prev.filter(k => k !== option.key) : [...prev, option.key]))}
                  >
                    <Text style={[styles.extraChipText, isActive && styles.extraChipTextActive]}>{option.label}</Text>
                    <Text style={[styles.extraChipPrice, isActive && styles.extraChipTextActive]}>+NT$ {option.price}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>📅 預約時間</Text>
            <View style={styles.row}>
              <TouchableOpacity style={[styles.pickerButton, { flex: 1, marginRight: 6 }]} onPress={() => { setShowDatePicker(true); setShowTimePicker(false); }}>
                <Text style={styles.pickerLabel}>日期</Text>
                <Text style={styles.pickerValue}>{date}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={[styles.pickerButton, { flex: 1, marginLeft: 6 }]} onPress={() => { setShowTimePicker(true); setShowDatePicker(false); }}>
                <Text style={styles.pickerLabel}>時間</Text>
                <Text style={styles.pickerValue}>{time}</Text>
              </TouchableOpacity>
            </View>
            {showDatePicker ? (
              <DateTimePicker value={scheduledAt} mode="date" locale="zh-TW" display={Platform.OS === 'ios' ? 'spinner' : 'default'} minimumDate={new Date()} onChange={handleDateChange} />
            ) : null}
            {showTimePicker ? (
              <DateTimePicker value={scheduledAt} mode="time" locale="zh-TW" display={Platform.OS === 'ios' ? 'spinner' : 'default'} is24Hour={true} onChange={handleTimeChange} />
            ) : null}
            {Platform.OS === 'ios' && isPickerOpen ? (
              <TouchableOpacity style={styles.donePickerButton} onPress={confirmPickerSelection}>
                <Text style={styles.donePickerText}>{showDatePicker ? '確認日期' : '確認時間'}</Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>👤 乘客資料</Text>
            <Text style={styles.label}>乘客姓名 <Text style={styles.required}>*</Text></Text>
            <View style={[styles.row, { alignItems: 'center' }]}>
              <TextInput style={[styles.input, { flex: 1, marginBottom: 0, marginRight: 8 }]} value={customerName} onChangeText={setCustomerName} placeholder="輸入姓名" />
              {(['先生', '小姐'] as const).map(s => (
                <TouchableOpacity
                  key={s}
                  style={[styles.paymentChip, { marginRight: 6, paddingHorizontal: 12, paddingVertical: 11 }, salutation === s && styles.paymentChipActive]}
                  onPress={() => setSalutation(prev => (prev === s ? '' : s))}
                >
                  <Text style={[styles.paymentText, salutation === s && styles.paymentTextActive]}>{s}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={{ marginBottom: 10 }} />
            <Text style={styles.label}>聯絡電話 <Text style={styles.required}>*</Text></Text>
            <TextInput style={styles.input} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="例：0912345678" />
            <Text style={styles.label}>乘客人數</Text>
            <TextInput style={styles.input} value={people} onChangeText={setPeople} keyboardType="number-pad" placeholder="例：1" />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>💳 付款方式</Text>
            <View style={styles.paymentRow}>
              {paymentMethods.map(method => {
                const isActive = paymentMethod === method.key;
                return (
                  <TouchableOpacity
                    key={method.key}
                    style={[styles.paymentChip, isActive && styles.paymentChipActive]}
                    onPress={() => setPaymentMethod(method.key)}
                  >
                    <Text style={[styles.paymentText, isActive && styles.paymentTextActive]}>{method.icon ? `${method.icon} ` : ''}{method.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <Text style={styles.paymentHint}>付款於司機完成行程後扣款。</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardTitle}>📝 備註 (選填)</Text>
            <TextInput
              style={[styles.input, { height: 90, textAlignVertical: 'top' }]}
              multiline
              value={note}
              onChangeText={setNote}
              placeholder="例如：行李 2 件、攜帶寵物、需協助上車..."
            />
          </View>

          <View style={styles.summaryCard}>
            <View style={styles.summaryRow}><Text style={styles.summaryLabel}>車資</Text><Text style={styles.summaryValue}>NT$ {formatMoney(baseFare)}</Text></View>
            {extrasTotal > 0 ? (
              <View style={styles.summaryRow}><Text style={styles.summaryLabel}>加購項目</Text><Text style={styles.summaryValue}>+ NT$ {formatMoney(extrasTotal)}</Text></View>
            ) : null}
            <View style={[styles.summaryRow, styles.summaryTotalRow]}>
              <Text style={styles.summaryTotalLabel}>應付總額</Text>
              <Text style={styles.summaryTotalValue}>NT$ {formatMoney(totalFare)}</Text>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[styles.submitButton, isPickerOpen && styles.submitButtonAlt, isSubmitting && !isPickerOpen && styles.submitButtonDisabled]}
          onPress={isPickerOpen ? confirmPickerSelection : handleSubmit}
          disabled={isSubmitting && !isPickerOpen}
        >
          <Text style={styles.submitButtonText}>{isPickerOpen ? (showDatePicker ? '確認日期' : '確認時間') : (isSubmitting ? '送出中…' : `確認叫車 NT$ ${formatMoney(totalFare)}`)}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#f4f4f5' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#111827', padding: 16 },
  backButton: { width: 60 },
  backText: { color: '#fff', fontWeight: '900' },
  headerTitle: { color: '#fff', fontSize: 18, fontWeight: '900' },
  heroCard: { backgroundColor: '#111827', borderRadius: 18, padding: 18, marginBottom: 14 },
  heroTag: { color: '#fbbf24', fontWeight: '900', fontSize: 12, marginBottom: 6 },
  heroTitle: { color: '#fff', fontSize: 18, fontWeight: '900', marginBottom: 10 },
  heroFare: { color: '#fbbf24', fontSize: 28, fontWeight: '900' },
  heroHint: { color: '#d1d5db', fontSize: 13, marginTop: 6 },
  card: { backgroundColor: '#fff', borderRadius: 16, padding: 16, marginBottom: 14, borderWidth: 1, borderColor: '#e5e7eb' },
  cardTitle: { fontSize: 15, fontWeight: '900', color: '#111827', marginBottom: 12 },
  label: { fontSize: 13, color: '#374151', fontWeight: '700', marginBottom: 6 },
  required: { color: '#dc2626' },
  input: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 12, fontSize: 15, color: '#111827', marginBottom: 10 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 8 },
  addStopButton: { backgroundColor: '#111827', alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, marginBottom: 10 },
  addStopButtonText: { color: '#fff', fontSize: 12, fontWeight: '900' },
  removeButton: { marginLeft: 8, backgroundColor: '#fee2e2', paddingHorizontal: 10, paddingVertical: 10, borderRadius: 8 },
  removeButtonText: { color: '#b91c1c', fontSize: 12, fontWeight: '900' },
  vehicleRow: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#e5e7eb', borderRadius: 12, padding: 12, marginBottom: 8, backgroundColor: '#fff' },
  vehicleRowActive: { borderColor: '#111827', backgroundColor: '#111827' },
  vehicleLabel: { fontSize: 15, fontWeight: '900', color: '#111827' },
  vehicleLabelActive: { color: '#fff' },
  vehicleHint: { fontSize: 12, color: '#6b7280', marginTop: 4 },
  vehicleHintActive: { color: '#d1d5db' },
  vehicleFare: { fontSize: 15, fontWeight: '900', color: '#111827' },
  vehicleFareActive: { color: '#fbbf24' },
  extraRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  extraChip: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', backgroundColor: '#fff' },
  extraChipActive: { backgroundColor: '#111827', borderColor: '#111827' },
  extraChipText: { color: '#111827', fontWeight: '900', fontSize: 14 },
  extraChipTextActive: { color: '#fff' },
  extraChipPrice: { color: '#6b7280', fontSize: 12, marginTop: 2 },
  pickerButton: { backgroundColor: '#f9fafb', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 10, padding: 12 },
  pickerLabel: { color: '#6b7280', fontSize: 12, fontWeight: '700' },
  pickerValue: { color: '#111827', fontSize: 16, fontWeight: '900', marginTop: 4 },
  donePickerButton: { backgroundColor: '#111827', borderRadius: 10, paddingVertical: 10, alignItems: 'center', marginTop: 10 },
  donePickerText: { color: '#fff', fontWeight: '900' },
  paymentRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  paymentChip: { borderWidth: 1, borderColor: '#d1d5db', borderRadius: 12, paddingHorizontal: 14, paddingVertical: 12, backgroundColor: '#fff' },
  paymentChipActive: { backgroundColor: '#111827', borderColor: '#111827' },
  paymentText: { color: '#111827', fontWeight: '900' },
  paymentTextActive: { color: '#fff' },
  paymentHint: { color: '#6b7280', fontSize: 12, marginTop: 10 },
  summaryCard: { backgroundColor: '#fff7ed', borderRadius: 16, padding: 16, borderWidth: 1, borderColor: '#fed7aa' },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  summaryLabel: { color: '#9a3412', fontSize: 14, fontWeight: '700' },
  summaryValue: { color: '#111827', fontSize: 14, fontWeight: '700' },
  summaryTotalRow: { borderTopWidth: 1, borderTopColor: '#fdba74', marginTop: 4, paddingTop: 10, marginBottom: 0 },
  summaryTotalLabel: { color: '#9a3412', fontSize: 16, fontWeight: '900' },
  summaryTotalValue: { color: '#dc2626', fontSize: 20, fontWeight: '900' },
  bottomBar: { backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#e5e7eb', padding: 14 },
  submitButton: { backgroundColor: '#111827', borderRadius: 14, paddingVertical: 16, alignItems: 'center' },
  submitButtonAlt: { backgroundColor: '#374151' },
  submitButtonDisabled: { backgroundColor: '#9ca3af' },
  submitButtonText: { color: '#fff', fontSize: 16, fontWeight: '900' },
});

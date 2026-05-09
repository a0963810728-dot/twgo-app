import React, { useState } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, SafeAreaView, ScrollView, Alert, KeyboardAvoidingView, Platform } from 'react-native';
import DateTimePicker, { DateTimePickerEvent } from '@react-native-community/datetimepicker';
import * as Location from 'expo-location';
import { useDispatchOrders } from '../context/DispatchContext';
import { Priority } from '../types/dispatch';

const padNumber = (value: number) => value.toString().padStart(2, '0');
const formatDate = (value: Date) => `${value.getFullYear()}-${padNumber(value.getMonth() + 1)}-${padNumber(value.getDate())}`;
const formatTime = (value: Date) => `${padNumber(value.getHours())}:${padNumber(value.getMinutes())}`;
const paymentMethods = ['轉帳', '現金'];
const vehicleOptions = [
  { key: 'suv', label: '休旅車', capacity: '1-3', estimatedFare: 1000 },
  { key: 'seven-seater', label: '七人座', capacity: '4-6', estimatedFare: 1500 },
  { key: 'nine-seater', label: '九人座', capacity: '6-9', estimatedFare: 1800 },
] as const;
const extraOptions = [
  { key: 'baby-seat', label: '嬰兒椅', price: 100 },
  { key: 'booster-seat', label: '增高墊', price: 100 },
] as const;
const parseMoney = (value: string) => parseInt(String(value).replace(/[^0-9]/g, ''), 10) || 0;
const formatMoney = (value: number) => value.toLocaleString('zh-TW');
const geocodeAddress = async (address: string) => {
  try {
    const timeout = new Promise<undefined>(resolve => setTimeout(() => resolve(undefined), 5000));
    const geocode = Location.geocodeAsync(address).then(locations => {
      const firstLocation = locations[0];
      return firstLocation ? { latitude: firstLocation.latitude, longitude: firstLocation.longitude } : undefined;
    }).catch(() => undefined);
    return await Promise.race([geocode, timeout]);
  } catch {
    return undefined;
  }
};

export default function CreateOrderScreen({ route, navigation }: any) {
  const { createOrder } = useDispatchOrders();
  const prefill = route.params?.prefill ?? {};
  const defaultScheduledAt = new Date(Date.now() + 60 * 60 * 1000);

  // 📍 地區資訊
  const [pickup, setPickup] = useState(prefill.pickup ?? '');
  const [additionalPickups, setAdditionalPickups] = useState<string[]>([]);
  const [dropoff, setDropoff] = useState(prefill.dropoff ?? '');
  const [selectedVehicleKey, setSelectedVehicleKey] = useState<(typeof vehicleOptions)[number]['key']>('suv');
  const [selectedExtraKeys, setSelectedExtraKeys] = useState<Array<(typeof extraOptions)[number]['key']>>([]);
  
  // 💰 案件費用資訊
  const [totalFee, setTotalFee] = useState(prefill.totalFee ?? '');
  const [vendorFee, setVendorFee] = useState('');
  
  // 👤 客戶與案件資訊
  const [customerName, setCustomerName] = useState('');
  const [salutation, setSalutation] = useState<'先生' | '小姐' | ''>('');
  const [phone, setPhone] = useState('');
  const email = '';
  const [scheduledAt, setScheduledAt] = useState(prefill.scheduledAt ? new Date(prefill.scheduledAt) : defaultScheduledAt);
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [showTimePicker, setShowTimePicker] = useState(false);
  const [people, setPeople] = useState('1');
  const [priority, setPriority] = useState<Priority>('一般');
  const [paymentMethod, setPaymentMethod] = useState('轉帳');
  const [flightNumber, setFlightNumber] = useState('');
  const [rebateBank, setRebateBank] = useState('');
  const [rebateAccount, setRebateAccount] = useState('');
  const [rebateRate, setRebateRate] = useState<number | null>(null);
  const [note, setNote] = useState(prefill.note ?? '');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const date = formatDate(scheduledAt);
  const time = formatTime(scheduledAt);
  const filledAdditionalPickups = additionalPickups.map(item => item.trim()).filter(Boolean);
  const selectedVehicle = vehicleOptions.find(option => option.key === selectedVehicleKey) ?? vehicleOptions[0];
  const selectedExtras = extraOptions.filter(option => selectedExtraKeys.includes(option.key));
  const extrasTotal = selectedExtras.reduce((sum, option) => sum + option.price, 0);
  const selectedVehicleLabel = `${selectedVehicle.label}${selectedVehicle.capacity}人`;
  const extraServiceLabel = selectedExtras.length ? `＋${selectedExtras.map(option => option.label).join('、')}` : '';
  const displayServiceType = prefill.serviceType ? `${prefill.serviceType}｜${selectedVehicleLabel}${extraServiceLabel}` : `${selectedVehicleLabel}${extraServiceLabel}`;
  const isPickerOpen = showDatePicker || showTimePicker;
  const totalFeeAmount = parseMoney(totalFee);
  const vendorFeeAmount = parseMoney(vendorFee);
  const taxAmount = 0;
  const grandTotalAmount = totalFeeAmount + extrasTotal;
  const collectFromCustomerAmount = paymentMethod === '現金' ? grandTotalAmount : 0;
  const platformCollectedAmount = paymentMethod === '轉帳' ? grandTotalAmount : 0;
  const driverNetAmount = Math.max(0, grandTotalAmount - vendorFeeAmount - taxAmount);

  const addAdditionalPickup = () => {
    setAdditionalPickups(prevPickups => [...prevPickups, '']);
  };

  const updateAdditionalPickup = (index: number, value: string) => {
    setAdditionalPickups(prevPickups => prevPickups.map((item, itemIndex) => (
      itemIndex === index ? value : item
    )));
  };

  const removeAdditionalPickup = (index: number) => {
    setAdditionalPickups(prevPickups => prevPickups.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleSubmit = async () => {
    if (isSubmitting) {
      return;
    }

    if (!pickup.trim() || !dropoff.trim() || !totalFee || !customerName.trim() || !phone.trim()) {
      Alert.alert('提醒', '請填寫必填欄位 (上下車地址、總費用、姓名、電話)！');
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
      Alert.alert('提醒', '預約時間不可早於現在，請重新選擇。');
      return;
    }

    if (scheduledAt.getTime() > Date.now() + 90 * 24 * 60 * 60 * 1000) {
      Alert.alert('提醒', '預約時間不可超過 90 天，請重新選擇。');
      return;
    }

    setIsSubmitting(true);

    try {
      const [pickupCoordinate, dropoffCoordinate] = await Promise.all([
        prefill.pickupCoordinate ?? geocodeAddress(pickup),
        prefill.dropoffCoordinate ?? geocodeAddress(dropoff),
      ]);

      if (!pickupCoordinate || !dropoffCoordinate) {
        Alert.alert('地址提醒', '部分地址無法轉換為精確座標，司機需依文字地址導航。');
      }
      const rebateDetails = [
        rebateBank.trim() ? `銀行代碼: ${rebateBank.trim()}` : '',
        rebateAccount.trim() ? `銀行帳號: ${rebateAccount.trim()}` : '',
      ].filter(Boolean);
      const rebateNote = rebateDetails.length ? ['合作回饋', ...rebateDetails].join('\n') : '';
      const orderNote = [note, rebateNote].filter(Boolean).join('\n');
      const newOrder = createOrder({
        date,
        time,
        scheduledAt: scheduledAt.toISOString(),
        packageId: prefill.packageId,
        serviceType: displayServiceType,
        totalFee: formatMoney(grandTotalAmount),
        pickup,
        additionalPickups: filledAdditionalPickups,
        dropoff,
        pickupCoordinate,
        dropoffCoordinate,
        collectFromCustomer: formatMoney(collectFromCustomerAmount),
        vendorFee: '$' + formatMoney(vendorFeeAmount),
        tax: '$' + formatMoney(taxAmount),
        driverNet: '$' + formatMoney(driverNetAmount),
        rebateBankCode: rebateBank.trim() || undefined,
        rebateBankAccount: rebateAccount.trim() || undefined,
        rebateRate: rebateRate ?? undefined,
        note: orderNote,
        customerName: [customerName, salutation].filter(Boolean).join(' '),
        phone: phone.trim(),
        email,
        paymentMethod,
        paymentStatus: 'UNPAID',
        flightNumber,
        amount: driverNetAmount,
        people: Math.max(1, parseInt(people, 10) || 1),
        priority,
      });

      Alert.alert('建檔成功', `電子出租單 ${newOrder.id} 已進入「新單待接」流程。`, [
        {
          text: '確定',
          onPress: () => {
            navigation.navigate('Dispatch');
          }
        }
      ]);
    } finally {
      setIsSubmitting(false);
    }
  };

  const renderSectionHeader = (title: string) => (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
    </View>
  );

  const handleDateChange = (event: DateTimePickerEvent, selectedDate?: Date) => {
    if (Platform.OS === 'android') {
      setShowDatePicker(false);
    }

    if (event.type === 'dismissed' || !selectedDate) {
      return;
    }

    setScheduledAt(prevDate => new Date(
      selectedDate.getFullYear(),
      selectedDate.getMonth(),
      selectedDate.getDate(),
      prevDate.getHours(),
      prevDate.getMinutes(),
    ));
  };

  const handleTimeChange = (event: DateTimePickerEvent, selectedTime?: Date) => {
    if (Platform.OS === 'android') {
      setShowTimePicker(false);
    }

    if (event.type === 'dismissed' || !selectedTime) {
      return;
    }

    setScheduledAt(prevDate => new Date(
      prevDate.getFullYear(),
      prevDate.getMonth(),
      prevDate.getDate(),
      selectedTime.getHours(),
      selectedTime.getMinutes(),
    ));
  };

  const confirmPickerSelection = () => {
    setShowDatePicker(false);
    setShowTimePicker(false);
  };

  return (
    <SafeAreaView style={styles.container}>
      {/* 黑色頂部導航 */}
      <View style={styles.blackHeader}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backArrow}>{'<'}</Text>
        </TouchableOpacity>
        <Text style={styles.blackHeaderTitle}>新單建檔</Text>
        <View style={{ width: 40 }} />
      </View>

      <KeyboardAvoidingView 
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView style={styles.scrollView} contentContainerStyle={{ padding: 15 }}>
          <View style={styles.card}>
            
            {/* 橘色訂單標頭 (預覽) */}
            <View style={styles.orangeHeader}>
              <Text style={styles.orderId}>新單建檔</Text>
              <Text style={styles.servicePreview}>{displayServiceType}</Text>
            </View>

            {/* 地區區塊 */}
            {renderSectionHeader('📍 客戶地址設定')}
            <View style={styles.sectionContent}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>上車地點 <Text style={styles.required}>*</Text></Text>
                <TextInput style={styles.input} value={pickup} onChangeText={setPickup} placeholder="輸入上車地址" />
              </View>
              <View style={styles.inputGroup}>
                <TouchableOpacity style={styles.addStopButton} onPress={addAdditionalPickup}>
                  <Text style={styles.addStopButtonText}>＋新增上車地點</Text>
                </TouchableOpacity>
                {additionalPickups.map((item, index) => (
                  <View key={`additional-pickup-${index}`} style={styles.additionalPickupRow}>
                    <TextInput
                      style={[styles.input, styles.additionalPickupInput]}
                      value={item}
                      onChangeText={value => updateAdditionalPickup(index, value)}
                      placeholder={`上車地點 ${index + 2}`}
                    />
                    <TouchableOpacity style={styles.removeStopButton} onPress={() => removeAdditionalPickup(index)}>
                      <Text style={styles.removeStopButtonText}>刪除</Text>
                    </TouchableOpacity>
                  </View>
                ))}
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>下車地點 <Text style={styles.required}>*</Text></Text>
                <TextInput style={styles.input} value={dropoff} onChangeText={setDropoff} placeholder="輸入下車地址" />
              </View>
            </View>

            {renderSectionHeader('🚘 車輛與加購')}
            <View style={styles.sectionContent}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>車型選擇</Text>
                <View style={styles.vehicleOptionRow}>
                  {vehicleOptions.map(option => (
                    <TouchableOpacity
                      key={option.key}
                      style={[styles.vehicleOptionChip, selectedVehicleKey === option.key && styles.vehicleOptionChipActive]}
                      onPress={() => {
                        setSelectedVehicleKey(option.key);

                        if (!parseMoney(totalFee)) {
                          setTotalFee(String(option.estimatedFare));
                        }
                      }}
                    >
                      <Text style={[styles.vehicleOptionTitle, selectedVehicleKey === option.key && styles.vehicleOptionTextActive]}>{option.label}</Text>
                      <Text style={[styles.vehicleOptionCapacity, selectedVehicleKey === option.key && styles.vehicleOptionTextActive]}>{option.capacity}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>附加項目</Text>
                <View style={styles.extraOptionRow}>
                  {extraOptions.map(option => {
                    const isSelected = selectedExtraKeys.includes(option.key);

                    return (
                      <TouchableOpacity
                        key={option.key}
                        style={[styles.extraOptionChip, isSelected && styles.extraOptionChipActive]}
                        onPress={() => {
                          setSelectedExtraKeys(prevKeys => (
                            prevKeys.includes(option.key)
                              ? prevKeys.filter(key => key !== option.key)
                              : [...prevKeys, option.key]
                          ));
                        }}
                      >
                        <Text style={[styles.extraOptionTitle, isSelected && styles.extraOptionTextActive]}>{option.label}</Text>
                        <Text style={[styles.extraOptionPrice, isSelected && styles.extraOptionTextActive]}>{`$${formatMoney(option.price)}`}</Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            </View>

            {renderSectionHeader('🚦 派單策略')}
            <View style={styles.sectionContent}>
              <Text style={styles.workflowText}>建檔後流程：新單待接 → 司機接單 → 前往接客 → 已抵達 → 行程中 → 完成收款。</Text>
              <View style={styles.priorityRow}>
                {(['一般', '高', '緊急'] as Priority[]).map(item => (
                  <TouchableOpacity
                    key={item}
                    style={[styles.priorityChip, priority === item && styles.priorityChipActive]}
                    onPress={() => setPriority(item)}
                  >
                    <Text style={[styles.priorityText, priority === item && styles.priorityTextActive]}>{item}</Text>
                  </TouchableOpacity>
                ))}
              </View>
            </View>

            {/* 案件資訊區塊 */}
            {renderSectionHeader('👤 案件資訊')}
            <View style={styles.sectionContent}>
              <View style={styles.row}>
                 <View style={[styles.inputGroup, { flex: 1, marginRight: 5 }]}>
                   <Text style={styles.label}>客戶名稱 <Text style={styles.required}>*</Text></Text>
                   <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                     <TextInput style={[styles.input, { flex: 1, marginBottom: 0, marginRight: 6 }]} value={customerName} onChangeText={setCustomerName} placeholder="輸入姓名" />
                     {(['先生', '小姐'] as const).map(s => (
                       <TouchableOpacity
                         key={s}
                         style={[styles.chipButton, salutation === s && styles.chipButtonActive, { marginRight: 4 }]}
                         onPress={() => setSalutation(prev => (prev === s ? '' : s))}
                       >
                         <Text style={[styles.chipText, salutation === s && styles.chipTextActive]}>{s}</Text>
                       </TouchableOpacity>
                     ))}
                   </View>
                 </View>
                 <View style={[styles.inputGroup, { flex: 1, marginLeft: 5 }]}>
                   <Text style={styles.label}>電話號碼 <Text style={styles.required}>*</Text></Text>
                   <TextInput style={[styles.input, { color: '#b91c1c' }]} value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="輸入電話" />
                 </View>
              </View>
              <View style={styles.row}>
                 <View style={[styles.inputGroup, { flex: 1, marginRight: 5 }]}> 
                   <Text style={styles.label}>預約日期</Text>
                   <TouchableOpacity style={styles.pickerButton} onPress={() => { setShowDatePicker(true); setShowTimePicker(false); }}>
                     <Text style={styles.pickerButtonText}>{date}</Text>
                     <Text style={styles.pickerHint}>點選日期</Text>
                   </TouchableOpacity>
                 </View>
                 <View style={[styles.inputGroup, { flex: 1, marginLeft: 5 }]}>
                   <Text style={styles.label}>時間</Text>
                   <TouchableOpacity style={styles.pickerButton} onPress={() => { setShowTimePicker(true); setShowDatePicker(false); }}>
                     <Text style={styles.pickerButtonText}>{time}</Text>
                     <Text style={styles.pickerHint}>點選時間</Text>
                   </TouchableOpacity>
                 </View>
              </View>
              {showDatePicker ? (
                <DateTimePicker
                  value={scheduledAt}
                  mode="date"
                  locale="zh-TW"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  minimumDate={new Date()}
                  onChange={handleDateChange}
                />
              ) : null}
              {showTimePicker ? (
                <DateTimePicker
                  value={scheduledAt}
                  mode="time"
                  locale="zh-TW"
                  display={Platform.OS === 'ios' ? 'spinner' : 'default'}
                  is24Hour={true}
                  onChange={handleTimeChange}
                />
              ) : null}
              {Platform.OS === 'ios' && (showDatePicker || showTimePicker) ? (
                <TouchableOpacity style={styles.donePickerButton} onPress={confirmPickerSelection}>
                  <Text style={styles.donePickerButtonText}>{showDatePicker ? '確認日期' : '確認時間'}</Text>
                </TouchableOpacity>
              ) : null}
              <View style={styles.inputGroup}>
                <Text style={styles.label}>乘客人數</Text>
                <TextInput style={styles.input} value={people} onChangeText={setPeople} keyboardType="number-pad" placeholder="例: 1" />
              </View>
              <View style={styles.row}>
                 <View style={[styles.inputGroup, { flex: 1 }]}> 
                   <Text style={styles.label}>航班編號</Text>
                   <TextInput style={styles.input} value={flightNumber} onChangeText={setFlightNumber} placeholder="例如: BR28" />
                 </View>
              </View>
              <View style={styles.rebateBox}>
                <Text style={styles.rebateTitle}>合作回饋</Text>
                <Text style={styles.rebateHint}>請填寫合作回饋入帳資訊，方便後續款項核對與匯款。</Text>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>銀行代碼</Text>
                  <TextInput style={styles.input} value={rebateBank} onChangeText={setRebateBank} keyboardType="number-pad" placeholder="例如: 013" />
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>銀行帳號</Text>
                  <TextInput style={styles.input} value={rebateAccount} onChangeText={setRebateAccount} keyboardType="number-pad" placeholder="輸入銀行帳號" />
                </View>
              </View>
            </View>

            {/* 備註區塊 */}
            {renderSectionHeader('📄 案件說明 (乘客備註)')}
            <View style={styles.sectionContent}>
               <TextInput 
                 style={[styles.input, styles.textArea]} 
                 multiline={true} 
                 numberOfLines={4}
                 value={note} 
                 onChangeText={setNote} 
                 placeholder="輸入案件特殊需求，例如：乘客人為美國人男性" 
               />
            </View>

            {/* 案件費用區塊 */}
            {renderSectionHeader('💰 案件費用設定')}
            <View style={styles.sectionContent}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>乘客總車資 <Text style={styles.required}>*</Text></Text>
                <TextInput style={styles.input} value={totalFee} onChangeText={setTotalFee} keyboardType="number-pad" placeholder="例: 1499" />
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>收費方式</Text>
                <View style={styles.paymentMethodRow}>
                  {paymentMethods.map(method => (
                    <TouchableOpacity
                      key={method}
                      style={[styles.paymentMethodChip, paymentMethod === method && styles.paymentMethodChipActive]}
                      onPress={() => setPaymentMethod(method)}
                    >
                      <Text style={[styles.paymentMethodText, paymentMethod === method && styles.paymentMethodTextActive]}>{method}</Text>
                    </TouchableOpacity>
                  ))}
                </View>
              </View>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>合作回饋</Text>
                <View style={styles.ratePresetsRow}>
                  {([5, 10, 15, 20] as number[]).map(rate => (
                    <TouchableOpacity
                      key={rate}
                      style={[styles.rateChip, rebateRate === rate && styles.rateChipActive]}
                      onPress={() => {
                        setRebateRate(rate);
                        setVendorFee(String(Math.round(grandTotalAmount * rate / 100)));
                      }}
                    >
                      <Text style={[styles.rateChipText, rebateRate === rate && styles.rateChipTextActive]}>{rate}%</Text>
                    </TouchableOpacity>
                  ))}
                </View>
                <TextInput
                  style={styles.input}
                  value={vendorFee}
                  onChangeText={v => { setVendorFee(v); setRebateRate(null); }}
                  keyboardType="number-pad"
                  placeholder="手動輸入回饵金額（例: 174）"
                />
                {vendorFeeAmount > 0 && grandTotalAmount > 0 ? (
                  <Text style={styles.rebateRateHint}>≈ {((vendorFeeAmount / grandTotalAmount) * 100).toFixed(1)}% 的總車資</Text>
                ) : null}
              </View>
              <View style={styles.feeSummaryBox}>
                <View style={styles.feeSummaryRow}>
                  <Text style={styles.feeSummaryLabel}>乘客總車資</Text>
                  <Text style={styles.feeSummaryValue}>NT$ {formatMoney(totalFeeAmount)}</Text>
                </View>
                {extrasTotal > 0 ? (
                  <View style={styles.feeSummaryRow}>
                    <Text style={styles.feeSummaryLabel}>加購項目</Text>
                    <Text style={styles.feeSummaryValue}>+ NT$ {formatMoney(extrasTotal)}</Text>
                  </View>
                ) : null}
                <View style={styles.feeSummaryRow}>
                  <Text style={styles.feeSummaryLabel}>{paymentMethod === '現金' ? '司機現場收款' : '平台轉帳收款'}</Text>
                  <Text style={styles.feeSummaryValue}>NT$ {formatMoney((paymentMethod === '現金' ? collectFromCustomerAmount : platformCollectedAmount) + extrasTotal)}</Text>
                </View>
                <View style={styles.feeSummaryRow}>
                  <Text style={styles.feeSummaryLabel}>扣除合作回饋</Text>
                  <Text style={styles.feeSummaryValue}>- NT$ {formatMoney(vendorFeeAmount)}</Text>
                </View>
                <View style={[styles.feeSummaryRow, styles.driverNetSummaryRow]}>
                  <Text style={styles.driverNetLabel}>司機實拿</Text>
                  <Text style={styles.driverNetValue}>NT$ {formatMoney(driverNetAmount + extrasTotal)}</Text>
                </View>
              </View>
            </View>

          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* 底部發佈按鈕 */}
      <View style={styles.bottomBar}>
        <TouchableOpacity
          style={[styles.submitButton, isPickerOpen && styles.confirmPickerBottomButton, isSubmitting && !isPickerOpen && styles.submitButtonDisabled]}
          onPress={isPickerOpen ? confirmPickerSelection : handleSubmit}
          disabled={isSubmitting && !isPickerOpen}
        >
          <Text style={styles.submitButtonText}>{isPickerOpen ? (showDatePicker ? '確認日期' : '確認時間') : (isSubmitting ? '送出中…' : '確認建檔並派發')}</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#000' }, // 配合整體黑色風格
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
  
  scrollView: { flex: 1, backgroundColor: '#f0f0f0' },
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
    padding: 12,
    alignItems: 'center',
  },
  orderId: { color: '#fff', fontSize: 16, fontWeight: 'bold' },
  servicePreview: { color: '#fff7ed', fontSize: 13, fontWeight: 'bold', marginTop: 4 },

  sectionHeader: {
    backgroundColor: '#f5f5f5',
    paddingVertical: 10,
    paddingHorizontal: 15,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#eee',
  },
  sectionTitle: { color: '#b26a19', fontSize: 16, fontWeight: 'bold' },
  
  sectionContent: { padding: 15 },
  row: { flexDirection: 'row' },
  inputGroup: { marginBottom: 15 },
  label: { fontSize: 14, color: '#333', marginBottom: 5, fontWeight: 'bold' },
  required: { color: 'red' },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 12,
    borderRadius: 5,
    fontSize: 16,
    color: '#000',
  },
  addStopButton: {
    backgroundColor: '#111827',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    alignSelf: 'flex-start',
    marginBottom: 10,
  },
  addStopButtonText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '900',
  },
  additionalPickupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 8,
  },
  additionalPickupInput: {
    flex: 1,
  },
  removeStopButton: {
    marginLeft: 8,
    backgroundColor: '#fee2e2',
    paddingHorizontal: 10,
    paddingVertical: 10,
    borderRadius: 8,
  },
  removeStopButtonText: {
    color: '#b91c1c',
    fontSize: 12,
    fontWeight: '900',
  },
  pickerButton: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ccc',
    padding: 12,
    borderRadius: 5,
    minHeight: 50,
    justifyContent: 'center',
  },
  pickerButtonText: { fontSize: 16, color: '#000', fontWeight: 'bold' },
  pickerHint: { fontSize: 12, color: '#777', marginTop: 4 },
  donePickerButton: {
    backgroundColor: '#333',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
    marginBottom: 15,
  },
  donePickerButtonText: { color: '#fff', fontWeight: 'bold' },
  textArea: { height: 80, textAlignVertical: 'top' },

  rebateBox: {
    backgroundColor: '#f9fafb',
    borderWidth: 1,
    borderColor: '#e5e7eb',
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
  },
  rebateTitle: {
    color: '#111827',
    fontSize: 15,
    fontWeight: '900',
    marginBottom: 10,
  },
  rebateHint: {
    color: '#6b7280',
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  ratePresetsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  rateChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: '#d1d5db',
    backgroundColor: '#f9fafb',
  },
  rateChipActive: {
    backgroundColor: '#111827',
    borderColor: '#111827',
  },
  rateChipText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
  },
  rateChipTextActive: {
    color: '#fff',
  },
  rebateRateHint: {
    fontSize: 12,
    color: '#6b7280',
    marginTop: 4,
  },

  feeSummaryBox: {
    backgroundColor: '#fff3cd',
    padding: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#ffe69c',
  },
  feeSummaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  feeSummaryLabel: { color: '#664d03', fontSize: 14, fontWeight: 'bold' },
  feeSummaryValue: { color: '#333', fontSize: 14, fontWeight: 'bold' },
  driverNetSummaryRow: {
    marginTop: 4,
    marginBottom: 0,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#facc15',
  },
  driverNetLabel: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#664d03',
  },
  driverNetValue: { fontSize: 18, fontWeight: '900', color: '#b91c1c' },
  workflowText: {
    color: '#555',
    fontSize: 14,
    lineHeight: 20,
    marginBottom: 12,
  },
  vehicleOptionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  vehicleOptionChip: {
    flexBasis: '31%',
    minWidth: 94,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d6d3d1',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 10,
    alignItems: 'center',
  },
  vehicleOptionChipActive: {
    backgroundColor: '#d48c3b',
    borderColor: '#d48c3b',
  },
  vehicleOptionTitle: {
    color: '#7c2d12',
    fontSize: 15,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  vehicleOptionCapacity: {
    color: '#78716c',
    fontSize: 13,
    fontWeight: '700',
    marginTop: 4,
    textAlign: 'center',
  },
  vehicleOptionFare: {
    color: '#57534e',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 6,
    textAlign: 'center',
  },
  extraOptionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  extraOptionChip: {
    minWidth: 110,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#d6d3d1',
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
    alignItems: 'center',
  },
  extraOptionChipActive: {
    backgroundColor: '#111827',
    borderColor: '#111827',
  },
  extraOptionTitle: {
    color: '#1f2937',
    fontSize: 15,
    fontWeight: 'bold',
  },
  extraOptionPrice: {
    color: '#57534e',
    fontSize: 12,
    fontWeight: '700',
    marginTop: 4,
  },
  extraOptionTextActive: {
    color: '#fff',
  },
  vehicleOptionTextActive: {
    color: '#fff',
  },
  priorityRow: { flexDirection: 'row' },
  priorityChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#d48c3b',
    alignItems: 'center',
    marginRight: 8,
  },
  priorityChipActive: { backgroundColor: '#d48c3b' },
  priorityText: { color: '#b26a19', fontWeight: 'bold' },
  priorityTextActive: { color: '#fff' },
  paymentMethodRow: { flexDirection: 'row' },
  paymentMethodChip: {
    flex: 1,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: '#ccc',
    paddingVertical: 13,
    borderRadius: 5,
    alignItems: 'center',
    marginRight: 8,
  },
  paymentMethodChipActive: { backgroundColor: '#111827', borderColor: '#111827' },
  paymentMethodText: { color: '#333', fontSize: 15, fontWeight: 'bold' },
  paymentMethodTextActive: { color: '#fff' },

  bottomBar: {
    backgroundColor: '#000',
    padding: 15,
    borderTopWidth: 1,
    borderTopColor: '#333',
  },
  submitButton: {
    backgroundColor: '#d48c3b',
    paddingVertical: 15,
    borderRadius: 8,
    alignItems: 'center',
  },
  confirmPickerBottomButton: { backgroundColor: '#111827' },
  submitButtonDisabled: { backgroundColor: '#9ca3af' },
  submitButtonText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },
  chipButton: {
    borderWidth: 1,
    borderColor: '#d1d5db',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 10,
    backgroundColor: '#fff',
  },
  chipButtonActive: { backgroundColor: '#111827', borderColor: '#111827' },
  chipText: { color: '#374151', fontWeight: 'bold' as const, fontSize: 13 },
  chipTextActive: { color: '#fff' },
});

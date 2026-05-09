import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, SafeAreaView, ScrollView, ImageBackground } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { StatusBar } from 'expo-status-bar';

const airportPackage = {
  id: 'airport-transfer',
  badge: '機場接送',
  title: '桃園機場接送（單程）',
  defaultDropoff: '臺灣桃園國際機場',
  subtitle: '台北・新北・桃園出發，專車直達桃園國際機場',
  priceLabel: '單程優惠價',
  price: 'TWD 1,200 起',
  bottomCta: '建立機場接送訂單',
  image: require('../../assets/taoyuan-airport-transfer.png'),
  highlights: ['專車單程直達', '24 小時預約', '行李協助', '航班時間提醒'],
  includes: ['專業司機服務', '單程點到點接送', '基本乘客保險', '一般行李裝卸協助'],
  intro: '桃園機場接送提供單程專車服務，適合出國、返台、商務差旅與家庭旅遊。司機依預約時間抵達指定地點，協助行李上車，讓乘客不用轉乘、不用搬行李排隊，從家門口一路安心抵達機場。',
  prepTitle: '出發前請準備',
  prepText: '上車地址、航班編號、乘客人數、行李件數、聯絡電話。',
  timingTitle: '建議出發時間',
  timingText: '國際線建議起飛前 3 小時抵達機場；尖峰時段請再預留 30–60 分鐘。',
  notices: ['請至少提前 3 小時預約。', '夜間、連假或偏遠地區可能產生加價。', '若有嬰兒座椅、大型行李或多點上下車，請先於備註告知。'],
  bookingTips: ['可選擇「送機」或「接機」。', '接機請填寫航班編號，方便掌握抵達時間。', '若有大型行李、兒童座椅或寵物同行，請在備註說明。'],
  quickRoutes: [
    { title: '台北市區 → 桃園機場', subtitle: '送機・一般轎車・1–4 人', pickup: '台北市區', dropoff: '臺灣桃園國際機場', price: '1200', note: '送機服務｜台北市區出發，請填寫詳細上車地址與航班編號。' },
    { title: '新北市區 → 桃園機場', subtitle: '送機・一般轎車・1–4 人', pickup: '新北市區', dropoff: '臺灣桃園國際機場', price: '1200', note: '送機服務｜新北市區出發，請填寫詳細上車地址與航班編號。' },
    { title: '桃園機場 → 台北市區', subtitle: '接機・航班抵達後接送', pickup: '臺灣桃園國際機場', dropoff: '台北市區', price: '1200', note: '接機服務｜桃園機場出發，請填寫航班編號、航廈與下車地址。' },
    { title: '松山機場 → 雙北市區', subtitle: '接機・市區短程接送', pickup: '台北松山機場', dropoff: '雙北市區', price: '800', note: '松山機場接送，請填寫航班編號與詳細下車地址。' },
  ],
};

const premiumPackage = {
  id: 'premium-business-car',
  badge: '尊榮接送',
  title: '尊榮商務包車',
  defaultDropoff: '',
  subtitle: '商務接待・重要貴賓・企業行程專屬用車',
  priceLabel: '尊榮包車價',
  price: 'TWD 1,200 起',
  bottomCta: '建立尊榮包車訂單',
  image: require('../../assets/premium-business-car.png'),
  highlights: ['高級車款接送', '專業司機著裝', '企業貴賓接待', '彈性包車時數'],
  includes: ['專業商務司機服務', '車內舒適乘坐空間', '單點接送或指定行程包車', '基本乘客保險與行李協助'],
  intro: '尊榮商務包車適合企業接待、主管通勤、商務會議、飯店接送與重要賓客用車。服務重視準時、穩定與禮貌接待，讓乘客從上車開始就能專心休息、準備會議或享受舒適旅程。',
  prepTitle: '預約前請準備',
  prepText: '上車地點、目的地、用車時段、乘客人數、行李數量與接待需求。',
  timingTitle: '建議用車規劃',
  timingText: '商務接待建議提前 1 天預約；若需多點停靠、等候或全天包車，請於備註填寫行程安排。',
  notices: ['實際車款依現場派車與預約需求安排。', '若需舉牌接待、長時間等候或多點接送，可能產生加價。', '請保持聯絡電話暢通，方便司機於抵達前聯繫。'],
  bookingTips: ['可填寫公司名稱與接待對象。', '若需司機舉牌或等候，請先在備註說明。', '可用於飯店、會議、展場與機場接待。'],
  quickRoutes: [],
};

const charterTourPackage = {
  id: 'charter-tour',
  badge: '包車旅遊',
  title: '九份、十分、野柳｜經典包車一日遊',
  defaultDropoff: '九份、十分、野柳一日遊',
  subtitle: '8 小時彈性行程，熱門景點自由停留不趕路',
  priceLabel: '一日包車價',
  price: 'TWD 4,000 起',
  bottomCta: '建立包車旅遊訂單',
  image: { uri: 'https://images.unsplash.com/photo-1470004914212-05527e49370b?w=1200&q=85' },
  highlights: ['8 小時彈性包車', '景點自由停留', '親友出遊更輕鬆', '免轉車免等車'],
  includes: ['專業司機與車輛服務', '指定區域內景點接送', '基本乘客保險', '行程路線建議與上下車協助'],
  intro: '經典包車一日遊適合親友旅遊、家庭出遊與外國旅客觀光。可安排九份老街、十分放天燈、野柳地質公園等熱門景點，依照乘客步調彈性停留，不用趕公車、不用搬行李轉乘，享受更輕鬆的台灣北海岸旅程。',
  prepTitle: '出發前請準備',
  prepText: '出發地點、想去景點、人數、行李數量、預計出發時間與特殊需求。',
  timingTitle: '建議行程安排',
  timingText: '建議早上 08:00–10:00 出發；九份、十分、野柳一日遊約需 8 小時，若增加景點或延長停留可於備註告知。',
  notices: ['景點門票、餐費、停車費與過路費可能需另計。', '實際路線會依天候、交通狀況與乘客停留時間調整。', '如需跨縣市或超時服務，可能產生加價。'],
  bookingTips: ['請填寫想去的景點與預計停留時間。', '若有長輩、孩童或大件行李，請先備註。', '可依天候與交通狀況調整景點順序。'],
  quickRoutes: [],
};

const packages = {
  'airport-transfer': airportPackage,
  'premium-business-car': premiumPackage,
  'charter-tour': charterTourPackage,
};

const getPackagePriceNumber = (price: string) => String(price).replace(/[^0-9]/g, '');

export default function PackageDetailScreen({ route, navigation }: any) {
  const packageId = route.params?.packageId ?? 'airport-transfer';
  const currentPackage = packages[packageId as keyof typeof packages] ?? airportPackage;
  const createOrderRouteName = currentPackage.id === 'charter-tour'
    ? 'CreateCharterOrder'
    : 'CreateCustomerOrder';
  const goToCreateOrder = () => navigation.navigate(createOrderRouteName, {
    prefill: {
      packageId: currentPackage.id,
      serviceType: currentPackage.title,
      dropoff: currentPackage.defaultDropoff,
      totalFee: getPackagePriceNumber(currentPackage.price),
      note: `${currentPackage.title}｜${currentPackage.prepText}`,
    },
  });
  const goToCreateOrderWithRoute = (quickRoute: typeof currentPackage.quickRoutes[number]) => navigation.navigate(createOrderRouteName, {
    prefill: {
      packageId: currentPackage.id,
      serviceType: currentPackage.title,
      pickup: quickRoute.pickup,
      dropoff: quickRoute.dropoff,
      totalFee: quickRoute.price,
      note: quickRoute.note,
    },
  });

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView showsVerticalScrollIndicator={false}>
        <ImageBackground source={currentPackage.image} style={styles.hero} imageStyle={styles.heroImage}>
          <LinearGradient colors={['rgba(0,0,0,0.05)', 'rgba(0,0,0,0.78)']} style={styles.heroGradient}>
            <TouchableOpacity style={styles.backButton} onPress={() => navigation.goBack()}>
              <Text style={styles.backButtonText}>← 返回</Text>
            </TouchableOpacity>
            <View style={styles.heroBottom}>
              <View style={styles.badge}><Text style={styles.badgeText}>{currentPackage.badge}</Text></View>
              <Text style={styles.title}>{currentPackage.title}</Text>
              <Text style={styles.subtitle}>{currentPackage.subtitle}</Text>
            </View>
          </LinearGradient>
        </ImageBackground>

        <View style={styles.content}>
          <View style={styles.priceCard}>
            <View>
              <Text style={styles.priceLabel}>{currentPackage.priceLabel}</Text>
              <Text style={styles.priceText}>{currentPackage.price}</Text>
            </View>
            <TouchableOpacity style={styles.bookButton} onPress={goToCreateOrder}>
              <Text style={styles.bookButtonText}>立即預約</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>服務介紹</Text>
            <Text style={styles.paragraph}>
              {currentPackage.intro}
            </Text>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>服務亮點</Text>
            <View style={styles.grid}>
              {currentPackage.highlights.map(item => (
                <View key={item} style={styles.highlightChip}>
                  <Text style={styles.highlightText}>✓ {item}</Text>
                </View>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>費用包含</Text>
            {currentPackage.includes.map(item => (
              <View key={item} style={styles.listRow}>
                <Text style={styles.listIcon}>•</Text>
                <Text style={styles.listText}>{item}</Text>
              </View>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>建議預約資訊</Text>
            {currentPackage.quickRoutes.length > 0 ? (
              <View style={styles.quickRouteGroup}>
                <Text style={styles.infoTitle}>常用機場接駁方案</Text>
                {currentPackage.quickRoutes.map(routeItem => (
                  <TouchableOpacity key={routeItem.title} style={styles.quickRouteCard} onPress={() => goToCreateOrderWithRoute(routeItem)}>
                    <View style={styles.quickRouteInfo}>
                      <Text style={styles.quickRouteTitle}>{routeItem.title}</Text>
                      <Text style={styles.quickRouteSubtitle}>{routeItem.subtitle}</Text>
                      <Text style={styles.quickRoutePrice}>TWD {Number(routeItem.price).toLocaleString('zh-TW')} 起</Text>
                    </View>
                    <Text style={styles.quickRouteAction}>預約</Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>快速叫車提醒</Text>
              {currentPackage.bookingTips.map(item => (
                <Text key={item} style={styles.infoBullet}>• {item}</Text>
              ))}
            </View>
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>{currentPackage.prepTitle}</Text>
              <Text style={styles.infoText}>{currentPackage.prepText}</Text>
            </View>
            <View style={styles.infoCard}>
              <Text style={styles.infoTitle}>{currentPackage.timingTitle}</Text>
              <Text style={styles.infoText}>{currentPackage.timingText}</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>注意事項</Text>
            {currentPackage.notices.map(item => (
              <View key={item} style={styles.listRow}>
                <Text style={styles.noticeIcon}>!</Text>
                <Text style={styles.listText}>{item}</Text>
              </View>
            ))}
          </View>
        </View>
      </ScrollView>

      <View style={styles.bottomBar}>
        <TouchableOpacity style={styles.bottomBookButton} onPress={goToCreateOrder}>
          <Text style={styles.bottomBookText}>{currentPackage.bottomCta}</Text>
        </TouchableOpacity>
      </View>
      <StatusBar style="light" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#fff' },
  hero: { height: 320, backgroundColor: '#111' },
  heroImage: { resizeMode: 'cover' },
  heroGradient: { flex: 1, padding: 20, justifyContent: 'space-between' },
  backButton: { alignSelf: 'flex-start', backgroundColor: 'rgba(255,255,255,0.92)', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999 },
  backButtonText: { color: '#111827', fontWeight: '900' },
  heroBottom: { marginBottom: 10 },
  badge: { alignSelf: 'flex-start', backgroundColor: '#ff5a5f', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, marginBottom: 10 },
  badgeText: { color: '#fff', fontWeight: '900', fontSize: 12 },
  title: { color: '#fff', fontSize: 30, fontWeight: '900', marginBottom: 8 },
  subtitle: { color: 'rgba(255,255,255,0.88)', fontSize: 15, lineHeight: 22 },
  content: { padding: 20, paddingBottom: 110 },
  priceCard: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff7ed', borderRadius: 18, padding: 16, borderWidth: 1, borderColor: '#fed7aa', marginBottom: 20 },
  priceLabel: { color: '#9a3412', fontSize: 13, fontWeight: 'bold', marginBottom: 4 },
  priceText: { color: '#c2410c', fontSize: 24, fontWeight: '900' },
  bookButton: { backgroundColor: '#111827', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 12 },
  bookButtonText: { color: '#fff', fontWeight: '900' },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 20, fontWeight: '900', color: '#111827', marginBottom: 12 },
  paragraph: { color: '#4b5563', fontSize: 16, lineHeight: 26 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  highlightChip: { backgroundColor: '#eff6ff', paddingHorizontal: 12, paddingVertical: 9, borderRadius: 999, marginRight: 8, marginBottom: 8 },
  highlightText: { color: '#1d4ed8', fontWeight: '800' },
  listRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 10 },
  listIcon: { color: '#ff5a5f', fontSize: 22, lineHeight: 24, marginRight: 10 },
  noticeIcon: { color: '#fff', backgroundColor: '#f59e0b', width: 22, height: 22, borderRadius: 11, textAlign: 'center', lineHeight: 22, fontWeight: '900', marginRight: 10 },
  listText: { flex: 1, color: '#374151', fontSize: 15, lineHeight: 23 },
  infoCard: { backgroundColor: '#f9fafb', borderRadius: 14, padding: 14, marginBottom: 10, borderWidth: 1, borderColor: '#e5e7eb' },
  infoTitle: { color: '#111827', fontWeight: '900', fontSize: 15, marginBottom: 6 },
  infoText: { color: '#4b5563', fontSize: 14, lineHeight: 22 },
  infoBullet: { color: '#4b5563', fontSize: 14, lineHeight: 22, marginBottom: 2 },
  quickRouteGroup: { backgroundColor: '#fff7ed', borderRadius: 16, padding: 12, marginBottom: 12, borderWidth: 1, borderColor: '#fed7aa' },
  quickRouteCard: { backgroundColor: '#fff', borderRadius: 14, padding: 12, marginTop: 8, flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderColor: '#ffedd5' },
  quickRouteInfo: { flex: 1, marginRight: 10 },
  quickRouteTitle: { color: '#111827', fontSize: 15, fontWeight: '900', marginBottom: 4 },
  quickRouteSubtitle: { color: '#6b7280', fontSize: 13, marginBottom: 6 },
  quickRoutePrice: { color: '#c2410c', fontSize: 15, fontWeight: '900' },
  quickRouteAction: { color: '#fff', backgroundColor: '#ff5a5f', overflow: 'hidden', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 999, fontWeight: '900' },
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, backgroundColor: '#fff', padding: 16, borderTopWidth: 1, borderTopColor: '#eee' },
  bottomBookButton: { backgroundColor: '#ff5a5f', paddingVertical: 16, borderRadius: 14, alignItems: 'center' },
  bottomBookText: { color: '#fff', fontSize: 17, fontWeight: '900' },
});

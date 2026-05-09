import React, { useState } from 'react';
import { StyleSheet, Text, View, TextInput, TouchableOpacity, FlatList, SafeAreaView } from 'react-native';

const dummyLocations = [
  { id: '1', title: '台北車站', address: '台北市中正區北平西路3號', coordinate: { latitude: 25.0478, longitude: 121.5170 } },
  { id: '2', title: '台北 101', address: '台北市信義區信義路五段7號', coordinate: { latitude: 25.0339, longitude: 121.5644 } },
  { id: '3', title: '松山機場', address: '台北市松山區敦化北路340-9號', coordinate: { latitude: 25.0697, longitude: 121.5526 } },
  { id: '4', title: '西門紅樓', address: '台北市萬華區成都路10號', coordinate: { latitude: 25.0422, longitude: 121.5068 } },
  { id: '5', title: '士林夜市', address: '台北市士林區基河路101號', coordinate: { latitude: 25.0877, longitude: 121.5244 } },
];

export default function SearchScreen({ navigation }: any) {
  const [searchQuery, setSearchQuery] = useState('');

  // 簡單的搜尋過濾邏輯
  const filteredLocations = dummyLocations.filter(loc => 
    loc.title.includes(searchQuery) || loc.address.includes(searchQuery)
  );

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backButton}>
          <Text style={styles.backButtonText}>← 返回</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>你要去哪裡？</Text>
        <View style={{ width: 50 }} /> {/* Spacer */}
      </View>

      <View style={styles.searchContainer}>
        <View style={styles.inputRow}>
          <View style={styles.dot} />
          <TextInput
            style={styles.input}
            placeholder="目前位置"
            editable={false}
            value="您的目前位置"
          />
        </View>
        <View style={styles.line} />
        <View style={styles.inputRow}>
          <View style={[styles.square, { backgroundColor: '#000' }]} />
          <TextInput
            style={[styles.input, styles.activeInput]}
            placeholder="輸入目的地 (可輸入：台北、機場...等)"
            value={searchQuery}
            onChangeText={setSearchQuery}
            autoFocus={true}
          />
        </View>
      </View>

      <FlatList
        data={filteredLocations}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <TouchableOpacity 
            style={styles.listItem}
            onPress={() => {
              // 選擇地點後，將地點資料回傳給 HomeScreen
              navigation.navigate('Home', { destination: item });
            }}
          >
            <View style={styles.listIconContainer}>
              <Text style={styles.listIcon}>📍</Text>
            </View>
            <View>
              <Text style={styles.listTitle}>{item.title}</Text>
              <Text style={styles.listAddress}>{item.address}</Text>
            </View>
          </TouchableOpacity>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#fff',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  backButton: {
    padding: 5,
  },
  backButtonText: {
    fontSize: 16,
    color: '#000',
  },
  headerTitle: {
    fontSize: 18,
    fontWeight: 'bold',
  },
  searchContainer: {
    padding: 20,
    backgroundColor: '#f7f7f7',
  },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#ccc',
    marginRight: 15,
  },
  square: {
    width: 8,
    height: 8,
    marginRight: 15,
  },
  line: {
    width: 2,
    height: 25,
    backgroundColor: '#ccc',
    marginLeft: 3,
    marginVertical: 5,
  },
  input: {
    flex: 1,
    backgroundColor: '#e8e8e8',
    padding: 12,
    borderRadius: 5,
    color: '#555',
  },
  activeInput: {
    backgroundColor: '#e0e0e0',
    color: '#000',
  },
  listItem: {
    flexDirection: 'row',
    padding: 20,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
    alignItems: 'center',
  },
  listIconContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#f0f0f0',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 15,
  },
  listIcon: {
    fontSize: 18,
  },
  listTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 4,
  },
  listAddress: {
    fontSize: 14,
    color: '#666',
  },
});

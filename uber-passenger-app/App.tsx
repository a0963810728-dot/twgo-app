import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import WelcomeScreen from './src/screens/WelcomeScreen';
import HomeScreen from './src/screens/HomeScreen';
import SearchScreen from './src/screens/SearchScreen';
import DispatchScreen from './src/screens/DispatchScreen';
import OrderDetailScreen from './src/screens/OrderDetailScreen';
import CreateOrderScreen from './src/screens/CreateOrderScreen';
import CreateCharterOrderScreen from './src/screens/CreateCharterOrderScreen';
import CreateCustomerOrderScreen from './src/screens/CreateCustomerOrderScreen';
import ActiveRideScreen from './src/screens/ActiveRideScreen';
import PackageDetailScreen from './src/screens/PackageDetailScreen';
import OrderManagementScreen from './src/screens/OrderManagementScreen';
import MyRidesScreen from './src/screens/MyRidesScreen';
import PassengerInfoScreen from './src/screens/PassengerInfoScreen';
import LoginScreen from './src/screens/LoginScreen';
import ChatScreen from './src/screens/ChatScreen';
import DriverOrdersScreen from './src/screens/DriverOrdersScreen';
import DriverAccountingScreen from './src/screens/DriverAccountingScreen';
import OrderAmendScreen from './src/screens/OrderAmendScreen';
import { AuthProvider } from './src/context/AuthContext';
import { DispatchProvider } from './src/context/DispatchContext';

const Stack = createNativeStackNavigator();

export default function App() {
  return (
    <AuthProvider>
      <DispatchProvider>
        <NavigationContainer>
          <Stack.Navigator initialRouteName="Login">
          <Stack.Screen
            name="Login"
            component={LoginScreen}
            options={{ headerShown: false }}
          />
          <Stack.Screen 
            name="Welcome" 
            component={WelcomeScreen} 
            options={{ headerShown: false }} // 封面不需要頂部導航列
          />
          <Stack.Screen 
            name="Home" 
            component={HomeScreen} 
            options={{ headerShown: false }} // 地圖頁面也不需要頂部導航列
          />
          <Stack.Screen 
            name="Search" 
            component={SearchScreen} 
            options={{ headerShown: false, presentation: 'modal' }} // 搜尋頁面使用 modal 滑出效果
          />
          <Stack.Screen 
            name="Dispatch" 
            component={DispatchScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen 
            name="OrderDetail" 
            component={OrderDetailScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen 
            name="CreateOrder" 
            component={CreateOrderScreen} 
            options={{ headerShown: false, presentation: 'modal' }} 
          />
          <Stack.Screen 
            name="CreateCharterOrder" 
            component={CreateCharterOrderScreen} 
            options={{ headerShown: false, presentation: 'modal' }} 
          />
          <Stack.Screen 
            name="CreateCustomerOrder" 
            component={CreateCustomerOrderScreen} 
            options={{ headerShown: false, presentation: 'modal' }} 
          />
          <Stack.Screen 
            name="ActiveRide" 
            component={ActiveRideScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen 
            name="PackageDetail" 
            component={PackageDetailScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen 
            name="OrderManagement" 
            component={OrderManagementScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen 
            name="MyRides" 
            component={MyRidesScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen 
            name="PassengerInfo" 
            component={PassengerInfoScreen} 
            options={{ headerShown: false, presentation: 'modal' }} 
          />
          <Stack.Screen 
            name="Chat" 
            component={ChatScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen 
            name="DriverOrders" 
            component={DriverOrdersScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen 
            name="DriverAccounting" 
            component={DriverAccountingScreen} 
            options={{ headerShown: false }} 
          />
          <Stack.Screen 
            name="OrderAmend" 
            component={OrderAmendScreen} 
            options={{ headerShown: false }} 
          />
          </Stack.Navigator>
        </NavigationContainer>
      </DispatchProvider>
    </AuthProvider>
  );
}

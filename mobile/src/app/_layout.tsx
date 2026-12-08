import "../polyfills";

import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { Provider } from "react-redux";
import { boot, store } from "../store/runtime";
import { Notices } from "../ui/kit";
import { C } from "../ui/theme";

export default function Root() {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    boot().finally(() => setReady(true));
  }, []);

  if (!ready) {
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: "center" }}>
        <ActivityIndicator color={C.gold} size="large" />
      </View>
    );
  }

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <Provider store={store}>
        <StatusBar style="light" />
        <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }}>
          <Stack.Screen name="settings" options={{ presentation: "modal" }} />
          <Stack.Screen name="plan/[id]" options={{ presentation: "modal" }} />
        </Stack>
        <Notices />
      </Provider>
    </GestureHandlerRootView>
  );
}

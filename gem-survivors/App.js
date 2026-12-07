import * as Haptics from 'expo-haptics';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

// The game itself is gem-arena/ in this repo. ?app = portrait, straight into survival, one hero.
const HERO = 'sword'; // equippable later: 'sword' | 'bow'
const GAME = 'https://chaelri.github.io/gem-arena/';
// sat/sab: Dynamic Island and home bar heights. t: always fetch the latest page.
const url = ({ top, bottom }) => `${GAME}?app&hero=${HERO}&sat=${top}&sab=${bottom}&t=${Date.now()}`;

const BUZZ = {
  light: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light),
  heavy: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy),
  success: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success),
  error: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error),
};

export default function App() {
  return (
    <SafeAreaProvider>
      <Game />
    </SafeAreaProvider>
  );
}

function Game() {
  const insets = useSafeAreaInsets();
  const [source, setSource] = useState(() => ({ uri: url(insets) }));
  const [state, setState] = useState('loading'); // loading | ready | failed

  const reload = () => {
    setState('loading');
    setSource({ uri: url(insets) });
  };

  return (
    <View style={styles.root}>
      <StatusBar hidden />
      <WebView
        key={source.uri}
        source={source}
        style={styles.root}
        scrollEnabled={false}
        bounces={false}
        contentInsetAdjustmentBehavior="never"
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        onMessage={(e) => {
          const m = e.nativeEvent.data;
          if (m === 'ready') setState('ready');
          else BUZZ[m]?.().catch(() => {});
        }}
        onError={() => setState('failed')}
        onContentProcessDidTerminate={reload}
      />
      {state !== 'ready' && (
        <View style={styles.cover}>
          {state === 'loading' ? (
            <ActivityIndicator size="large" color="#F6F0E1" />
          ) : (
            <Text style={styles.text}>Could not load the game. Check your internet.</Text>
          )}
          <Pressable style={styles.button} onPress={reload}>
            <Text style={styles.buttonText}>Reload</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#2A2414' },
  cover: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', gap: 24, padding: 24, backgroundColor: '#2A2414' },
  text: { color: '#F6F0E1', fontSize: 15, textAlign: 'center' },
  button: { height: 44, paddingHorizontal: 24, justifyContent: 'center' },
  buttonText: { color: '#F6F0E1', fontSize: 15, fontWeight: '700' },
});

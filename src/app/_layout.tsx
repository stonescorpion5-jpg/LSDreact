import { Tabs } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { ToastProvider } from '../toast';
import { LibraryProvider } from '../store';
import { accent, designIconPath, muted, line, fontFamily } from '../ui';

const tabs = [
  ['design', 'Designs', designIconPath],
  ['simulate', 'Simulate', 'M3 3v17h18 M4 15l5-7 4 5 8-9'],
  [
    'index',
    'Drivers',
    'M8 2h8l6 6v8l-6 6H8l-6-6V8z M12 5a7 7 0 1 0 0 14a7 7 0 1 0 0-14z M12 9.5a2.5 2.5 0 1 0 0 5a2.5 2.5 0 1 0 0-5z',
  ],
  ['settings', 'Settings', 'M3 6h5m4 0h9M3 18h10m4 0h4M8 4h4v4H8zM13 16h4v4h-4z'],
];
export default function Layout() {
  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: 'white' }}>
      <ToastProvider>
        <LibraryProvider>
          <Tabs
            screenOptions={{
              headerShown: false,
              tabBarLabelStyle: { fontFamily },
              tabBarActiveTintColor: accent,
              tabBarInactiveTintColor: muted,
              tabBarStyle: { backgroundColor: 'white', borderTopColor: line },
            }}
          >
            {tabs.map(([name, title, path]) => (
              <Tabs.Screen
                key={name}
                name={name}
                options={{
                  title,
                  tabBarIcon: ({ color }) => (
                    <Svg width={24} height={24} viewBox="0 0 24 24">
                      <Path
                        d={path}
                        stroke={color}
                        strokeWidth={1.8}
                        fill="none"
                        strokeLinejoin="miter"
                        strokeLinecap="square"
                      />
                    </Svg>
                  ),
                }}
              />
            ))}
          </Tabs>
        </LibraryProvider>
      </ToastProvider>
    </SafeAreaView>
  );
}
